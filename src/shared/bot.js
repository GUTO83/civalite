// Datorspelaren (Gustafs beslut 2026-12-25), steg 1: anlägger boningar, bygger, forskar, utvinner, bygger vägar och utforskar.
// Den försvarar sig inte och anfaller inte än (steg 2 och 3).
//
// botTurn(state, seat) gör hela turen och ger { state, events }: samma händelser som när en människa spelar, så att uppspelningen
// visar dragen. Allt den bestämmer bygger på spelarens vy (playerView): den vet bara det den själv har upptäckt. Dragen görs med samma
// regelfunktioner som spelarnas. Ett drag som reglerna nekar hoppas över; turen avslutas alltid.
//
// Den går aldrig in på någon annans område och utökar aldrig gränsen över andras utvinningar, så den börjar inga krig.

import { UNIT_TYPES, BUILDABLE, buildExists, isWorker, isSettler, CITY_MIN_DIST, playerView, updateContacts, setResearch, researchOffer, setCityBuild, isProject, fights,
  foundCity, foundCityProblem, expandBorder, borderCandidates, expandRelationRisks, foundRelationRisks, borderOwners, hasPassage, reachableTiles, applyMove, unitMoveCost,
  tileMoveCost, tileYields, hasRiver, alongRiver, hasFreshWater, connectedTiles, roadsOf, roadProblem, startRoad, improveProblem, extractableTiles, startImprove, startFortify,
  transferUnit, transferProblem, unitRoomProblem, cityUnits, maxUnits, cityResources, cityResourceBalance, resourcesOnTile, isCapital, citySize, chooseCapture, respondProposal,
  diplomacyChoice, answerCall, openCalls, endTurn, isBot, activeSeats } from "./game.js";
import { gridOf } from "./grid.js";
import { isPassable, isSea } from "./terrain.js";
import { resourceInfo } from "./resources.js";

// I den här ordningen forskar den; det som inte står här tas sist, det billigaste först
const RESEARCH = ["woodworking", "roadbuilding", "hunting", "agriculture", "archery", "husbandry", "bridgebuilding", "fishing", "horsetaming", "flintknapping",
  "horseriding", "bronzeworking", "masonry", "muster", "writing", "pacts"];
const MAX_CITIES = 6;
const ROUNDS_PER_CITY = 25;   // så ofta vill den ha en boning till, utöver de två första
const EXTRACT_REACH = 6;      // så långt går arbetaren för en resurs

export function botTurn(start, seat) {
  const events = [];
  let state = start, cached = null;
  // vyn räknas om först när något har ändrats
  const see = () => {
    if (cached) return cached;
    const view = playerView(state, seat);
    const relations = new Map(view.contacts.map(c => [c.seat, c.relation]));
    view.relationTo = other => relations.get(other) ?? "neutral";
    const owners = borderOwners(view);
    // rutor som någon annan äger, utan fri passage: dit går den aldrig
    view.closed = new Set([...owners].filter(([, o]) => o !== seat && !hasPassage(view, seat, o)).map(([i]) => i));
    view.taken = new Set([...owners].filter(([, o]) => o !== seat).map(([i]) => i));
    return cached = view;
  };
  // gör ett drag; nekar reglerna det, eller skulle det leda till krig, händer inget
  const act = rule => {
    let out;
    try { out = rule(state); } catch { return false; }
    if (out.event.payload?.intruded?.length || out.event.payload?.captured) return false;
    state = ["move", "found_city", "expand_border"].includes(out.event.type) ? updateContacts(out.state) : out.state;
    cached = null;
    events.push(out.event);
    return true;
  };
  const me = { seat, see, act };

  if (state.pendingCapture?.seat === seat) act(s => chooseCapture(s, seat, "take"));
  answerOthers(me);
  pickResearch(me, () => state);
  if (see().units.some(u => u.owner === seat && isSettler(u))) runSettlers(me);
  growBorders(me);
  chooseBuilds(me);
  runWorkers(me);
  runSoldiers(me);
  const ended = endTurn(state, seat);
  events.push(ended.event);
  return { state: updateContacts(ended.state), events };
}

