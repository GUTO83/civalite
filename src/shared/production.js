// Boningens bygge: att välja, hur länge det är kvar och var en ny enhet ställs.
import { gridOf } from "./grid.js";
import { playerTechs } from "./techs.js";
import { isPassable } from "./terrain.js";
import { UNIT_TYPES, BUILDABLE } from "./units.js";
import { BUILDINGS, BUILDING_LIST, PROJECT_LIST, REPAIRS, buildExists, repairOf, wallWaits, WALL_WAIT, buildProblem, buildInfo, isProject,
  repairLeft, buildCost } from "./buildings.js";
import { cityTerritory } from "./territory.js";
import { cityHarbor } from "./structures.js";
import { buildResourceProblem, cityResourceBalance, withoutBuildClaim } from "./cityresources.js";
import { withSaved, cityAfterSwitch } from "./research.js";
import { unitRoomProblem, cityYields } from "./cities.js";

// Har ett pågående bygge förlorat sin förutsättning? Ger skälet, eller null. Saknad resurs räknas inte: då väntar
// bygget som förut, eftersom resursen kan bli ledig igen.
export function buildGone(world, city) {
  if (!city.build) return null;
  if (UNIT_TYPES[city.build]?.naval && cityHarbor(world, city.id) == null) return "hamnen finns inte längre";
  if (BUILDINGS[city.build] && (city.buildings ?? []).includes(city.build)) return "boningen har den redan";
  return null;
}
// utan hamn finns inget sparat arbete på skepp kvar i boningen
export function withoutShipWork(world, city) {
  if (!city.saved || cityHarbor(world, city.id) != null) return city;
  return withSaved(city, Object.fromEntries(Object.entries(city.saved).filter(([build]) => !UNIT_TYPES[build]?.naval)));
}

// ---- Produktion ----
// En boning bygger en sak i taget (city.build: enhetstyp, byggnad eller null). Produktionen i förrådet
// går till bygget; när förrådet räcker till kostnaden blir enheten klar när ägaren avslutar
// turen, och det som blir över sparas till nästa bygge. Sedan väljer spelaren något nytt.
// Spelaren väljer vad en egen boning ska bygga (på sin tur). null = bygg inget.
export function setCityBuild(state, seat, cityId, build) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  if (build != null && !BUILDABLE.includes(build) && !BUILDING_LIST.includes(build) && !PROJECT_LIST.includes(build) && !REPAIRS[build]) throw new Error("Det går inte att bygga");
  if (build != null && (city.buildings ?? []).includes(build)) throw new Error(`Boningen har redan ${BUILDINGS[build].name.toLowerCase()}`);
  if (build != null && !buildExists(build, state)) throw new Error("Finns inte i det här spelet");
  if (REPAIRS[build]) {
    if (repairOf(city) !== build) throw new Error("Det finns ingen skadad mur att reparera");
  }
  if (wallWaits(city, build) && city.build !== build) throw new Error(WALL_WAIT);
  if (build != null && buildProblem(build, playerTechs(state, seat), state)) throw new Error(buildProblem(build, playerTechs(state, seat), state));
  if (build != null && UNIT_TYPES[build]?.naval && cityHarbor(state, cityId) == null) throw new Error("Boningen har ingen hamn");
  // det egna pågående byggets anspråk släpps när man byter, så det räknas som ledigt här
  const lack = build != null ? buildResourceProblem(build, cityResourceBalance(state, withoutBuildClaim(city), playerTechs(state, seat))) : null;
  if (lack) throw new Error(lack);
  const full = UNIT_TYPES[build] && city.build !== build ? unitRoomProblem(state, city) : null;
  if (full) throw new Error(full);
  // byter man eller avbryter ett pågående bygge försvinner hälften av produktionen, och resten ligger kvar på det man lämnade
  // (cityAfterSwitch); väljer man något när boningen inte bygger något finns produktionen kvar
  const reset = city.build != null && city.build !== (build ?? null);
  // Gustafs önskemål 2026-12-12: resursen bygget kräver tas i anspråk direkt (city.buildClaim) och blir
  // ledig igen om bygget byts eller avbryts; när bygget är klart tar enheten eller byggnaden över anspråket
  const claim = build != null ? buildInfo(build)?.needs ?? null : null;
  const cities = state.cities.map(c => (c.id === cityId ? { ...cityAfterSwitch(withoutBuildClaim(c), build),
    ...(claim ? { buildClaim: claim } : {}) } : c));
  return { state: { ...state, cities }, event: { type: "set_build", seat, payload: { cityId, build: build ?? null, ...(reset ? { reset: true } : {}) } } };
}

// Hur många gånger ägaren ska avsluta sin tur innan bygget är klart (1 = när turen avslutas
// nu), eller null om boningen inte bygger något eller aldrig blir klar (ingen produktion).
export function buildTurnsLeft(map, city, speed = 1, blocked = null, resources = null, loose = 0, world = null) {   // world: för kostnaden i spelets regelversion
  if (!city.build || isProject(city.build)) return null;   // ett projekt blir aldrig klart
  const missing = REPAIRS[city.build] ? repairLeft(city, world) : buildCost(city.build, world) - (city.production ?? 0);
  const per = cityYields(map, city, speed, resources, blocked, loose).production;
  const wait = wallWaits(city, city.build) ? 1 : 0;   // reparationen står still en runda efter ett anfall
  if (missing <= per) return 1 + wait;
  return per > 0 ? Math.ceil(missing / per) + wait : null;
}

// Var en ny enhet ställs: på boningens ruta om det finns plats, annars på en ruta inom
// boningens område som går att gå på, utan fiender och utan en egen enhet av samma slag.
// Ger { q, r } eller null om allt är fullt.
export function harborSpot(state, city) {
  const i = cityHarbor(state, city.id);
  if (i == null) return null;
  const grid = gridOf(state.map);
  if (state.units.some(u => grid.index(u.q, u.r) === i && (u.owner !== city.owner || (!UNIT_TYPES[u.type]?.civilian && !u.aboard)))) return null;
  return grid.coord(i);
}
export function placeForNewUnit(state, city, type) {
  const grid = gridOf(state.map);
  const civilian = !!UNIT_TYPES[type].civilian;
  const free = i => isPassable(state.map.terrain[i]) && !state.units.some(u => grid.index(u.q, u.r) === i
    && (u.owner !== city.owner || !!UNIT_TYPES[u.type]?.civilian === civilian));
  const i = cityTerritory(state.map, city).find(free);
  return i === undefined ? null : grid.coord(i);
}
