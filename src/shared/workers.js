// Arbetarens arbeten: utvinna, bygga vägar, broar, fästningar och hamnar, reparera, och att överlåta en enhet.
import { gridOf } from "./grid.js";
import { playerTechs, TECHS } from "./techs.js";
import { isWorker, isSettler } from "./units.js";
import { wallHp, wallMax } from "./buildings.js";
import { hasRiver, tileMoveCost } from "./tiles.js";
import { cityTerritory } from "./territory.js";
import { BRIDGE_KINDS, bridgesOf, hasRoad, lanesOf, bridgeKind, fortWall, fortsOf, repairRounds, FORT_KINDS, fortKind, FORT_ROUNDS, harborsOf, cityHarbor } from "./structures.js";
import { canAct, awake, unitHomeCity } from "./unitstate.js";
import { resourcesOnTile } from "./cityresources.js";
import { resourceSource, lacksResource } from "./claims.js";
import { unitRoomProblem } from "./cities.js";

// ---- Arbetare ----
const onlyWorker = what => `Bara en arbetare kan ${what}`;
// En arbetare förädlar en ruta (inom eller utanför gränserna, inte inom någon annans) för en resurs på rutan. Arbetet tar
// IMPROVE_ROUNDS rundor (räknas när ägaren avslutar turen); när rutan är förädlad är arbetaren
// förbrukad och försvinner (Gustafs beslut 2026-12-03; vägar och broar förbrukar den inte). Går
// den därifrån avbryts arbetet. unit.work = { tile, resource, left }.
export const IMPROVE_ROUNDS = 3;

// Varför arbetaren inte kan förädla sin ruta för resursen, eller null om det går.
// world = tillståndet (improvements) eller spelarens vy (map.improvements); techs = ägarens teknologier.
export function improveProblem(world, unit, resource, techs = []) {
  if (!isWorker(unit)) return onlyWorker("utvinna resurser");
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  const i = gridOf(world.map).index(unit.q, unit.r);
  const improvements = world.improvements ?? world.map.improvements ?? {};
  // rutor utanför gränserna går också (Gustafs beslut 2026-12-03), men inte inom en annan spelares
  // gräns (Claudes förslag); resursen går till arbetarens hemboning
  const cityOf = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(i));
  if (cityOf && cityOf.owner !== unit.owner) return "Rutan ligger inom en annan spelares gräns";
  if (!cityOf && !(world.cities ?? []).some(c => c.owner === unit.owner && c.id === unit.home)) return "Arbetaren hör inte till någon boning";
  if (!resourcesOnTile(world, i, techs).includes(resource)) return "Rutan har inte den resursen";
  if (improvements[i] === resource) return "Resursen utvinns redan på rutan";
  if (unit.work?.tile === i && unit.work.resource === resource) return "Arbetaren utvinner redan resursen";
  return null;
}

// Rutorna inom ett visst avstånd där arbetaren kan utvinna något (Gustafs önskemål 2026-12-23, efter spelares synpunkter): ruta -> resurserna.
// Samma regler som improveProblem, som om arbetaren stod där med poäng kvar. Inte rutan den står på (där finns knapparna), och inte rutor
// som redan utvinns eller där en annan egen arbetare håller på. world som i improveProblem, även spelarens vy.
export const EXTRACT_RANGE = 3;
export function extractableTiles(world, unit, techs = [], range = EXTRACT_RANGE) {
  const out = new Map();
  if (!isWorker(unit)) return out;
  const grid = gridOf(world.map), improvements = world.improvements ?? world.map.improvements ?? {};
  const foreign = new Set((world.foreignBorders ?? []).filter(b => b.owner !== unit.owner).flatMap(b => b.tiles));
  const busy = new Set((world.units ?? []).filter(u => u.id !== unit.id && u.work?.resource).map(u => u.work.tile));
  for (let i = 0; i < grid.count; i++) {
    const t = world.map.terrain[i], { q, r } = grid.coord(i);
    if (t == null || improvements[i] || foreign.has(i) || busy.has(i)) continue;
    const d = grid.dist(unit, { q, r });
    if (d === 0 || d > range) continue;
    const there = { ...unit, q, r, mp: 1, work: undefined };
    const res = resourcesOnTile(world, i, techs).filter(x => !improveProblem(world, there, x, techs));
    if (res.length) out.set(i, res);
  }
  return out;
}