// ---- Svar till andra: det som annars skulle få spelet att stanna ----
// Fred ja, allt annat nej (Claudes val; diplomatin kommer i steg 2)
function answerOthers({ seat, see, act }) {
  for (const p of see().proposals.filter(p => p.to === seat)) {
    const peace = ["makePeace", "requestPeace"].includes(diplomacyChoice(p.choice)?.id);
    act(s => respondProposal(s, seat, p.id, peace));
  }
  for (let k = 0; k < 8; k++) {   // ett nej kan ta bort andra frågor
    const call = see().calls[0];
    if (!call || !act(s => answerCall(s, seat, call.id, false))) break;
  }
}

function pickResearch({ seat, see, act }, now) {
  if (see().research.tech) return;
  const offer = researchOffer(now(), seat), wish = RESEARCH.find(t => offer.includes(t)) ?? offer[0];
  if (wish) act(s => setResearch(s, seat, wish));
}

// ---- Vägar över kartan ----

// Hur långt det är från en ruta till alla andra för enheten, över känd mark som ingen annan äger. Kostnaderna är hela tal, så rutorna
// tas i hinkar. toward: avståndet till start i stället (det som behövs för att gå dit)
function distances(view, unit, start, toward = false) {
  const grid = gridOf(view.map), dist = new Map([[start, 0]]), buckets = [[start]];
  const cost = i => (view.closed.has(i) ? null : unitMoveCost(view, unit, i));
  for (let d = 0; d < buckets.length; d++) for (const i of buckets[d] ?? []) {
    if (dist.get(i) !== d) continue;
    const here = toward ? cost(i) ?? 1 : 0;
    for (const { j } of grid.neighbors(i)) {
      if (j === undefined || view.map.terrain[j] == null) continue;
      const step = cost(j);
      if (step == null) continue;
      const next = d + (toward ? here : step);
      if (next >= (dist.get(j) ?? Infinity)) continue;
      dist.set(j, next);
      (buckets[next] ??= []).push(j);
    }
  }
  return dist;
}
const tileOf = (view, o) => gridOf(view.map).index(o.q, o.r);
const own = (view, seat) => view.units.filter(u => u.owner === seat);
const mine = (view, seat) => view.cities.filter(c => c.owner === seat);

// Går så nära målet det går den här turen. Ger true om enheten står på målet.
function walk({ seat, see, act }, unitId, goal) {
  for (let k = 0; k < 4; k++) {
    const view = see(), unit = view.units.find(u => u.id === unitId);
    if (!unit) return false;
    const at = tileOf(view, unit);
    if (at === goal) return true;
    const left = distances(view, unit, goal, true), grid = gridOf(view.map);
    let best = null;
    for (const t of reachableTiles(view, unit).values()) {
      if (t.capture || t.board != null || t.swap || t.path.slice(1).some(([q, r]) => view.closed.has(grid.index(q, r)))) continue;
      const d = left.get(t.i) ?? Infinity;
      if (!best || d < best.d || (d === best.d && t.left > best.t.left)) best = { t, d };
    }
    if (!best || !(best.d < (left.get(at) ?? Infinity))) return false;
    if (!act(s => applyMove(s, seat, unitId, best.t.q, best.t.r))) return false;
  }
  return false;
}

// ---- Boningar ----

