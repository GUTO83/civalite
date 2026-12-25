// Boningens område och storlek, vems gräns en ruta ligger inom och vilken boning som är säte.
import { tilesAround } from "./tiles.js";

// ---- Boningar ----
// En boning har ett område (territory: rutornas index) som den brukar, och samlar det
// rutorna ger (mat och produktion) varje gång ägaren avslutar sin tur. Området börjar som
// den egna rutan och rutorna inom CITY_WORK_RADIUS, och sparas så att det kan växa senare.
// size är boningens storlek (börjar på 1). En ny boning får inte ligga närmare än
// CITY_MIN_DIST rutor från en annan (som i Civ: minst två rutor emellan).
export const CITY_WORK_RADIUS = 1;
export const CITY_MIN_DIST = 3;
export const CITY_NAME_MAX = 20;

// Boningens område (index). Boningar från innan området sparades får det ursprungliga.
export const cityTerritory = (map, city) => city.territory ?? tilesAround(map, city, CITY_WORK_RADIUS);
export const citySize = city => city.size ?? 1;

// Rutorna en boning brukar: området, utom rutor vars terräng är okänd (null)
export function cityTiles(map, city) {
  return cityTerritory(map, city).filter(i => map.terrain[i] != null);
}

// ---- Säte (Gustafs beslut 2026-12-06) ----
// Spelarens första boning blir sätet (city.capital). Med fler än en boning kan sätet flyttas till en annan egen
// boning; det tar en tur: boningen markeras (city.capitalPending) och blir säte när spelarens nästa tur börjar
// (Claudes tolkning, som förskansningen). Saknar spelaren säte (äldre spel, eller sätet har tagits) räknas den
// äldsta kvarvarande boningen som säte (Claudes val).
export function isCapital(cities, city) {
  const own = (cities ?? []).filter(c => c.owner === city.owner);
  if (own.some(c => c.capital)) return !!city.capital;
  return own.length > 0 && city.id === Math.min(...own.map(c => c.id));
}
// Vems gräns rutorna ligger inom: Map(rutindex -> ägarens plats)
export function borderOwners(state) {
  const out = new Map();
  for (const b of state.foreignBorders ?? []) for (const i of b.tiles) out.set(i, b.owner);   // bara i spelarens vy
  for (const c of state.cities ?? []) for (const i of cityTerritory(state.map, c)) out.set(i, c.owner);
  return out;
}