// Arbetaren börjar förädla sin ruta (och har sedan gått klart den här rundan)
export function startImprove(state, seat, unitId, resource) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = improveProblem(state, unit, resource, playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r);
  // resursen går till arbetarens hemboning (äldre arbetare utan hemboning: boningen vars gräns rutan ligger inom)
  const city = unit.home ?? state.cities.find(c => c.owner === seat && cityTerritory(state.map, c).includes(tile))?.id ?? null;
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, resource, left: IMPROVE_ROUNDS, city } } : u));
  return { state: { ...state, units }, event: { type: "improve_start", seat, payload: { unitId, tile, resource } } };
}

// ---- Överlåta en enhet (Gustafs beslut 2026-12-04, alla enheter från 2026-12-05) ----
// En enhet som står inom en annan egen boningsgräns kan överlåtas till den boningen: den blir
// enhetens hemboning, och för en arbetare går resursen från rutor den förädlar dit (även ett påbörjat
// arbete). Utrustning som redan tagit en resurs behåller den från sin boning (gear.city). Överlåtelsen tar enhetens drag.
export function transferProblem(world, unit, cityId) {
  const city = (world.cities ?? []).find(c => c.id === cityId);
  if (!city || city.owner !== unit.owner) return "Det är inte din boning";
  if (unitHomeCity(world, unit)?.id === cityId) return `Enheten hör redan till ${city.name}`;
  // Gustafs beslut 2026-12-15: bosättaren hör till boningen som byggde den
  if (isSettler(unit)) return "En bosättare kan inte överlåtas";
  if (!cityTerritory(world.map, city).includes(gridOf(world.map).index(unit.q, unit.r))) return `Enheten måste stå inom ${city.name}s gräns`;
  return unitRoomProblem(world, city);
}
// De egna boningar enheten kan överlåtas till där den står
export const transferTargets = (world, unit) => (world.cities ?? []).filter(c => !transferProblem(world, unit, c.id));
export function transferUnit(state, seat, unitId, cityId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = transferProblem(state, unit, cityId);
  if (problem) throw new Error(problem);
  // överlåtelsen tar enhetens drag (Gustafs beslut 2026-12-05): inga poäng kvar och inget extrasteg längs flod/väg
  const units = state.units.map(u => (u.id !== unitId ? u
    : { ...u, home: cityId, mp: 0, riverStep: true, ...(u.work?.resource ? { work: { ...u.work, city: cityId } } : {}) }));
  return { state: { ...state, units }, event: { type: "transfer", seat, payload: { unitId, cityId } } };
}

// ---- Vägar (Gustafs beslut) ----
// En arbetare bygger en väg på sin ruta när spelaren har Vägbygge: på all land man kan gå på
// (inte berg och is), även utanför egna gränser. På en ruta med flod tar vägen stopp: där behövs en
// bro, som kräver Brobygge (Gustafs beslut). Bron räknas som väg, så vägen kan fortsätta på andra
// sidan och man korsar floden utan att stanna (bron sparas som en väg på flodrutan). Bygget tar
// ROAD_ROUNDS rundor (räknas när ägaren avslutar turen,
// som förädling); går arbetaren iväg avbryts den. Vägar syns för alla på utforskade rutor och alla
// får gå på dem. Att gå från väg till väg kostar ROAD_MOVE, som ett vanligt fält precis som längs floden (Gustafs beslut
// 2026-12-05, tidigare en tredjedel), oavsett
// terräng; en boning räknas som väg (Claudes förslag, som i Civ). Längs floden (steget följer
// flodens egen sträckning, map.rivers) kostar det som ett vanligt fält (RIVER_MOVE); mellan två
// flodrutor som inte hänger ihop kostar det som vanligt (Gustafs beslut 2026-12-03). state.roads: { rutindex: 1 } (map.roads i spelarens vy).
export const ROAD_TECH = "roadbuilding", BRIDGE_TECH = "bridgebuilding";
export const ROAD_ROUNDS = 2;      // Claudes förslag
export const BRIDGE_NEEDED = "Över floden behövs en bro, som kräver Brobygge";

