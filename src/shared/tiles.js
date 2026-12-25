// Rutan: floder, färskvatten, vad det kostar att gå in på den och vad den ger.
import { gridOf } from "./grid.js";
import { START_TECHS } from "./techs.js";
import { TERRAIN, moveCost, FEATURES, isSea, terrainInfo } from "./terrain.js";
import { UNIT_TYPES } from "./units.js";

// Rutans tillägg (floder) och vad det kostar att gå in på rutan, med tillägg. null = går inte.
export const hasRiver = (map, i) => !!map.rivers?.[i]?.length;
// Följer steget från rutan i riktning d flodens sträckning? (floden länkar åt båda hållen; en
// riktning ut i havet leder till en ruta man inte kan gå på)
export const alongRiver = (map, i, d) => !!map.rivers?.[i]?.includes(d);
// Ett steg längs floden kostar som ett vanligt fält (Gustafs beslut 2026-12-03)
export const RIVER_MOVE = TERRAIN.field.move;

// Vad det kostar att gå in på en ruta (från terrain.js). Typer som saknas går inte att gå på.
export function tileMoveCost(map, i) {
  const base = moveCost(map.terrain[i]);
  if (base == null) return null;
  return base + (hasRiver(map, i) ? FEATURES.river.move ?? 0 : 0);
}

// Vad det kostar för enheten att gå in på rutan, eller null. Som tileMoveCost, men en arbetare vars ägare har
// teknologin går också på kustvatten, i en liten båt (boatMove/boatTech i terrain.js, Gustafs önskemål 2026-12-09).
// world = tillståndet (techs per spelare) eller spelarens vy (techs = spelarens egna).
function ownerTechs(world, owner) {
  const t = world.techs;
  if (!t?.length) return START_TECHS;
  return typeof t[0] === "string" ? t : (t[owner] ?? START_TECHS);
}
export function unitMoveCost(world, unit, i) {
  // ett skepp (galären) går bara på vatten, även hav (Gustafs beslut 2026-12-16)
  if (UNIT_TYPES[unit.type]?.naval) return isSea(world.map.terrain[i]) ? 1 : null;
  const cost = tileMoveCost(world.map, i);
  if (cost != null) return cost;
  const info = terrainInfo(world.map.terrain[i]);
  if (info.boatMove != null && UNIT_TYPES[unit.type]?.raft && ownerTechs(world, unit.owner).includes(info.boatTech)) return info.boatMove;
  // Kanotbygge (Gustafs beslut 2026-12-14): stridande enheter går på kustvatten och sjöar (inte hav) i en
  // urgröpt stock, med samma regler för förflyttningen som arbetarna. En enhet till häst får inte plats (Gustafs beslut 2026-12-14).
  // Bosättare med Kanotbygge går också på vattnet, på arbetarnas flotte (Gustafs beslut 2026-12-14)
  if (info.boatMove != null && info.canoe && UNIT_TYPES[unit.type]?.canoe && !unit.gear?.horse
    && ownerTechs(world, unit.owner).includes("canoebuilding")) return info.boatMove;
  return null;
}

// Färskvatten: rutan har en flod eller ligger intill vatten som ger färskvatten (t.ex. en sjö)
// eller intill en ruta med flod (Gustafs beslut 2026-12-03, som med sjöar). Bra för en boning.
export function hasFreshWater(map, i) {
  if (hasRiver(map, i)) return true;
  return gridOf(map).neighbors(i).some(({ j }) => j !== undefined && (!!terrainInfo(map.terrain[j]).freshWater || hasRiver(map, j)));
}

// Vad en ruta ger en boning som brukar den: terrängens värden plus tillägg (flod)
export function tileYields(map, i) {
  const t = terrainInfo(map.terrain[i]);
  const river = hasRiver(map, i) ? FEATURES.river : null;
  return { food: (t.food ?? 0) + (river?.food ?? 0), production: (t.production ?? 0) + (river?.production ?? 0) };
}

// Rutorna inom radien runt en ruta (index), med rutan själv först
export function tilesAround(map, center, radius) {
  const grid = gridOf(map);
  const c = grid.index(center.q, center.r);
  const out = [c];
  for (let i = 0; i < grid.count; i++) if (i !== c && grid.dist(center, grid.coord(i)) <= radius) out.push(i);
  return out;
}
