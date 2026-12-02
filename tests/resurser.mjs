// Resurser: hamnar bara på rätt terräng (och vid kusten där det krävs), finns på kartorna,
// är samma för samma seed och syns bara på rutor spelaren har utforskat.
import { generateMap } from "../src/shared/mapgen.js";
import { createGame, playerView } from "../src/shared/game.js";
import { RESOURCES } from "../src/shared/resources.js";
import { gridOf } from "../src/shared/grid.js";
import { isSea } from "../src/shared/terrain.js";

let maps = 0, bad = 0, leaks = 0;
const counts = Object.fromEntries(Object.keys(RESOURCES).map(r => [r, 0]));
for (let g = 0; g < 60; g++) {
  const size = ["small", "medium", "large"][g % 3];
  const map = generateMap({ seed: 300 + g, size });
  maps++;
  const grid = gridOf(map);
  for (const [i, r] of Object.entries(map.resources)) {
    const def = RESOURCES[r];
    if (!def || !def.place.terrains.includes(map.terrain[i])) { bad++; console.log("fel terräng", r, map.terrain[i]); }
    if (def?.place.coast && !grid.neighbors(Number(i)).some(({ j }) => j !== undefined && !isSea(map.terrain[j]))) { bad++; console.log("inte vid kusten", r); }
    counts[r]++;
  }
  if (JSON.stringify(generateMap({ seed: 300 + g, size }).resources) !== JSON.stringify(map.resources)) { bad++; console.log("inte samma"); }
}
for (const [r, n] of Object.entries(counts)) if (n === 0) { bad++; console.log("finns aldrig:", r); }

for (let g = 0; g < 20; g++) {
  const state = createGame({ settings: { shape: "pangea", size: "medium", players: 2 }, seed: 500 + g });
  for (const seat of [0, 1]) {
    const view = playerView(state, seat);
    for (const i of Object.keys(view.map.resources)) if (view.map.terrain[i] == null) leaks++;
    for (const [i, r] of Object.entries(state.map.resources)) if (view.map.terrain[i] != null && view.map.resources[i] !== r) bad++;
  }
}
console.log({ maps, ...counts, bad, leaks });