// Hur bra rutan är för en boning: maten och produktionen runt om. Den egna rutan ger inget, så den räknas inte.
function siteValue(view, seat, i) {
  const grid = gridOf(view.map);
  let food = 0, production = 0, extra = 0;
  for (const { j } of grid.neighbors(i)) {
    if (j === undefined) continue;
    if (view.map.terrain[j] == null) { food += 0.7; continue; }   // okänd: ungefär som en dålig ruta
    if (view.used.has(j)) continue;
    const y = tileYields(view.map, j);
    food += y.food; production += y.production;
    extra += resourcesOnTile(view, j, view.techs).length * 0.7;
  }
  // mat över det en stor boning behöver är värd mindre
  return Math.min(food, 9) + Math.max(0, food - 9) * 0.3 + production * 1.6 + extra + (hasFreshWater(view.map, i) ? 1.5 : 0) + (view.map.terrain[i] === "hill" ? 0.5 : 0);
}
// Bästa platsen att anlägga på, eller null. from: enheten som ska dit
function bestSite(view, seat, from) {
  const grid = gridOf(view.map), cities = mine(view, seat), first = !cities.length;
  view.used ??= new Set([...borderOwners(view).keys()]);
  const far = distances(view, from, tileOf(view, from)), link = first ? null : linkCosts(view, seat);
  let best = null;
  for (const [i, d] of far) {
    if (!isPassable(view.map.terrain[i]) || view.taken.has(i) || d > (first ? 5 : 24)) continue;
    const at = grid.coord(i);
    if (view.cities.some(c => grid.dist(c, at) < CITY_MIN_DIST) || view.units.some(u => u.owner !== seat && tileOf(view, u) === i)) continue;
    const roads = first ? 0 : link.cost(i);
    if (roads > 9) continue;   // går inte att förbinda med sätet: byråkratin äter upp den
    const score = siteValue(view, seat, i) - d * (first ? 1 : 0.25) - roads * 0.8;
    if (score > (first ? -Infinity : 6) && (!best || score > best.score)) best = { i, score };
  }
  return best;
}
function runSettlers(me) {
  const { seat, see, act } = me;
  for (const { id } of own(see(), seat).filter(isSettler)) {
    const settler = see().units.find(u => u.id === id), site = bestSite(see(), seat, settler);
    if (site && !walk(me, id, site.i)) continue;
    const view = see(), here = view.units.find(u => u.id === id);
    // ingen bra plats: den första boningen anläggs ändå där det går, en senare väntar
    if (!here || (!site && mine(view, seat).length) || foundCityProblem(view, here) || foundRelationRisks(view, here, view.relationTo).length) continue;
    act(s => foundCity(s, seat, id));
  }
}
function growBorders({ seat, see, act }) {
  const full = new Set();   // boningar utan någon ruta att ta
  for (let k = 0; k < 20; k++) {
    const view = see(), city = mine(view, seat).find(c => c.expand > 0 && !full.has(c.id));
    if (!city) return;
    const grid = gridOf(view.map);
    const list = [...borderCandidates(view, city)].filter(i => !view.taken.has(i) && !expandRelationRisks(view, seat, i, view.relationTo).length).map(i => {
      const y = tileYields(view.map, i);
      return { i, score: y.food + y.production * 1.5 + resourcesOnTile(view, i, view.techs).length };
    }).sort((a, b) => b.score - a.score || a.i - b.i);
    const at = list[0] && grid.coord(list[0].i);
    if (!at || !act(s => expandBorder(s, seat, city.id, at.q, at.r))) full.add(city.id);
  }
}

