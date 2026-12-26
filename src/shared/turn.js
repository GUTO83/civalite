// När en spelare avslutar sin tur: endTurn är listan över stegen, som står i samma ordning nedanför. Ordningen är en del av reglerna.
// Varje steg får t = { state, next, seat, p, loose, log } och ändrar bara next (spelet som det blir) och log (det som händelsen berättar):
//   state  läget när turen avslutades (med handelsvägarna uppdaterade) · seat  den som avslutar · p  den som står på tur
//   loose  p:s boningar utan förbindelse med sätet, som läget var när turen började räknas
import { gridOf } from "./grid.js";
import { RESOURCES } from "./resources.js";
import { playerTechs, TECHS, techCost } from "./techs.js";
import { isSea } from "./terrain.js";
import { UNIT_TYPES } from "./units.js";
import { speedFactor, round1 } from "./rules.js";
import { unitKind, kindMark } from "./unitnames.js";
import { REPAIRS, wallWaits, repairOf, isProject, buildCost, buildInfo, repairWall, BUILDINGS, replacedWall, WALLS, wallHp, wallMax } from "./buildings.js";
import { citySize, cityTerritory } from "./territory.js";
import { visibleTiles } from "./sight.js";
import { repairRounds, fortWall, repairStep, clearWreck, harborShores, harborOwner } from "./structures.js";
import { EQUIPMENT } from "./equipment.js";
import { newUnit, maxHp, HEAL_HOME, HEAL, unitHp, HEAL_CITY, maxMoves } from "./unitstate.js";
import { looseCities } from "./connections.js";
import { bonusResources, withoutBuildClaim, buildResourceProblem, cityResourceBalance } from "./cityresources.js";
import { checkTrades } from "./trade.js";
import { openCalls, relationBetween, diplomacyChoice, revokePassage, setRelation } from "./relations.js";
import { razeDone, improvementOwner } from "./raze.js";
import { moveClaims, settleClaims } from "./claims.js";
import { playerResearch, researchPerRound } from "./research.js";
import { enemyOccupied, cityYields, cityFood, feedCity, maxUnits, buildWaitsForRoom } from "./cities.js";
import { buildGone, withoutShipWork, harborSpot, placeForNewUnit } from "./production.js";
import { growsBorderAt } from "./founding.js";
import { hazardFor, DESERT_DAMAGE } from "./movement.js";

// Avslutar turen: spelarens boningar samlar det deras rutor ger, och nästa spelare får turen
// och full förflyttning. Efter sista spelaren börjar en ny runda.
// Det som händer när en tur börjar (Gustafs beslut 2026-12-04): boningar samlar, byggen och arbetares arbete blir klara
// och forskningen räknas för spelaren som står på tur (p), så att resultaten syns först då och inte direkt när
// föregående spelare avslutar sin tur. Läkning, öknen och de ensidiga diplomativalen hör till turens slut (seat).
export function endTurn(start, seat) {
  checkEnd(start, seat);
  const p = nextInTurn(start, seat), turn = p <= seat ? start.turn + 1 : start.turn;
  const state = checkTrades(start, p);   // handelsvägar som brutits eller kommit i gång igen
  const t = { state, next: { ...state, units: [...state.units], cities: [] }, seat, p, loose: looseCities(state, p).length,
    // i den ordning de står i händelsen; tomma listor tas inte med. stalled: byggen som står still (en ruta till ägaren, ändrar inga regler)
    log: { built: [], improved: [], roads: [], forts: [], starved: [], cancelled: [], stalled: [], razed: [], desert: [] } };
  citiesRound(t);           // p: boningarna samlar, växer eller svälter, och byggen blir klara
  workersRound(t);          // p: arbetarnas arbeten
  razingDone(t);            // p: det enheterna bränner försvinner
  claimsRound(t);           // p: utrustning blir klar, och återkallade anspråk räknar ned
  diplomacyRound(t);        // seat: ensidiga val börjar gälla
  pendingDone(t);           // p: förskansning, nya handelsvägar och sätets flytt
  healRound(t);             // seat: läkning, öknen och havet
  const learned = researchRound(t);   // p: forskningen
  exploreBuilt(t);          // p: det nya byggen ser
  const units = t.next.units.map(u => { if (u.owner !== p) return u; const { riverStep, viaRiver, ...rest } = u; return { ...rest, mp: maxMoves(u) }; });
  return {
    state: { ...t.next, units, currentSeat: p, turn },
    event: { type: "end_turn", seat, payload: { nextSeat: p, turn, ...Object.fromEntries(Object.entries(t.log).filter(([, list]) => list.length)), ...(learned ? { learned } : {}) } },
  };
}
function checkEnd(state, seat) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (state.pendingCapture?.seat === seat) throw new Error("Välj först om du vill ta över eller rasera boningen");
  // allianskallelsen måste besvaras under turen (Gustafs önskemål 2026-12-11)
  if (openCalls(state).some(c => c.to === seat)) throw new Error("Svara först om du hedrar alliansen");
}
// Spelaren som får turen: spelare som är ute (har förlorat alla boningar) hoppas över (Gustafs beslut 2026-12-04)
function nextInTurn(state, seat) {
  let nextSeat = seat;
  do nextSeat = (nextSeat + 1) % state.settings.players; while (state.eliminated?.includes(nextSeat) && nextSeat !== seat);
  return nextSeat;
}

