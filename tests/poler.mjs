import { createGame, reachableTiles } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let iceSteps = 0, checked = 0, fullRows = 0, maps = 0;
for (let g = 0; g < 100; g++) {
  const st = createGame({ settings: { shape: "pangea", size: ["small", "medium", "mediumlarge", "large"][g % 4], players: 2 }, seed: g * 31 + 7 });
  const grid = gridOf(st.map); maps++;
  const row = r => st.map.terrain.slice(r * grid.width, (r + 1) * grid.width);
  if (row(0).every(t => t === "ice") && row(grid.height - 1).every(t => t === "ice")) fullRows++;
  // ställ en enhet bredvid isen och se om den kan gå in på den
  for (let col = 0; col < grid.width; col++) {
    const i = 1 * grid.width + col;
    const u = { id: 99, owner: 0, type: "warrior", ...grid.coord(i), mp: 2 };
    for (const t of reachableTiles({ map: { ...st.map, terrain: st.map.terrain.map((x, k) => (k === i ? "field" : x)) }, units: [u] }, u).values()) {
      checked++; if (st.map.terrain[t.i] === "ice") iceSteps++;
    }
  }
}
console.log({ maps, bothPolesFullIce: fullRows, reachableChecked: checked, stepsOntoIce: iceSteps });