// ---- Byggen ----
function chooseBuilds({ seat, see, act }) {
  for (const { id } of mine(see(), seat)) {
    const view = see(), city = view.cities.find(c => c.id === id);
    if (city.build && !isProject(city.build)) continue;
    // det första på önskelistan som reglerna godtar; ett projekt som redan pågår får fortsätta
    for (const build of wishes(view, seat, city)) if (build === city.build || act(s => setCityBuild(s, seat, id, build))) break;
  }
}
function wishes(view, seat, city) {
  const out = [], cities = mine(view, seat), units = own(view, seat);
  const making = type => cities.filter(c => c.id !== city.id && c.build === type).length;
  const has = b => (city.buildings ?? []).includes(b);
  const soldiers = units.filter(fights), workers = units.filter(isWorker).length + making("worker");
  const soldier = BUILDABLE.filter(t => UNIT_TYPES[t].guard && buildExists(t, view)).sort((a, b) => UNIT_TYPES[b].guard - UNIT_TYPES[a].guard), coming = soldier.reduce((n, t) => n + making(t), 0);
  if (soldiers.length + coming < cities.length) out.push(...soldier);   // en vakt till varje boning
  if (!has("toolshed")) out.push("toolshed");
  const roads = view.techs.includes("roadbuilding"), loose = view.loose?.length ?? 0;
  const jobs = jobsFor(view, seat).length;
  if (workers < Math.min(jobs + (roads && loose ? 1 : 0), cities.length + 1)) out.push("worker");
  // en boning till: när de som finns har förbindelse, och det finns en bra plats
  const wanted = Math.min(MAX_CITIES, 2 + Math.floor((view.turn ?? 1) / ROUNDS_PER_CITY));
  if (cities.length < wanted && !loose && (roads || cities.length < 2) && !units.some(isSettler) && !making("settler")
    && bestSite(view, seat, { type: "settler", owner: seat, q: city.q, r: city.r })) out.push("settler");
  for (const b of ["granary", "barracks"]) if (!has(b) && !(b === "barracks" && !unitRoomProblem(view, city))) out.push(b);
  if (soldiers.length + coming < cities.length * 2 + 1 && cityUnits(view.units, city).length < maxUnits(city, view) - 1) out.push(...soldier);
  out.push(...(citySize(city) < 4 ? ["gatherFood", "elderThinks"] : ["elderThinks", "gatherFood"]));
  return out;
}

// ---- Arbetare ----