// ---- Boningarna ----
// Boningarna samlar, och byggen som är betalda blir klara (om det finns plats för enheten)
function citiesRound(t) {
  const { state, next, seat, p } = t;
  for (let c of state.cities) {
    // turen efter ett anfall mot muren är slut för ägaren: sedan går den att reparera, om den inte anfalls igen
    if (c.owner === seat && c.wallHit) { const { wallHit, ...rest } = c; c = rest; }
    next.cities.push(c.owner === p ? cityRound(t, c) : c);
  }
}
// c: boningen före; city: som den blir
function cityRound(t, c) {
  const { state, next, p, loose, log } = t;
  const res = bonusResources(state, c, playerTechs(state, p));   // vilt och vete ger mat
  const blocked = enemyOccupied(state, p);   // rutor där en fiende i krig står ger inget (Gustafs önskemål 2026-12-06)
  const y = cityYields(state.map, c, speedFactor(state.settings), res, blocked, loose);
  const { surplus } = cityFood(state.map, c, speedFactor(state.settings), res, blocked, loose, state);
  const fed = feedRound(t, c, surplus);
  // arbetet på muren står still en runda när den har anfallits (även en ny mur som ersätter den)
  const paused = wallWaits(c, c.build);
  let city = { ...c, ...fed, production: round1((c.production ?? 0) + (paused ? 0 : y.production)) };
  if (REPAIRS[c.build] && repairOf(c) !== c.build) city = { ...city, build: null, production: 0 };   // muren är borta eller redan hel
  const gone = buildGone(next, city);   // förutsättningen borta: bygget avbryts
  if (gone) {   // produktionen går förlorad, som när ägaren själv byter eller avbryter
    log.cancelled.push({ cityId: c.id, name: c.name, build: c.build, why: gone, lost: true });
    city = { ...withoutBuildClaim(city), build: null, production: 0 };
  }
  city = withoutShipWork(next, city);
  // ny största storlek som ger en ruta till gränsen
  const peak = Math.max(c.peak ?? citySize(c), citySize(c));
  if (city.size > peak) {
    city.peak = city.size;
    if (growsBorderAt(city.size)) city.expand = (c.expand ?? 0) + 1;
  }
  if (isProject(city.build)) city.production = 0;   // projekt: ingen produktion sparas
  const { lacks, crowded } = buildWaits(t, c, city, paused);
  return buildDone(t, city, { paused, lacks, crowded });
}
// Maten: ger de delar av boningen som ändras (feedCity)
function feedRound({ state, next, log }, c, surplus) {
  // brist på mat när ägarens tur börjar (Gustafs beslut 2026-12-06): en slumpad enhet med boningen som hemboning
  // försvinner (en per tur, så länge bristen består); finns ingen sådan krymper boningen 1 (aldrig under 1). Claudes val:
  // förrådet av mat rörs inte den turen.
  const homed = next.units.filter(u => u.home === c.id && u.owner === c.owner);
  const { shrank, starving, ...fed } = feedCity(c, surplus, state);
  if (shrank) {
    // Gustafs beslut 2026-12-23: har den krympta boningen fler enheter än taket försvinner en slumpad.
    // Ett skepp med last lottas inte (Claudes val: annars blir lasten kvar ute på vattnet)
    const pool = homed.length > maxUnits(fed, state) ? homed.filter(u => !next.units.some(x => x.aboard === u.id)) : [];
    const lost = pool.length ? pool[(((state.turn ?? 0) * 7919 + c.id * 104729 + (state.decoSalt ?? 0)) >>> 0) % pool.length] : null;
    if (lost) next.units = next.units.filter(u => u.id !== lost.id);
    log.starved.push({ cityId: c.id, name: c.name, shrank: true, ...(lost ? { unitType: unitKind(lost, state) } : {}) });
  }
  return { ...fed, starving };
}
// Vad det pågående bygget väntar på: lacks (en resurs) och crowded (plats för enheten). Märker city, och ägaren får en ruta när väntan börjar
function buildWaits({ state, next, p, log }, c, city, paused) {
  // kräver bygget en resurs som inte längre är ledig väntar det (produktionen sparas)
  const lacks = city.build ? buildResourceProblem(city.build, cityResourceBalance({ ...next, cities: state.cities }, withoutBuildClaim(city), playerTechs(state, p))) : null;
  // ägaren får en ruta när bygget börjar vänta på en resurs (en gång, city.lacking) och varje gång arbetet på muren står still
  // efter ett anfall (Gustafs önskemål 2026-12-22)
  if (lacks && !c.lacking) log.stalled.push({ cityId: c.id, name: c.name, build: city.build, resource: buildInfo(city.build).needs });
  else if (!lacks && paused && city.build) log.stalled.push({ cityId: c.id, name: c.name, build: city.build, attacked: true });
  if (lacks) city.lacking = true; else delete city.lacking;
  // full boning – en enhet blir inte klar förrän det finns plats; en ruta till ägaren när väntan börjar
  const crowded = buildWaitsForRoom(next, city);
  if (crowded && !lacks && !c.crowded) log.stalled.push({ cityId: c.id, name: c.name, build: city.build, full: true });
  if (crowded) city.crowded = true; else delete city.crowded;
  return { lacks, crowded };
}
// Bygget blir klart om det är betalt och inget står i vägen. Ger boningen
function buildDone({ state, next, p, log }, city, { paused, lacks, crowded }) {
  const cost = city.build && !isProject(city.build) ? buildCost(city.build, state) : null, paid = cost != null && city.production >= cost && !lacks;
  if (REPAIRS[city.build]) {   // muren lagad: full hälsa igen
    const { repairs } = REPAIRS[city.build];
    if (!paused) city = repairWall(city, state);
    if (!city.build) log.built.push({ cityId: city.id, building: repairs, repaired: true });
  } else if (paused) {   // muren som ersätter den anfallna blir inte klar den här rundan
  } else if (paid && BUILDINGS[city.build]) {   // byggnaden står i boningen
    log.built.push({ cityId: city.id, building: city.build });
    // en mur ersätter den som står (stenmur ↔ pallisad); en nedräkning för den rivna muren försvinner med den
    const old = replacedWall(city, city.build);
    const loss = { ...(city.buildingLoss ?? {}) }; if (old) delete loss[old];
    city = { ...withoutBuildClaim(city), buildings: [...(city.buildings ?? []).filter(b => b !== old), city.build], production: 0, build: null,
      ...(old && city.buildingLoss ? { buildingLoss: loss } : {}) };
    if (WALLS.includes(log.built.at(-1).building)) { const { wallHp: _hp, wallHit: _hit, ...whole } = city; city = whole; }   // en ny mur är hel
  } else if (paid && !crowded) {
    // ett skepp byggs i boningens hamn (Gustafs beslut 2026-12-16); utan hamn (eller med något i vägen) väntar det
    const at = UNIT_TYPES[city.build]?.naval ? harborSpot(next, city) : placeForNewUnit(next, city, city.build);
    if (at) {
      const needs = UNIT_TYPES[city.build].needs;
      next.units.push({ ...newUnit(next.nextId, p, city.build, at.q, at.r), home: city.id,   // hemboning
        ...(needs ? { uses: { city: city.id, resource: needs } } : {}) });
      log.built.push({ cityId: city.id, unitId: next.nextId, type: city.build });
      next.nextId++;
      city = { ...withoutBuildClaim(city), production: 0, build: null };
    }
  }
  return city;
}

