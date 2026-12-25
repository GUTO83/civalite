// Sikt: rutorna en spelare ser just nu.
import { gridOf } from "./grid.js";
import { UNIT_SIGHT, SIGHT } from "./rules.js";

// Rutor som spelaren ser just nu (index i kartans terrain-lista)
export function visibleTiles(state, seat) {
  const grid = gridOf(state.map);
  const seen = new Set();
  for (const o of state.units) if (o.owner === seat) for (const i of tilesWithin(grid, o, UNIT_SIGHT)) seen.add(i);
  for (const o of state.cities) if (o.owner === seat) for (const i of tilesWithin(grid, o, SIGHT)) seen.add(i);
  return seen;
}
// Rutorna inom radien runt en ruta, sparade per rutnät: sikten räknas för alla spelare i varje drag (2026-12-25, för datorspelarnas turer)
const discs = new WeakMap();
function tilesWithin(grid, center, radius) {
  if (!discs.has(grid)) discs.set(grid, new Map());
  const known = discs.get(grid), id = grid.index(center.q, center.r) * 10 + radius;
  if (!known.has(id)) known.set(id, grid.indices().filter(i => grid.dist(center, grid.coord(i)) <= radius));
  return known.get(id);
}