// Varför arbetaren inte kan bygga väg på sin ruta, eller null om det går.
// world = tillståndet eller spelarens vy; techs = ägarens teknologier.
// kind: "wood" (väg, eller träbro på en flodruta) eller "stone" (stenbro, bara på en flodruta)
export function roadProblem(world, unit, techs = [], kind = "wood") {
  if (!isWorker(unit)) return onlyWorker("bygga vägar");
  if (!techs.includes(ROAD_TECH)) return `Kräver ${TECHS[ROAD_TECH].name}`;
  const i = gridOf(world.map).index(unit.q, unit.r);
  const info = BRIDGE_KINDS[kind];
  if (kind === "stone") {
    if (!hasRiver(world.map, i)) return "En stenbro byggs över en flod";
    if (!techs.includes(info.requires)) return `Kräver ${TECHS[info.requires]?.name ?? info.requires}`;
  }
  if (tileMoveCost(world.map, i) == null) return "Det går inte att bygga väg här";
  // en bro av det andra slaget ersätts (Gustafs beslut 2026-12-18); en väg utan bro på flodrutan (från före resurserna) räknas som trä
  const here = bridgesOf(world)[i];
  if (hasRoad(world, i)) {
    if (!hasRiver(world.map, i)) return "Rutan har redan en väg";
    if (bridgeKind(here) === kind) return `Rutan har redan en ${info.name.toLowerCase()}`;
    if (here?.owner != null && here.owner !== unit.owner) return "Bron är någon annans";
  }
  if ((world.cities ?? []).some(c => gridOf(world.map).index(c.q, c.r) === i)) return "Boningen räknas redan som väg";
  if (hasRiver(world.map, i) && !techs.includes(BRIDGE_TECH)) return BRIDGE_NEEDED;
  if (unit.work?.road && unit.work.tile === i) return "Arbetaren bygger redan här";
  if (hasRiver(world.map, i)) {
    const { site, city } = resourceSource(world, unit, info.resource, techs);
    if (!site) return "Arbetaren hör inte till någon boning";
    if (!city) return lacksResource(world, info.resource, site);
  }
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}

// Arbetaren börjar bygga väg på sin ruta (och har sedan gått klart den här rundan)
export function startRoad(state, seat, unitId, kind = "wood") {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!BRIDGE_KINDS[kind]) throw new Error("Okänd bro");
  const problem = roadProblem(state, unit, playerTechs(state, seat), kind);
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r);
  // bro: trät (stenen) tas i anspråk redan nu
  const bridge = hasRiver(state.map, tile) ? { bridge: true, city: resourceSource(state, unit, BRIDGE_KINDS[kind].resource, playerTechs(state, seat)).city.id, ...(kind === "stone" ? { kind } : {}) } : {};
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, road: true, left: ROAD_ROUNDS, ...bridge } } : u));
  return { state: { ...state, units }, event: { type: "road_start", seat, payload: { unitId, tile } } };
}

// Avbryta en arbetares pågående arbete (Gustafs önskemål 2026-12-06): arbetet går förlorat, och trä som en bro eller
// träfästning under bygge höll blir ledigt. Claudes val: kostar ingen förflyttning.
export function cancelWork(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!unit.work) throw new Error("Arbetaren arbetar inte");
  const units = state.units.map(u => (u.id === unitId ? (({ work, ...rest }) => rest)(u) : u));
  return { state: { ...state, units }, event: { type: "cancel_work", seat, payload: { unitId, tile: unit.work.tile } } };
}
export const FORT_WAIT = "Fästningen har nyss anfallits: den kan repareras eller ersättas tidigast nästa tur, om den inte anfalls igen";
export function repairProblem(world, unit) {
  if (!isWorker(unit)) return onlyWorker("reparera en fästning");
  const i = gridOf(world.map).index(unit.q, unit.r), wall = fortWall(world, i);
  if (!wall || wall.owner !== unit.owner) return "Här finns ingen egen fästning";
  if (unit.work?.repair && unit.work.tile === i) return "Arbetaren reparerar redan";
  if (wallHp(wall) >= wallMax(wall)) return "Fästningen är hel";
  if (fortsOf(world)[i].hit) return FORT_WAIT;
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}
export function startRepair(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = repairProblem(state, unit);
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r), left = repairRounds(fortWall(state, tile));
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, repair: true, left } } : u));
  return { state: { ...state, units }, event: { type: "repair_start", seat, payload: { unitId, tile } } };
}
export function fortProblem(world, unit, techs = [], kind = "wood") {
  const info = FORT_KINDS[kind], name = info.name.toLowerCase();
  if (!isWorker(unit)) return onlyWorker(`bygga en ${name}`);
  if (info.requires && !techs.includes(info.requires)) return `Kräver ${TECHS[info.requires]?.name ?? info.requires}`;
  const grid = gridOf(world.map), i = grid.index(unit.q, unit.r);
  if (unit.work?.fort && unit.work.tile === i) return "Arbetaren bygger redan här";
  if (fortsOf(world)[i] && fortKind(fortsOf(world)[i]) === kind) return `Rutan har redan en ${name}`;
  if (tileMoveCost(world.map, i) == null) return `Det går inte att bygga en ${name} här`;
  if (fortsOf(world)[i]?.hit) return FORT_WAIT;   // som när en mur ska ersättas
  if ((world.cities ?? []).some(c => grid.index(c.q, c.r) === i)) return "Inte på en boning";
  const cityOf = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(i));
  if (cityOf && cityOf.owner !== unit.owner) return "Rutan ligger inom en annan spelares gräns";
  const { site, city } = resourceSource(world, unit, info.resource, techs);
  if (!site) return "Arbetaren hör inte till någon boning";
  if (!city) return lacksResource(world, info.resource, site);
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}
export function startFort(state, seat, unitId, kind = "wood") {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!FORT_KINDS[kind]) throw new Error("Okänd fästning");
  const problem = fortProblem(state, unit, playerTechs(state, seat), kind);
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r), city = resourceSource(state, unit, FORT_KINDS[kind].resource, playerTechs(state, seat)).city.id;
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, fort: true, left: FORT_ROUNDS, city, ...(kind === "stone" ? { kind } : {}) } } : u));
  return { state: { ...state, units }, event: { type: "fort_start", seat, payload: { unitId, tile } } };
}