// ---- Arbetarna ----
// Arbetare som förädlar eller bygger väg: en runda till; klara rutor blir förädlade (arbetaren
// förbrukas) eller får väg (arbetaren står kvar)
function workersRound(t) {
  const { state, next, seat, p } = t, copy = key => ({ ...(state[key] ?? {}) });
  const on = { improvements: copy("improvements"), improvedFor: copy("improvedFor"), roads: copy("roads"), forts: copy("forts"),   // det som står på rutorna
    bridges: copy("bridges"), harbors: copy("harbors"), wrecks: copy("wrecks"), lanes: copy("lanes") };
  // turen efter ett anfall mot fästningen är slut för ägaren: sedan går den att reparera, om den inte anfalls igen (som muren)
  for (const [i, f] of Object.entries(on.forts)) if (f.hit && f.owner === seat) { const { hit, ...rest } = f; on.forts[i] = rest; }
  next.units = next.units.map(u => {
    if (u.owner !== p || !u.work) return u;
    const { tile } = u.work, hit = on.forts[tile]?.hit;   // hit: anfallen, arbetet står still
    if (u.work.repair) return hit ? { ...u, work: { ...u.work, left: repairRounds(fortWall({ ...next, forts: on.forts }, tile)) } } : repairRound(next, on, u);
    if (hit && u.work.fort) return u;
    const left = u.work.left - 1;
    return left > 0 ? { ...u, work: { ...u.work, left } } : workDone(t, on, u);
  }).filter(Boolean);
  next.improvements = on.improvements;
  next.improvedFor = on.improvedFor;
  next.roads = on.roads;
  if (Object.keys(on.forts).length) next.forts = on.forts;
  if (state.wrecks) next.wrecks = on.wrecks;
  if (Object.keys(on.harbors).length) next.harbors = on.harbors;
  if (Object.keys(on.lanes).length) next.lanes = on.lanes;
  if (Object.keys(on.bridges).length) next.bridges = on.bridges;
}
// Fästningen lagas ett steg; arbetaren står kvar
function repairRound(next, { forts }, u) {
  const { tile } = u.work;
  const wall = forts[tile]?.owner === u.owner ? fortWall({ ...next, forts }, tile) : null, hp = wall ? wallHp(wall) + repairStep(wall) : 0;
  if (wall && hp < wallMax(wall)) {
    forts[tile] = { ...forts[tile], hp };
    return { ...u, work: { ...u.work, left: repairRounds({ ...wall, wallHp: hp }) } };
  }
  if (wall) { const { hp: _hp, ...whole } = forts[tile]; forts[tile] = whole; }
  const { work, ...rest } = u;
  return rest;
}
// Arbetet är klart. Ger arbetaren, eller null när den förbrukas
function workDone({ next, log }, on, u) {
  const { work, ...rest } = u, { tile, city } = work, stone = work.kind === "stone" ? { kind: "stone" } : {};
  if (work.road) {
    on.roads[tile] = 1; log.roads.push(tile);
    if (!work.bridge) return rest;
    // bron håller trät (stenbron stenen); en bro av det andra slaget ersätts (Gustafs beslut 2026-12-18)
    clearWreck(on.wrecks, tile, "bridge");
    on.bridges[tile] = { owner: u.owner, city, ...stone };
    return null;   // Gustafs önskemål 2026-12-13: bron förbrukar arbetaren
  }
  if (work.lane) { on.lanes[tile] = 1; return rest; }   // sjöväg: arbetaren står kvar, som efter en väg
  if (work.harbor) {
    // bryggan läggs mot egen mark; finns flera rutor väljer spelaren (pick)
    const shores = [...harborShores(next, tile, u.owner)];
    clearWreck(on.wrecks, tile, "harbor");
    on.harbors[tile] = { city, ...(shores.length ? { shore: shores[0] } : {}), ...(shores.length > 1 ? { pick: true } : {}) };
    return null;
  }
  if (work.fort) {   // en fästning av det andra slaget där ersätts (Gustafs beslut 2026-12-18)
    clearWreck(on.wrecks, tile, "fort");
    on.forts[tile] = { owner: u.owner, city, ...stone };
    log.forts.push(tile);
    return null;
  }
  on.improvements[tile] = work.resource;
  if (next.pillaged?.[tile]) { const { [tile]: _r, ...others } = next.pillaged; next.pillaged = others; }   // ruinerna försvinner
  if (city != null) on.improvedFor[tile] = city; else delete on.improvedFor[tile];
  log.improved.push({ tile, resource: work.resource, unitId: u.id, ...(city != null ? { city } : {}) });
  return null;
}

