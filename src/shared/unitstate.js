// Enhetens tillstånd: hälsa, förflyttning kvar, förskansning, vila och att stå över.
import { gridOf } from "./grid.js";
import { isSea } from "./terrain.js";
import { fights, UNIT_TYPES, START_GUARD } from "./units.js";
import { theUnitCap } from "./unitnames.js";
import { roadsOf } from "./structures.js";
import { gearBonus } from "./equipment.js";

// Upplösa en egen enhet (Gustafs önskemål 2026-12-06): den försvinner. Utrustning och arbete försvinner med den, och
// resurser den höll blir lediga.
export function disbandUnit(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (state.units.some(u => u.aboard === unitId)) throw new Error("Galären bär en enhet: låt den gå i land först");
  return { state: { ...state, units: state.units.filter(u => u.id !== unitId) }, event: { type: "disband", seat, payload: { unitId, type: unit.type, at: [unit.q, unit.r] } } };
}

// ---- Förskansning (Gustafs beslut) ----
// En figur som kan strida kan förskansa sig. Det tar figurens tur (förflyttningen går åt) och blir
// klart när ägaren avslutar turen; då får figuren en sköld som alla ser och +FORTIFY_BONUS (25 %)
// i styrka när den försvarar sig (läggs till terrängens försvarsbonus). Förskansningen bryts när
// figuren rör sig eller anfaller. unit.fortify: "pending" (börjat) eller "done" (förskansad).
// Andra spelare ser bara färdig förskansning (fortified i vyn).
export const FORTIFY_BONUS = 0.25;
// Arbetare, bosättare och sjöenheter vilar i stället (Gustafs önskemål 2026-12-23): samma sak (unit.fortify), men utan
// försvarsbonus och sköld. Ingen ny regelversion: det är bara ett nytt val.
export const onlyRests = u => !fights(u) || !!UNIT_TYPES[u.type]?.naval;
export const isResting = u => onlyRests(u) && (u.fortify === "done" || u.fortified === true);
export const isFortified = u => !onlyRests(u) && (u.fortify === "done" || u.fortified === true);
// En arbetare som börjar arbeta vilar inte längre
export const awake = ({ fortify, ...rest }) => rest;

// Varför figuren inte kan förskansa sig (eller vila), eller null om det går
// world (spelet eller vyn): med extrasteget längs flod eller väg kvar går det också att förskansa sig (canAct)
export function fortifyProblem(unit, world = null) {
  const rest = onlyRests(unit);
  // inte landenheter på vattnet (kanot, eka eller ombord på galären; Gustafs beslut 2026-12-17, ingen ny regelversion:
  // det stoppar bara nya förskansningar)
  if (!UNIT_TYPES[unit.type]?.naval && world?.map && isSea(world.map.terrain[gridOf(world.map).index(unit.q, unit.r)])) return `Landenheter till havs kan inte ${rest ? "vila" : "förskansa sig"}`;
  if (unit.work) return `${theUnitCap(unit, world)} arbetar`;
  if (unit.fortify === "done") return `${theUnitCap(unit, world)} ${rest ? "vilar redan" : "är redan förskansad"}`;
  if (unit.fortify === "pending") return `${theUnitCap(unit, world)} ${rest ? "vilar redan" : "förskansar sig redan"}`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  return null;
}

// Om förskansningen blir klar direkt: figuren står på en av ägarens boningar. world: spelet eller vyn.
export const fortifiesAtOnce = (world, unit) => (world.cities ?? []).some(c => c.owner === unit.owner && c.q === unit.q && c.r === unit.r);

// Figuren börjar förskansa sig (och har sedan gått klart den här rundan); på en egen boning är den förskansad direkt
export function startFortify(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = fortifyProblem(unit, state);
  if (problem) throw new Error(problem);
  const fortify = fortifiesAtOnce(state, unit) ? "done" : "pending";
  const units = state.units.map(u => (u.id === unitId ? { ...u, mp: 0, riverStep: true, fortify } : u));
  return { state: { ...state, units }, event: { type: "fortify", seat, payload: { unitId } } };
}