// ---- Hamn (Gustafs beslut 2026-12-16) ----
// En arbetare som står på en kustvattenruta inom en egen boningsgräns kan bygga en hamn där, när ägaren har Segling. Tar
// HARBOR_ROUNDS rundor (som en förädling) och arbetaren förbrukas. Ägarens enheter går ut på vattnet och i land via hamnen
// utan straff (all förflyttning förbrukad / i land bara med alla poäng). Hamnen hör till boningen vars
// gräns den ligger inom; ägaren är den boningens ägare. state.harbors: { rutindex: { city } } (map.harbors i vyn, med owner).
export const HARBOR_ROUNDS = IMPROVE_ROUNDS, HARBOR_TECH = "sailing";
export function harborProblem(world, unit, techs = []) {
  if (!isWorker(unit)) return onlyWorker("bygga en hamn");
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (world.map.terrain[i] !== "coast") return "En hamn byggs på kustvatten";
  if (unit.work?.harbor && unit.work.tile === i) return "Arbetaren bygger redan här";
  if (harborsOf(world)[i]) return "Rutan har redan en hamn";
  if (!techs.includes(HARBOR_TECH)) return "Kräver Segling";
  const cityOf = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(i));
  if (!cityOf || cityOf.owner !== unit.owner) return "Hamnen måste ligga inom en egen bonings gräns";
  // en boning har bara en hamn (Gustafs beslut 2026-12-16), även en som byggs
  if (cityHarbor(world, cityOf.id) != null || (world.units ?? []).some(u => u.id !== unit.id && u.work?.harbor && u.work.city === cityOf.id))
    return `${cityOf.name} har redan en hamn`;
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}
export function startHarbor(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = harborProblem(state, unit, playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r);
  const city = state.cities.find(c => cityTerritory(state.map, c).includes(tile)).id;
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, harbor: true, left: HARBOR_ROUNDS, city } } : u));
  return { state: { ...state, units }, event: { type: "harbor_start", seat, payload: { unitId, tile } } };
}

// ---- Sjöväg (Gustafs beslut 2026-12-26) ----
// Som en väg fast på vattnet: en arbetare i båt på sjö eller kustvatten anlägger den på sin ruta med Vägbygge, på ROAD_ROUNDS rundor, och står
// kvar. Får ligga var som helst, även utanför egna gränser. state.lanes: { rutindex: 1 }. Vad som hänger ihop: connections.js.
export function laneProblem(world, unit, techs = []) {
  if (!isWorker(unit)) return onlyWorker("anlägga sjövägar");
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (!["lake", "coast"].includes(world.map.terrain[i])) return "En sjöväg anläggs på sjö eller kustvatten";
  if (!techs.includes(ROAD_TECH)) return `Kräver ${TECHS[ROAD_TECH].name}`;
  if (unit.aboard != null) return "Arbetaren är ombord på ett skepp";
  if (lanesOf(world)[i]) return "Rutan har redan en sjöväg";
  if (unit.work?.lane && unit.work.tile === i) return "Arbetaren bygger redan här";
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}
export function startLane(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = laneProblem(state, unit, playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r);
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, lane: true, left: ROAD_ROUNDS } } : u));
  return { state: { ...state, units }, event: { type: "lane_start", seat, payload: { unitId, tile } } };
}