// Hur många rutor väg som fattas från sätets nät till varje ruta, och vilka. En flod förbinder av sig själv, men från floden upp på en väg
// behövs en bro (samma regler som connectedTiles). Varje ruta finns därför två gånger: på väg och på flod.
function linkCosts(view, seat) {
  if (view.link) return view.link;
  const grid = gridOf(view.map), n = grid.count, roads = roadsOf(view), map = view.map, net = connectedTiles(view, seat), bridges = view.techs.includes("bridgebuilding");
  const cities = new Map(view.cities.map(c => [tileOf(view, c), c.owner]));
  const roadLike = i => cities.get(i) === seat || (!!roads[i] && !cities.has(i));
  const price = i => (roadLike(i) ? 0 : cities.has(i) || view.closed.has(i) || tileMoveCost(map, i) == null ? null : hasRiver(map, i) ? (bridges ? 4 : null) : 1);
  const dist = new Map(), from = new Map(), buckets = [[]];
  const add = (k, d, prev) => { if (d >= (dist.get(k) ?? Infinity)) return; dist.set(k, d); from.set(k, prev); (buckets[d] ??= []).push(k); };
  for (const i of net) { if (roadLike(i)) add(i, 0, null); if (hasRiver(map, i)) add(i + n, 0, null); }
  for (let d = 0; d < buckets.length; d++) for (const k of buckets[d] ?? []) {
    if (dist.get(k) !== d) continue;
    const i = k % n, river = k >= n;
    if (river) { const p = price(i); if (p != null) add(i, d + p, k); }
    else if (hasRiver(map, i)) add(i + n, d, k);
    for (const { j, d: way } of grid.neighbors(i)) {
      if (j === undefined || map.terrain[j] == null) continue;
      if (river) { if (alongRiver(map, i, way) && hasRiver(map, j)) add(j + n, d, k); }
      else { const p = price(j); if (p != null) add(j, d + p, k); }
    }
  }
  const cost = i => Math.min(dist.get(i) ?? Infinity, dist.get(i + n) ?? Infinity);
  const missing = i => {   // rutorna som ska få väg, sätets håll först
    const out = [];
    for (let k = (dist.get(i) ?? Infinity) <= (dist.get(i + n) ?? Infinity) ? i : i + n; k != null; k = from.get(k)) if (k < n && !roadLike(k)) out.unshift(k);
    return out;
  };
  return view.link = { cost, missing };
}
// Vad det är värt för boningen att få resursen utvunnen
function resourceValue(view, city, r) {
  const total = cityResources(view, city, view.techs)[r] ?? 0, free = cityResourceBalance(view, city, view.techs)[r]?.free ?? 0;
  if (resourceInfo(r)?.cityFood) return 5;
  if (!free) return total ? 3 : 5;   // den första ger produktion och behövs till byggen
  return 0;
}
// Resurser värda en arbetare: rutan, resursen och värdet
function jobsFor(view, seat, worker = null) {
  if (!worker && view.jobs) return view.jobs;
  const grid = gridOf(view.map), cities = mine(view, seat), out = [];
  const inside = i => cities.find(c => c.territory.includes(i));
  for (const home of worker ? [cities.find(c => c.id === worker.home) ?? cities[0]] : cities) {
    if (!home) continue;
    const who = worker ?? { id: -1, type: "worker", owner: seat, home: home.id, q: home.q, r: home.r };
    const tiles = extractableTiles(view, who, view.techs, worker ? EXTRACT_REACH : 3);
    if (worker) {   // rutan den står på är inte med i listan
      const at = tileOf(view, worker), here = view.map.improvements[at] ? [] : resourcesOnTile(view, at, view.techs).filter(r => !improveProblem(view, { ...worker, mp: 1, work: undefined }, r, view.techs));
      if (here.length) tiles.set(at, here);
    }
    for (const [i, list] of tiles) {
      const c = inside(i) ?? home;
      if (!inside(i) && grid.dist(home, grid.coord(i)) > 3) continue;   // långt från hemmet: går lätt förlorad
      for (const r of list) { const value = resourceValue(view, c, r); if (value) out.push({ i, r, value: value + (inside(i) ? 1 : 0) }); }
    }
  }
  const best = new Map();
  for (const j of out) if (j.value > (best.get(j.i)?.value ?? 0)) best.set(j.i, j);
  const jobs = [...best.values()];
  if (!worker) view.jobs = jobs;
  return jobs;
}
function runWorkers(me) {
  const { seat, see, act } = me, claimed = new Set();
  for (const { id } of own(see(), seat).filter(isWorker)) {
    const view = see(), worker = view.units.find(u => u.id === id);
    if (!worker || worker.work) continue;
    if (buildRoads(me, id)) continue;
    const far = distances(view, worker, tileOf(view, worker));
    const job = jobsFor(view, seat, worker).filter(j => far.has(j.i) && !claimed.has(j.i)).sort((a, b) => (b.value - far.get(b.i) * 0.5) - (a.value - far.get(a.i) * 0.5) || a.i - b.i)[0];
    if (job) {
      claimed.add(job.i);
      if (walk(me, id, job.i)) act(s => startImprove(s, seat, id, job.r));
      continue;
    }
    settleDown(me, id);
  }
}
// Vägen till en boning utan förbindelse. Ger true om arbetaren har det uppdraget
function buildRoads(me, id) {
  const { seat, see, act } = me, view = see(), worker = view.units.find(u => u.id === id);
  if (!view.loose?.length || !view.techs.includes("roadbuilding")) return false;
  const building = new Set(own(view, seat).filter(isWorker).filter(u => u.work?.road).map(u => u.work.tile));
  const link = linkCosts(view, seat), far = distances(view, worker, tileOf(view, worker));
  const todo = view.loose.map(c => view.cities.find(x => x.id === c)).filter(Boolean).flatMap(c => link.missing(tileOf(view, c)))
    .filter(i => !building.has(i) && far.has(i) && !roadProblem(view, { ...worker, ...gridOf(view.map).coord(i), mp: 1, riverStep: false }, view.techs));
  if (!todo.length) return false;
  const goal = todo.reduce((a, b) => (far.get(b) < far.get(a) ? b : a));
  if (walk(me, id, goal)) act(s => startRoad(s, seat, id));
  return true;
}
function settleDown({ seat, see, act }, id) {
  const unit = see().units.find(u => u.id === id);
  if (unit && !unit.fortify) act(s => startFortify(s, seat, id));
}

