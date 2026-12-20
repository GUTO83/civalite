// Formen Kontinenter (Gustafs önskemål 2026-12-20): två kontinenter, bara på mellan och stor karta, spelarna jämnt fördelade, och
// kustväg mellan dem på ungefär hälften av kartorna
import assert from "node:assert/strict";
import { createGame, checkSettings } from "../src/shared/game.js";
import { MAP_SIZES, generateMap, shapeFits } from "../src/shared/mapgen.js";
import { TERRAIN, isPassable, isSea } from "../src/shared/terrain.js";
import { gridOf } from "../src/shared/grid.js";

const areas = (grid, ok) => {
  const id = new Map(), sizes = [];
  for (const i of grid.indices()) {
    if (id.has(i) || !ok(i)) continue;
    const stack = [i];
    id.set(i, sizes.length);
    let n = 0;
    while (stack.length) for (const { j } of (n++, grid.neighbors(stack.pop()))) if (j !== undefined && !id.has(j) && ok(j)) { id.set(j, sizes.length); stack.push(j); }
    sizes.push(n);
  }
  return { id, sizes };
};

assert.ok(shapeFits("pangea", "small") && !shapeFits("continents", "small"));
assert.throws(() => checkSettings({ shape: "continents", size: "small", players: 2 }), /mellan eller stor/);
assert.throws(() => generateMap({ seed: 1, shape: "continents", size: "small" }));

for (const size of ["medium", "large"]) for (let players = 2; players <= MAP_SIZES[size].maxPlayers; players++) {
  const N = 60;
  let linked = 0;
  for (let s = 0; s < N; s++) {
    const st = createGame({ settings: { shape: "continents", size, players }, seed: s * 4801 + 17 });
    const t = st.map.terrain, grid = gridOf(st.map), what = `${size}, ${players} spelare, frö ${s}`;
    const land = areas(grid, i => isPassable(t[i])), coast = areas(grid, i => isPassable(t[i]) || !!TERRAIN[t[i]].place?.coast);
    assert.equal(land.sizes.length, 2, what);
    assert.ok(Math.min(...land.sizes) >= 0.2 * (land.sizes[0] + land.sizes[1]), what);
    // jämnt fördelade, och den största kontinenten får den som blir över
    const on = [0, 0];
    for (const u of st.units) if (u.type === "settler") on[land.id.get(grid.index(u.q, u.r))]++;
    assert.ok(Math.abs(on[0] - on[1]) === players % 2, `${what}: ${on}`);
    if (players % 2 && land.sizes[0] !== land.sizes[1]) assert.equal(on[0] > on[1], land.sizes[0] > land.sizes[1], what);
    // galären kan alltid ta sig runt båda: havet, kusten och kontinenterna hänger ihop
    assert.equal(areas(grid, i => isPassable(t[i]) || (isSea(t[i]) && !TERRAIN[t[i]].place?.poleRows)).sizes.length, 1, what);
    if (new Set([...land.id.keys()].map(i => coast.id.get(i))).size === 1) linked++;
  }
  assert.ok(linked >= N * 0.33 && linked <= N * 0.67, `${size}, ${players} spelare: kustväg på ${linked} av ${N}`);
}
// samma frö ger samma karta
assert.deepEqual(generateMap({ seed: 77, shape: "continents", size: "large" }), generateMap({ seed: 77, shape: "continents", size: "large" }));
console.log("kontinenter: OK");
