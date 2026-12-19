// Spelarna börjar en bit isär, beroende på kartans storlek och antalet spelare (Gustafs önskemål 2026-12-19), och ett spel går alltid
// att starta (förut misslyckades sex spelare på stor karta ibland)
import assert from "node:assert/strict";
import { createGame } from "../src/shared/game.js";
import { MAP_SIZES, startDistance, findStartPositions, generateMap } from "../src/shared/mapgen.js";
import { gridOf } from "../src/shared/grid.js";
for (const [size, def] of Object.entries(MAP_SIZES)) {
  let last = Infinity;
  for (let players = 2; players <= def.maxPlayers; players++) {
    const want = def.startDistance[players];
    assert.ok(want >= 9 && want < last, `${size} ${players}: fler spelare, kortare avstånd`);
    last = want;
    for (let seed = 0; seed < 60; seed++) {
      const st = createGame({ settings: { shape: "pangea", size, players }, seed: seed * 4801 + 17 });
      assert.equal(startDistance(st.map, players), want);
      const grid = gridOf(st.map), at = st.units.filter(u => u.type === "settler");
      assert.equal(at.length, players);
      at.forEach((a, i) => at.slice(i + 1).forEach(b => assert.ok(grid.dist(a, b) >= want, `${size} ${players}: ${grid.dist(a, b)} < ${want}`)));
    }
  }
}
// samma karta ger samma platser
const map = generateMap({ seed: 77, shape: "pangea", size: "medium" });
assert.deepEqual(findStartPositions(map, 3, 77, 5), findStartPositions(map, 3, 77, 5));
console.log("startavstånd: OK");