// ---- Stridande enheter: en vakt i varje boning, resten utforskar ----
function runSoldiers(me) {
  const { seat, see, act } = me;
  const free = new Set(own(see(), seat).filter(u => fights(u) && !UNIT_TYPES[u.type].naval).map(u => u.id)), grid = gridOf(see().map);
  const guard = (id, city) => {
    free.delete(id);
    if (!walk(me, id, tileOf(see(), city))) return;
    const view = see(), unit = view.units.find(u => u.id === id);
    // vakten hör till boningen den vaktar, så att det finns plats för nya enheter där den kom ifrån
    if (unit.home !== city.id && !transferProblem(view, unit, city.id) && act(s => transferUnit(s, seat, id, city.id))) return;
    settleDown(me, id);
  };
  for (const city of mine(see(), seat).sort((a, b) => Number(isCapital(see().cities, b)) - Number(isCapital(see().cities, a)))) {
    const units = see().units.filter(u => free.has(u.id));
    if (!units.length) break;
    guard(units.reduce((a, b) => (grid.dist(b, city) < grid.dist(a, city) ? b : a)).id, city);
  }
  for (const id of free) {
    if (explore(me, id)) continue;
    // inget kvar att utforska: hem
    const view = see(), unit = view.units.find(u => u.id === id), home = view.cities.find(c => c.id === unit?.home) ?? mine(view, seat)[0];
    if (!unit) continue;
    if (home && grid.dist(unit, home) > 2) walk(me, id, tileOf(view, home));
    settleDown(me, id);
  }
}
// Mot den ruta i närheten där det finns mest okänt att se. Ger false när det inte finns något
function explore(me, id) {
  const view = me.see(), unit = view.units.find(u => u.id === id), grid = gridOf(view.map);
  if (!unit) return false;
  const far = distances(view, unit, tileOf(view, unit)), unknown = i => view.map.terrain[i] == null;
  const others = new Set(view.units.filter(u => u.id !== id).map(u => tileOf(view, u)));
  let best = null;
  for (const [i, d] of far) {
    if (!d || others.has(i) || isSea(view.map.terrain[i])) continue;
    let gain = 0;
    for (const { j } of grid.neighbors(i)) if (j !== undefined) { if (unknown(j)) gain += 2; else for (const { j: k } of grid.neighbors(j)) if (k !== undefined && unknown(k)) gain += 0.5; }
    if (!gain) continue;
    const score = Math.min(gain, 8) - d;
    if (!best || score > best.score) best = { i, score };
  }
  if (!best) return false;
  walk(me, id, best.i);
  return true;
}

// ---- Datorspelarnas turer efter en människas drag ----
export const humansLeft = state => activeSeats(state).filter(s => !isBot(state, s));
// Slut: en spelare kvar, eller bara datorspelare kvar (då finns ingen som väntar på dem)
export const gameEnded = state => state.winner != null || !humansLeft(state).length;
// Spelar tills en människa står på tur. Ger { state, events }, varje händelse med rundan den hände i (turn).
// Går något fel i en datortur görs den om till en tom tur, så att spelet aldrig stannar.
export function playBots(state, turn = botTurn) {
  const events = [];
  while (!gameEnded(state) && isBot(state, state.currentSeat)) {
    const { currentSeat: seat, turn: round } = state;
    let out;
    try { out = turn(state, seat); } catch (e) { console.error("datorspelare:", e); out = emptyTurn(state, seat); }
    events.push(...out.events.map(e => ({ ...e, turn: round })));
    state = out.state;
  }
  return { state, events };
}
function emptyTurn(state, seat) {
  const events = [], act = rule => { try { const out = rule(state); state = out.state; events.push(out.event); return true; } catch { return false; } };
  if (state.pendingCapture?.seat === seat) act(s => chooseCapture(s, seat, "take"));
  for (let k = 0; k < 8; k++) { const call = openCalls(state).find(c => c.to === seat); if (!call || !act(s => answerCall(s, seat, call.id, false))) break; }
  const ended = endTurn(state, seat);
  return { state: updateContacts(ended.state), events: [...events, ended.event] };
}