// Kan enheten fortfarande göra något den här turen: poäng kvar, eller extrasteget längs flod eller väg oanvänt där den står
// (på en flodruta, eller på väg/boning med väg/boning intill). Allt som kräver förflyttning kvar (anlägga boning, förädla,
// bygga, förskansa, förstöra, utrusta, stå över) går då också (Gustafs önskemål 2026-12-15, sett i GPA9). Anfall kräver poäng.
export function canAct(world, unit) {
  return movesLeft(unit) > 0 || (!unit.riverStep && unit.viaRiver !== false && onRoute(world, unit));
}
// Rörelsepoängen som inforutan visar (Gustafs önskemål 2026-12-23): { left, max }. Kan extrasteget användas där enheten
// står (vid en flod eller väg) är left en mer, max är alltid enhetens egna poäng: 3 / 2 för en bosättare på en flod.
export function moveStatus(world, unit) {
  const extra = !UNIT_TYPES[unit.type]?.naval && onRoute(world, unit) ? 1 : 0;
  return { left: movesLeft(unit) + (extra && !unit.riverStep && unit.viaRiver !== false ? 1 : 0), max: maxMoves(unit) };
}
// Står enheten där extrasteget finns: på en flodruta, eller på väg/boning med väg/boning intill
function onRoute(world, unit) {
  if (!world?.map) return false;
  const grid = gridOf(world.map), i = grid.index(unit.q, unit.r);
  if (world.map.rivers?.[i]?.length) return true;
  const roads = roadsOf(world), roadLike = j => !!roads[j] || (world.cities ?? []).some(c => grid.index(c.q, c.r) === j);
  return roadLike(i) && grid.neighbors(i).some(({ j }) => j !== undefined && roadLike(j));
}

// Upptagen (Gustafs önskemål 2026-12-12): arbetar, förskansar sig eller är förskansad, förstör något eller utrustas –
// då finns inget "Stå över"
export const unitBusy = u => !!(u.work || u.fortify || u.raze || Object.values(u.gear ?? {}).some(g => g && g.ready === false));
// Stå över (Gustafs önskemål 2026-12-12): enheten gör inget mer den här turen; alla förflyttningspoäng går åt.
// Den räknas inte som att den har agerat (läker som om den stått still). Inte för en upptagen enhet (unitBusy).
export function skipUnit(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!canAct(state, unit)) throw new Error("Enheten har inga förflyttningspoäng kvar");
  if (unitBusy(unit)) throw new Error("Enheten är redan upptagen");
  const units = state.units.map(u => (u.id === unitId ? { ...u, mp: 0, riverStep: true } : u));
  return { state: { ...state, units }, event: { type: "skip", seat, payload: { unitId } } };
}
// Figurens hemboning: unit.home, och för en startkrigare utan hemboning spelarens första boning
// (den får hemboningen när boningen anläggs; det här gäller spel som startade före det)
export function unitHomeCity(world, unit) {
  const own = (world.cities ?? []).filter(c => c.owner === unit.owner);
  if (unit.home != null) return own.find(c => c.id === unit.home) ?? null;
  return unit.type === START_GUARD ? own.reduce((a, c) => (!a || c.id < a.id ? c : a), null) : null;
}

export const maxMoves = u => (UNIT_TYPES[u.type]?.moves ?? 1) + gearBonus(u, "moves");
// Hälsa: högsta hälsan, typens (null för civila), och enhetens nuvarande (full om den saknas)
export const maxHp = u => UNIT_TYPES[u.type]?.maxHp ?? null;
export const unitHp = u => (maxHp(u) == null ? null : Math.min(u.hp ?? maxHp(u), maxHp(u)));
// Läkning per runda för en figur som inte rört sig eller anfallit (Gustafs beslut)
// Gustafs önskemål 2026-12-10: +2 på en egen boning, +1 inom egen gräns, +1 utanför men bara förskansad
export const HEAL = 1, HEAL_HOME = 1, HEAL_CITY = 2;
// En ny enhet av en typ, med full förflyttning och hälsa
export const newUnit = (id, owner, type, q, r) => {
  const hp = UNIT_TYPES[type].maxHp;
  return { id, owner, type, q, r, mp: UNIT_TYPES[type].moves, ...(hp ? { hp } : {}) };
};
export const movesLeft = u => (u.mp ?? maxMoves(u));