// ---- Övriga steg ----
// Figurer som bränner (en hel runda, Gustafs önskemål 2026-12-07): det de bränner försvinner nu, om de inte anfallits
function razingDone(t) {
  const { next, p, log } = t;
  const rz = razeDone(next, p);
  log.razed = rz.razed;
  next.units = rz.units;   // unit.raze tas bort även när det inte fanns något kvar att förstöra
  if (rz.razed.length) {
    Object.assign(next, { improvements: rz.improvements, improvedFor: rz.improvedFor, roads: rz.roads, pillaged: rz.pillaged, wrecks: rz.wrecks });
    if (next.bridges) next.bridges = rz.bridges;
    if (next.forts) next.forts = rz.forts;
    if (next.harbors) next.harbors = rz.harbors;
  }
}
// Utrustning för spelaren som får turen: blir klar, eller räknar ned när resursen saknas
function claimsRound(t) {
  const next = t.next = moveClaims(t.next, t.p);   // anspråken följer med resursen innan nedräkningen
  const settled = settleClaims(next, t.p);   // utrustning, byggnader och fästningar som räknar ned
  next.units = settled.units; next.cities = settled.cities;
  if (Object.keys(settled.forts).length || next.forts) next.forts = settled.forts;
  if (Object.keys(settled.bridges).length || next.bridges) next.bridges = settled.bridges;
  if (next.roads || Object.keys(settled.roads).length) next.roads = settled.roads;
}
// Ensidiga diplomatival (Gustafs beslut 2026-12-14) börjar gälla när den som valde avslutar sin tur,
// om relationen fortfarande är densamma (annars har något annat hänt och valet gäller inte)
function diplomacyRound(t) {
  const { seat } = t;
  let next = t.next;
  if (!next.pendingDiplomacy?.some(d => d.from === seat)) return;
  for (const d of next.pendingDiplomacy.filter(d => d.from === seat && relationBetween(next, d.from, d.to) === d.at)) {
    const choice = diplomacyChoice(d.choice);
    if (choice?.revoke) next = revokePassage(next, d.from, d.to, d.rel);
    else if (d.rel) next = setRelation(next, d.from, d.to, d.rel);
  }
  next.pendingDiplomacy = next.pendingDiplomacy.filter(d => d.from !== seat);
  t.next = next;
}
// Det som tar en tur blir klart när ägarens nästa tur börjar
function pendingDone({ next, p }) {
  // förskansning blir klar när ägarens nästa tur börjar (Gustafs beslut 2026-12-04, tidigare vid turslut)
  next.units = next.units.map(u => (u.owner === p && u.fortify === "pending" ? { ...u, fortify: "done" } : u));
  // nya handelsvägar är i gång när ägarens nästa tur börjat; den turens mat och produktion är redan räknad utan dem
  next.cities = next.cities.map(c => (c.owner === p && c.trades?.some(t => t.pending && !t.cut)
    ? { ...c, trades: c.trades.map(t => (t.cut ? t : (({ pending: _p, ...rest }) => rest)(t))) } : c));
  // sätet flyttar när ägarens nästa tur börjar, som förskansningen (Gustafs beslut 2026-12-06: tar en tur)
  if (next.cities.some(c => c.owner === p && c.capitalPending))
    next.cities = next.cities.map(c => (c.owner !== p ? c : (({ capital, capitalPending, ...rest }) => (c.capitalPending ? { ...rest, capital: true } : rest))(c)));
}
// Läkning: en figur som inte rört sig eller anfallit den här rundan får tillbaka hälsa – HEAL_CITY på en egen
// boning, HEAL_HOME inom en egen boningsgräns, och utanför bara om den är förskansad (HEAL; Gustafs beslut
// 2026-12-05); sedan börjar en ny runda för spelarens figurer
function healRound({ state, next, seat, log: { desert } }) {   // desert: egna enheter som öknen eller havet tog hälsa av, visas i ägarens nästa uppspelning
  // Gustafs beslut 2026-12-18: vänligt sinnades och allierades gränser räknas som den egna
  const healsAt = owner => owner === seat || ["friendly", "allied"].includes(relationBetween(state, seat, owner));
  const home = new Set(state.cities.filter(c => healsAt(c.owner)).flatMap(c => cityTerritory(state.map, c)));
  // Gustafs beslut 2026-12-19: ingen läkning alls inom en fientlig gräns
  const hostile = new Set(state.cities
    .filter(c => c.owner !== seat && ["hostile", "war"].includes(relationBetween(state, seat, c.owner))).flatMap(c => cityTerritory(state.map, c)));
  const grid = gridOf(state.map);
  const cityTiles = new Set(state.cities.filter(c => c.owner === seat).map(c => grid.index(c.q, c.r)));
  next.units = next.units.map(u => {
    if (u.owner !== seat) return u;
    const { acted, ...rest } = u;
    const max = maxHp(u), tile = grid.index(u.q, u.r);
    if (!cityTiles.has(tile) && hazardFor(state, u, tile)) {
      const change = (!acted && u.fortify && home.has(tile) ? HEAL_HOME + HEAL : 0) - DESERT_DAMAGE;   // annars läker ingen där
      const hp = Math.min(max, unitHp(u) + change);
      if (change < 0) desert.push({ id: u.id, type: u.type, ...kindMark(u, state), at: [u.q, u.r], hp, max, ...(UNIT_TYPES[u.type]?.naval ? { sea: true, ...(hp <= 0 ? { cargo: state.units.filter(x => x.aboard === u.id).map(x => unitKind(x, state)) } : {}) } : {}) });
      return { ...rest, hp };
    }
    if (acted || max == null || unitHp(u) >= max) return rest;
    if (u.aboard != null) return rest;   // ombord: ingen läkning
    const i = grid.index(u.q, u.r);
    if (!UNIT_TYPES[u.type]?.naval && isSea(state.map.terrain[i])) return rest;   // i kanot eller eka: ingen läkning
    // Gustafs önskemål 2026-12-13: förskansning ger +1 utöver platsens läkning även på boningen och inom gränsen
    const extra = u.fortify && (cityTiles.has(i) || home.has(i)) ? HEAL : 0;
    // ett skepp i en egen hamn läker som en landenhet på en egen boning
    const inHarbor = UNIT_TYPES[u.type]?.naval && harborOwner(state, i) === seat;
    const heal = (cityTiles.has(i) || inHarbor ? HEAL_CITY : home.has(i) ? HEAL_HOME : u.fortify && !hostile.has(i) ? HEAL : 0) + extra;
    return { ...rest, hp: Math.min(max, unitHp(u) + heal) };
  });
  if (desert.some(x => x.hp <= 0)) next.units = next.units.filter(u => !desert.some(x => (x.id === u.id || x.id === u.aboard) && x.hp <= 0));   // lasten går under med skeppet
}
// Forskning: boningarnas storlek ger poäng; när de räcker får spelaren teknologin. Ger teknologin som blev klar, eller null
function researchRound({ state, next, p, loose }) {
  const research = Array.from({ length: state.settings.players }, (_, s) => playerResearch(state, s));
  const techs = Array.from({ length: state.settings.players }, (_, s) => playerTechs(state, s));
  let mine = { ...research[p], points: round1(research[p].points + researchPerRound(state.cities, p, speedFactor(state.settings), loose)) };
  let learned = null;
  if (mine.tech && TECHS[mine.tech] && TECHS[mine.tech].available !== false && mine.points >= techCost(mine.tech)
    && !techs[p].includes(mine.tech)) {
    learned = mine.tech;
    techs[p] = [...techs[p], mine.tech];
    dropGone(next, p, learned);
    mine = { ...mine, tech: null, points: 0 };   // inget överskott
  }
  research[p] = mine;
  next.research = research;
  next.techs = techs;
  return learned;
}
// Det som försvinner med teknologin learned
function dropGone(next, p, learned) {
  // en resurs som försvinner med teknologin (flinta med Bronssmide): utrustningen av den försvinner från spelarens
  // enheter, färdig eller på väg (Gustafs beslut 2026-12-15)
  const goneRes = Object.keys(RESOURCES).filter(r => RESOURCES[r].hiddenBy === learned);
  const goneGear = Object.keys(EQUIPMENT).filter(g => goneRes.includes(EQUIPMENT[g].resource));
  // och spelarens förädlingar av resursen (flintgruvorna) tas bort (Gustafs önskemål 2026-12-15)
  const goneTiles = Object.keys(next.improvements ?? {}).filter(i => goneRes.includes(next.improvements[i]) && improvementOwner(next, Number(i)) === p);
  if (goneTiles.length) {
    const improvements = { ...next.improvements }, improvedFor = { ...(next.improvedFor ?? {}) };
    for (const i of goneTiles) { delete improvements[i]; delete improvedFor[i]; }
    next.improvements = improvements; next.improvedFor = improvedFor;
  }
  if (goneGear.length) next.units = next.units.map(u => {
    if (u.owner !== p || !goneGear.some(g => u.gear?.[g])) return u;
    const gear = Object.fromEntries(Object.entries(u.gear).filter(([g]) => !goneGear.includes(g)));
    const { gear: _g, ...rest } = u;
    return Object.keys(gear).length ? { ...rest, gear } : rest;
  });
}
// Det nya byggen ser utforskas
function exploreBuilt({ state, next, p, log }) {
  if (!log.built.length) return;
  const explored = new Set(state.explored[p]);
  for (const i of visibleTiles(next, p)) explored.add(i);
  next.explored = state.explored.map((e, s) => (s === p ? [...explored].sort((a, b) => a - b) : e));
}
