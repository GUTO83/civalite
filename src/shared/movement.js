// Förflyttning: vart en enhet kan gå, kontrollzoner, draget och terräng som skadar.
import { gridOf } from "./grid.js";
import { TERRAIN, FEATURES } from "./terrain.js";
import { UNIT_TYPES, fights } from "./units.js";
import { eventUnit } from "./unitnames.js";
import { wallStands } from "./buildings.js";
import { tileMoveCost, unitMoveCost, alongRiver, RIVER_MOVE, hasRiver } from "./tiles.js";
import { borderOwners } from "./territory.js";
import { visibleTiles } from "./sight.js";
import { closedForts, roadsOf, ROAD_MOVE, harborOwner, harborShore } from "./structures.js";
import { movesLeft, maxMoves, maxHp } from "./unitstate.js";
import { relationBetween, worsenRelation, hasPassage } from "./relations.js";
import { CAPTURE_CHOICES, captureCity } from "./conquest.js";

// ---- Förflyttning ----

// Rutor en enhet kan gå till den här turen, med vägen dit.
// world = { map: { width, height, wrapX (eller radius), terrain, rivers }, units, cities } – antingen hela
// tillståndet (servern) eller spelarens vy (webbläsaren, där okänd terräng är null och bara
// synliga enheter finns).
// Regler: en ruta kostar tileMoveCost (terräng + flod); enheten får bara gå in om poängen räcker,
// utom första steget när den har alla sina poäng kvar (Gustafs beslut 2026-12-03 – annars kunde
// ingen gå in på skog eller kulle med flod, som kostar 3).
// Fiender och deras boningar stoppar; egna enheter går att passera, men på en ruta får det stå högst en militär
// och en civil enhet.
// Ger Map(rutindex -> { i, q, r, left, path: [[q, r], …] }) utan startrutan.
// Andra spelares figurer går att gå igenom om relationen inte är fientlig eller krig, men man får inte stanna på
// deras ruta (Gustafs önskemål 2026-12-06). world.relationTo(seat) ger relationen i spelarens vy; annars state.relations.
const PASSABLE_RELATION = rel => rel !== "war" && rel !== "hostile";
// Har o en kontrollzon som gäller unit? Bara om båda är skepp eller båda landenheter (Gustafs beslut 2026-12-21)
const sameZoc = (unit, o) => !!UNIT_TYPES[o.type]?.naval === !!UNIT_TYPES[unit.type]?.naval;
// opts.direct: ge bara det raka steget till varje granne, utan platsbyten (används när platsbytet själv prövas)
// Rutor i kontrollzonen hos spelare som unit:s ägare är fientlig eller i krig med (stridande figurers ruta och
// grannar). För markeringen av förflyttningen (Gustafs önskemål 2026-12-13).
export function enemyZocTiles(world, unit) {
  const out = new Set();
  const grid = gridOf(world.map);
  const relationTo = other => (world.relationTo ? world.relationTo(other) : relationBetween(world, unit.owner, other));
  for (const o of world.units ?? []) {
    if (o.owner === unit.owner || !fights(o) || PASSABLE_RELATION(relationTo(o.owner)) || !sameZoc(unit, o)) continue;
    const i = grid.index(o.q, o.r);
    for (const k of [i, ...grid.neighbors(i).map(({ j }) => j)]) if (k !== undefined) out.add(k);
  }
  return out;
}
// Gustafs beslut 2026-12-20: förflyttningen skeppet måste ha kvar för att landsätta eller ta ombord
export const SHIP_LOAD_MOVES = 1;
// Gustafs beslut 2026-12-20: förflyttningen landenheten måste ha kvar för att gå ombord via egen hamn
export const BOARD_MOVES = 1;
// Vilken väg till samma ruta som är bäst (Gustafs önskemål 2026-12-22): den som lämnar mest förflyttning kvar, sedan den som
// har extrasteget kvar, sedan den kortaste och sist den som följer vägen mest (onRoad: antal steg från väg till väg)
const extraLeft = s => (s.bonus || s.zoc || s.stop || !s.viaRiver ? 0 : 1);
function betterRoute(a, b) {
  if (a.left !== b.left) return a.left > b.left;
  if (extraLeft(a) !== extraLeft(b)) return extraLeft(a) > extraLeft(b);
  if (a.path.length !== b.path.length) return a.path.length < b.path.length;
  return a.onRoad > b.onRoad;
}
export function reachableTiles(world, unit, opts = {}) {
  const grid = gridOf(world.map);
  const civilian = !!UNIT_TYPES[unit.type]?.civilian;
  const occupants = new Map();
  for (const u of world.units) {
    if (u.id === unit.id) continue;
    const i = grid.index(u.q, u.r);
    if (!occupants.has(i)) occupants.set(i, []);
    occupants.get(i).push(u);
  }
  const foreignCities = new Set((world.cities ?? []).filter(c => c.owner !== unit.owner).map(c => grid.index(c.q, c.r)));
  // en mur som står stänger ute alla andra; opts.ignoreWalls: när muren själv anfalls (attackProblem)
  // och en fästning som står
  const walled = new Set(opts.ignoreWalls ? [] : [...(world.cities ?? []).filter(c => c.owner !== unit.owner && wallStands(c)).map(c => grid.index(c.q, c.r)),
    ...closedForts(world, unit.owner)]);
  // väg till väg (en boning räknas som väg) kostar ROAD_MOVE och längs floden RIVER_MOVE (båda som ett fält),
  // annars rutans vanliga kostnad. Längs floden = rivers[från] har riktningen d mot grannen (floden rinner dit);
  // två flodrutor bredvid varandra som inte hänger ihop räknas inte.
  const cityTiles = new Set((world.cities ?? []).map(c => grid.index(c.q, c.r)));
  const roads = roadsOf(world);
  const roadLike = i => !!roads[i] || cityTiles.has(i);
  // förflyttningen hålls i exakta tredjedelar (vägsteg), utan avrundningsfel som växer
  const thirds = x => { const t = Math.round(x * 3); return Math.abs(x * 3 - t) < 1e-6 ? t / 3 : x; };
  // längs floden: som ett vanligt fält, oavsett terräng och flodens extra kostnad (Gustafs beslut 2026-12-03)
  // in på en väg från en ruta utan väg: kostar som om vägen inte fanns – rutans vanliga kostnad (skog kostar för
  // skogen); men den stoppar inte, inte heller upp på en bro (Gustafs beslut 2026-12-05)
  // ut på vattnet från land (Gustafs önskemål 2026-12-10): som in på en flodruta utifrån
  const embarks = (from, to) => tileMoveCost(world.map, to) == null && tileMoveCost(world.map, from) != null;
  // in i en egen boning kostar som ett fält
  const ownCityTiles = new Set((world.cities ?? []).filter(c => c.owner === unit.owner).map(c => grid.index(c.q, c.r)));
  const stepCost = (from, to, d) => (roadLike(from) && roadLike(to) ? ROAD_MOVE
    : ownCityTiles.has(to) && !naval ? Math.min(TERRAIN.field.move, (unitMoveCost(world, unit, to) ?? 1))
    : alongRiver(world.map, from, d) ? RIVER_MOVE
    : (unitMoveCost(world, unit, to) ?? 1) + (embarks(from, to) ? FEATURES.river.move ?? 0 : 0));   // ombord: som ett fält
  // en stridande figur får gå in på en annan spelares boning där ingen av dennes enheter står, som sista
  // steg (capture: ta över eller rasera, Gustafs beslut 2026-12-04); andra går inte in på andras boningar
  const military = civilian ? !!UNIT_TYPES[unit.type].siege && opts.attackAt != null : !!UNIT_TYPES[unit.type]?.strength;   // murbräckan anfaller muren men går inte in
  const relationTo = other => (world.relationTo ? world.relationTo(other) : relationBetween(world, unit.owner, other));
  // ombord (Gustafs beslut 2026-12-16): en egen galär med plats tar en enhet som går ut till den; det tar resten av
  // förflyttningen. Gäller inte andra skepp.
  const naval = !!UNIT_TYPES[unit.type]?.naval;
  const carrierAt = i => (naval ? null : (occupants.get(i) ?? []).find(o => o.owner === unit.owner && UNIT_TYPES[o.type]?.naval
    && (world.units ?? []).filter(x => x.aboard === o.id && x.id !== unit.id).length < (UNIT_TYPES[o.type].cargo ?? 0)) ?? null);
  const boards = i => tileMoveCost(world.map, i) == null && !!carrierAt(i);   // även med kanot: in på galären = ombord
  const canPass = i => {
    const t = world.map.terrain[i];
    if (t == null || (unitMoveCost(world, unit, i) == null && !boards(i)) || (foreignCities.has(i) && !military) || walled.has(i)) return false;
    return (occupants.get(i) ?? []).every(o => o.owner === unit.owner || PASSABLE_RELATION(relationTo(o.owner)));
  };
  // kontrollzon (Gustafs önskemål 2026-12-11): rutorna med och intill en stridande figur hos en spelare man är fientlig eller i krig
  // med. Claudes val: bara stridande figurer har en zon, men den gäller alla figurer som går.
  const zoc = new Map();   // ruta → ägarna vars zon den ligger i
  const zoneNow = o => !PASSABLE_RELATION(relationTo(o));
  for (const o of world.units) if (o.owner !== unit.owner && fights(o) && sameZoc(unit, o) && zoneNow(o.owner)) {
    const i = grid.index(o.q, o.r);
    for (const k of [i, ...grid.neighbors(i).map(({ j }) => j)]) if (k !== undefined) (zoc.get(k) ?? zoc.set(k, new Set()).get(k)).add(o.owner);
  }
  // In i zonen utifrån och ut ur den kostar som vanligt (Gustafs önskemål 2026-12-13); från zonen till zonen går bara som
  // turens första steg från rutan figuren står på (och tar då all förflyttning) – har den gått in i zonen den här turen
  // kan den inte gå vidare till en annan zonruta, bara anfalla (opts.attackAt) eller gå ut ur zonen.
  // steget från a till b går från zonen till zonen hos någon vars zon gäller för steget
  const zocStep = (a, b) => [...(zoc.get(b) ?? [])].some(o => zoc.get(a)?.has(o));
  // stanna: ingen annan spelares figur, och ingen egen av samma slag (stridande + civil går bra)
  // (ombord på en egen galär går också; och ett skepp krockar inte med enheten det bär)
  const canStop = i => (!naval && !!carrierAt(i) && (occupants.get(i) ?? []).every(o => o.owner === unit.owner))
    || !(occupants.get(i) ?? []).some(o => (o.owner !== unit.owner || !!UNIT_TYPES[o.type]?.civilian === civilian) && !(o.aboard != null && naval));

  const startIdx = grid.index(unit.q, unit.r);
  const fullMoves = movesLeft(unit) >= maxMoves(unit);
  // Gustafs önskemål 2026-12-15: stridande enheter – ut på vattnet tar all förflyttning, i land bara som
  // turens första steg med alla poäng kvar
  // även arbetare och bosättare
  const wet = k => tileMoveCost(world.map, k) == null;
  // viaRiver: kom figuren hit längs floden (eller över en bro)? Efter ett steg in på en flodruta utifrån får den
  // inte gå vidare med extrasteget (Gustafs beslut 2026-12-04); unit.viaRiver === false sparas av applyMove.
  const best = new Map([[startIdx, { i: startIdx, q: unit.q, r: unit.r, left: movesLeft(unit), viaRiver: unit.viaRiver !== false, path: [[unit.q, unit.r]] }]]);
  const direct = new Map();   // det raka steget till varje granne, även när en omväg är lika bra eller bättre (platsbyte)
  const spent = ship => !!ship && movesLeft(ship) < SHIP_LOAD_MOVES;
  if (unit.aboard != null && spent(world.units.find(u => u.id === unit.aboard))) return new Map();   // skeppet kan inte landsätta
  const queue = [...best.values()];
  while (queue.length) {
    queue.sort((a, b) => b.left - a.left);
    const cur = queue.shift();
    // extrasteget längs floden eller vägen (Gustafs beslut 2026-12-04): ett steg utöver poängen, ett per tur
    // (floden och vägen delar på det), och det blir alltid det sista steget (poängen är då slut)
    const bonusFree = !unit.riverStep && !cur.bonus && cur.viaRiver;
    if (cur.zoc || cur.stop || (cur.left <= 0 && !bonusFree)) continue;   // i en kontrollzon (och ut på vattnet) tar förflyttningen slut
    for (const { j, d } of grid.neighbors(cur.i)) {
      if (j === undefined || !canPass(j)) continue;
      // via en egen hamn inget straff (Gustafs beslut 2026-12-16)
      const ownHarbor = k => harborOwner(world, k) === unit.owner;
      if (unit.aboard != null && wet(j)) continue;   // ombord: bara i land
      // ombord bara från land; från vattnet är skeppets ruta som vilken vattenruta som helst
      const beside = wet(cur.i) && boards(j);
      if (beside && unitMoveCost(world, unit, j) == null) continue;
      if (!beside && boards(j) && spent(carrierAt(j))) continue;   // skeppet har ingen förflyttning kvar: inte heller bredvid det
      const harborLanding = ownHarbor(cur.i) && harborShore(world, cur.i) === j;
      const ashore = wet(cur.i) && !wet(j) && !harborLanding, afloat = !wet(cur.i) && wet(j)
        && !(ownHarbor(j) && harborShore(world, j) === cur.i);
      if (ashore && !(cur.i === startIdx && fullMoves)) continue;   // i land: bara först, med alla poäng
      // ombord från bryggans landruta i egen hamn med minst 1 kvar, annars bara som första steg med alla poäng
      const loading = boards(j) && !beside;
      if (loading && !(ownHarbor(j) && harborShore(world, j) === cur.i ? cur.left >= BOARD_MOVES - 1e-6 : cur.i === startIdx && fullMoves)) continue;
      const cost = stepCost(cur.i, j, d);
      let bonus = false;
      if (!loading && cost > cur.left + 1e-6 && !(fullMoves && cur.i === startIdx)) {   // poängen räcker inte
        if (!(bonusFree && (alongRiver(world.map, cur.i, d) || (roadLike(cur.i) && roadLike(j))))) continue;
        bonus = true;
      }
      const inZoc = zocStep(cur.i, j);   // från zonen till zonen
      if (inZoc && !(cur.i === startIdx && fullMoves) && j !== opts.attackAt) continue;
      // Gustafs önskemål 2026-12-12: från zonen till zonen går inte alls; ett anfall på en figur
      // (opts.attackAt) går om förflyttningen räcker, och kostar som vanligt
      const aboard = boards(j) && !beside;   // ombord på en egen galär: resten av förflyttningen går åt
      const landed = ashore   // i land: all förflyttning går åt
        || (wet(cur.i) && !wet(j) && harborLanding);   // även via egen hamn
      const left = afloat || aboard || landed || (inZoc && j !== opts.attackAt) ? 0 : Math.max(0, thirds(cur.left - cost));
      // spärr för extrasteget bara efter ett steg in på en flodruta utifrån; att gå in på en väg utifrån
      // spärrar inte (Gustafs beslut 2026-12-04)
      // en bro (väg på flodrutan) stoppar aldrig, inte heller upp på den utifrån; bara en flodruta utan bro gör det
      // (Gustafs beslut 2026-12-05)
      const viaRiver = (!hasRiver(world.map, j) || alongRiver(world.map, cur.i, d) || roadLike(j)) && !embarks(cur.i, j);
      const { q, r } = grid.coord(j);
      const step = { i: j, q, r, left, bonus, viaRiver, path: [...cur.path, [q, r]], ...(inZoc ? { zoc: true } : {}),
        ...(afloat || aboard || landed ? { stop: true } : {}), ...(aboard ? { board: carrierAt(j).id } : {}), ...(foreignCities.has(j) ? { capture: true } : {}),
        onRoad: (cur.onRoad ?? 0) + (roadLike(cur.i) && roadLike(j) ? 1 : 0) };
      if (cur.i === startIdx) direct.set(j, step);
      const old = best.get(j);
      if (old?.board != null && step.board == null) continue;   // kan den gå ombord gör den det
      if (old && !(step.board != null && old.board == null) && !betterRoute(step, old)) continue;
      if (foreignCities.has(j)) { best.set(j, step); continue; }   // in i boningen, inte igenom
      best.set(j, step);
      queue.push(step);
    }
  }
  best.delete(startIdx);
  if (opts.direct) return new Map([...direct].filter(([i]) => canStop(i)));
  for (const i of [...best.keys()]) {
    const besideShip = !naval && best.get(i).board == null && !!carrierAt(i);   // bredvid skeppet, inte ombord
    if (besideShip ? civilian && !(occupants.get(i) ?? []).some(o => o.owner !== unit.owner || UNIT_TYPES[o.type]?.civilian) : canStop(i)) continue;
    // platsbyte (Gustafs önskemål 2026-12-06; Claudes val: bara med en egen figur av samma slag på en granne, och den
    // andra måste själv kunna gå hit med sin egen förflyttning – det kostar den som ett vanligt steg). Båda tar det raka steget: fanns en lika bra omväg (t.ex. längs floden) gick bytet
    // förut inte (fel rättat 2026-12-19)
    const step = direct.get(i);
    const mates = occupants.get(i) ?? [];
    // lasten på ett skepp byter inte plats, och en landenhet byter inte plats med ett skepp (lasten hade blivit kvar; rättat 2026-12-20)
    const mate = mates.find(o => o.owner === unit.owner && o.aboard == null && !!UNIT_TYPES[o.type]?.civilian === civilian && (naval || !UNIT_TYPES[o.type]?.naval));
    const swap = mate && step && mates.every(o => o.owner === unit.owner) && !step.capture
      ? reachableTiles({ ...world, units: world.units.filter(u => u.id !== unit.id) }, mate, { direct: true }).get(startIdx) : null;
    if (swap) best.set(i, { ...step, swap: { id: mate.id, left: swap.left, bonus: swap.bonus, viaRiver: swap.viaRiver } });
    else best.delete(i);
  }
  return best;
}

// Åt vilket håll en figur är vänd (Gustafs beslut 2026-12-03): vinkeln (rotation kring höjdaxeln,
// framsidan +z) från ruta a mot ruta b, avrundad. Sparas på enheten (unit.facing) när den går eller
// anfaller, så att den står kvar vänd åt det hållet – efter omladdning och för alla spelare.
export function facingAngle(grid, a, b) {
  const p = grid.pos(a.q, a.r), t = grid.pos(b.q, b.r);
  let dx = t.x - p.x;
  if (grid.wrapWidth) dx -= Math.round(dx / grid.wrapWidth) * grid.wrapWidth;   // kortaste vägen runt jorden
  return Math.round(Math.atan2(dx, t.z - p.z) * 100) / 100;
}

// Flyttar en enhet. Kastar ett fel om draget inte är tillåtet. Ger nytt tillstånd och en
// händelse för uppspelningen: vägen steg för steg och, för varje steg, vilka andra spelare
// som såg den rutan i just det ögonblicket.
export function applyMove(state, seat, unitId, q, r, choice = null) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (movesLeft(unit) <= 0 && unit.riverStep) throw new Error("Enheten har inga förflyttningspoäng kvar");
  const grid = gridOf(state.map);
  const target = reachableTiles(state, unit).get(grid.index(q, r));
  if (!target) throw new Error("Enheten kan inte gå dit");
  if (target.capture && !CAPTURE_CHOICES.includes(choice)) throw new Error("Välj att ta över eller rasera boningen");

  const others = [];
  for (let s = 0; s < state.settings.players; s++) if (s !== seat) others.push([s, visibleTiles(state, s)]);
  const seenBy = target.path.map(([pq, pr]) => others.filter(([, vis]) => vis.has(grid.index(pq, pr))).map(([s]) => s));

  // målrutans riktiga koordinater (runt jorden kan samma ruta skrivas på två sätt)
  // en arbetare som går iväg avbryter sitt arbete, och en förskansad figur som går är inte förskansad längre
  const swap = target.swap;
  const wetAt = k => tileMoveCost(state.map, k) == null, inHarbor = k => harborOwner(state, k) === seat;
  const fromIdx = grid.index(unit.q, unit.r), toIdx = grid.index(target.q, target.r);
  const shipSpent = target.board != null && !(inHarbor(toIdx) && harborShore(state, toIdx) === (target.path?.length > 1 ? grid.index(...target.path[target.path.length - 2]) : fromIdx)) ? target.board
    : unit.aboard != null && !wetAt(toIdx) && !(inHarbor(fromIdx) && harborShore(state, fromIdx) === toIdx) ? unit.aboard : null;
  const units = state.units.map(u => {
    if (swap && u.id === swap.id) {
      // platsbyte: den andra figuren går till figurens förra ruta (avbryter arbete och förskansning som ett vanligt steg)
      const { work, fortify, viaRiver: _prev, ...rest } = u;
      return { ...rest, q: unit.q, r: unit.r, mp: swap.left, ...(swap.bonus ? { riverStep: true } : {}), ...(swap.viaRiver ? {} : { viaRiver: false }), acted: true, facing: facingAngle(grid, { q: target.q, r: target.r }, unit) };
    }
    // enheten galären bär följer med (Gustafs beslut 2026-12-16)
    if (u.aboard === unitId) return { ...u, q: target.q, r: target.r };
    if (swap && u.aboard === swap.id) return { ...u, q: unit.q, r: unit.r };   // och lasten på skeppet den byter plats med
    // ombordstigning och landsättning tar också galärens förflyttning (inte i egen hamn)
    if (shipSpent != null && u.id === shipSpent) return { ...u, mp: 0, riverStep: true };
    if (u.id !== unitId) return u;
    const { work, fortify, viaRiver: _prev, aboard: _was, ...rest } = u;   // går man från galären är man inte ombord längre
    const [a, b] = target.path.slice(-2).map(([pq, pr]) => ({ q: pq, r: pr }));
    return { ...rest, ...(target.board != null ? { aboard: target.board } : {}), q: target.q, r: target.r, mp: target.left, ...(target.bonus || target.zoc || target.stop ? { riverStep: true } : {}),   // kontrollzon: inget extrasteg efteråt
       ...(target.viaRiver ? {} : { viaRiver: false }), acted: true, facing: facingAngle(grid, a, b) };   // acted: läker inte den här rundan
  });
  let next = { ...state, units };
  let captured = null;
  if (target.capture) {
    // Gustafs önskemål 2026-12-13: att inta någons boning är krig, även en allierads eller med fri passage
    const owner = next.cities.find(c => grid.index(c.q, c.r) === grid.index(target.q, target.r))?.owner;
    if (owner != null && relationBetween(next, seat, owner) !== "war") {
      next = worsenRelation(next, seat, owner, "war");   // notisen: intruded nedan
    }
    ({ state: next, captured } = captureCity(next, seat, grid.index(target.q, target.r), choice));
  }
  const explored = new Set(state.explored[seat]);
  for (const i of visibleTiles(next, seat)) explored.add(i);
  next.explored = state.explored.map((e, s) => (s === seat ? [...explored].sort((a, b) => a - b) : e));

  // in på en annan spelares område utan lov: krig (Gustafs beslut 2026-12-04; lov finns inte än)
  const owners = borderOwners(state);
  let out = next;
  for (const [pq, pr] of target.path.slice(1)) {
    const o = owners.get(grid.index(pq, pr));
    if (o != null && o !== seat && !hasPassage(state, seat, o)) out = worsenRelation(out, seat, o, "war");   // fri passage: inget krig
  }
  // de som draget gjorde krig med får en notis (Gustafs önskemål 2026-12-12)
  const intruded = [...new Set(target.path.slice(1).map(([pq, pr]) => owners.get(grid.index(pq, pr))))]
    .filter(o => o != null && o !== seat && relationBetween(state, seat, o) !== "war" && relationBetween(out, seat, o) === "war");
  return {
    state: out,
    event: { type: "move", seat, payload: { unit: eventUnit(unit, state), path: target.path, seenBy, ...(captured ? { captured } : {}),
      ...(intruded.length ? { intruded } : {}),
      ...(swap ? { swap: (m => ({ unit: eventUnit(m, state), path: [[target.q, target.r], [unit.q, unit.r]],
        seenBy: [[target.q, target.r], [unit.q, unit.r]].map(([pq, pr]) => others.filter(([, vis]) => vis.has(grid.index(pq, pr))).map(([s]) => s)) }))(state.units.find(u => u.id === swap.id)) } : {}) } },
  };
}

// Gustafs beslut 2026-12-25: öknen tar DESERT_DAMAGE i hälsa när ägaren avslutar sin tur. Inte enheter utan hälsa
// (arbetare, bosättare), ombord på ett skepp eller i en egen boning.
export const DESERT_DAMAGE = 1;
export const desertHurts = (world, i) => world.map.terrain[i] === "desert";
// Gustafs beslut 2026-12-25: havet gör samma sak med skepp. Kustvatten och sjöar räknas inte, och en egen hamn skyddar.
export const seaHurts = (world, i) => world.map.terrain[i] === "water";
export const hazardFor = (world, unit, i) => (maxHp(unit) == null || unit.aboard != null ? false
  : UNIT_TYPES[unit.type]?.naval ? seaHurts(world, i) && harborOwner(world, i) !== unit.owner : desertHurts(world, i));
