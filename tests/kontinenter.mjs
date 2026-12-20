// Formen Kontinenter (Gustafs önskemål 2026-12-20): två kontinenter (på stor karta två eller tre, slumpat), bara på mellan och stor karta, spelarna jämnt fördelade, och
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
  let linked = 0, pairs = 0, three = 0;
  for (let s = 0; s < N; s++) {
    const st = createGame({ settings: { shape: "continents", size, players }, seed: s * 4801 + 17 });
    const t = st.map.terrain, grid = gridOf(st.map), what = `${size}, ${players} spelare, frö ${s}`;
    const land = areas(grid, i => isPassable(t[i])), coast = areas(grid, i => isPassable(t[i]) || !!TERRAIN[t[i]].place?.coast);
    const count = land.sizes.length;
    assert.ok(count === 2 || (count === 3 && size === "large"), `${what}: ${count} kontinenter`);
    if (count === 3) three++;
    assert.ok(Math.min(...land.sizes) >= (count === 3 ? 0.13 : 0.2) * land.sizes.reduce((a, b) => a + b), what);
    // jämnt fördelade, och den största kontinenten får den som blir över
    const on = land.sizes.map(() => 0);
    for (const u of st.units) if (u.type === "settler") on[land.id.get(grid.index(u.q, u.r))]++;
    assert.ok(Math.max(...on) - Math.min(...on) === (players % count ? 1 : 0), `${what}: ${on}`);
    on.forEach((n, a) => on.forEach((m, b) => { if (n > m) assert.ok(land.sizes[a] >= land.sizes[b], `${what}: ${on} på ${land.sizes}`); }));
    // galären kan alltid ta sig runt båda: havet, kusten och kontinenterna hänger ihop
    assert.equal(areas(grid, i => isPassable(t[i]) || (isSea(t[i]) && !TERRAIN[t[i]].place?.poleRows)).sizes.length, 1, what);
    const group = land.sizes.map((_, k) => coast.id.get([...land.id.keys()].find(i => land.id.get(i) === k)));
    group.forEach((g, a) => group.slice(a + 1).forEach(h => { pairs++; if (g === h) linked++; }));
  }
  assert.ok(linked >= pairs * 0.33 && linked <= pairs * 0.67, `${size}, ${players} spelare: kustväg mellan ${linked} av ${pairs} par`);
  assert.ok(size !== "large" || (three >= N * 0.3 && three <= N * 0.7), `${players} spelare: tre kontinenter på ${three} av ${N}`);
}
// samma frö ger samma karta
assert.deepEqual(generateMap({ seed: 77, shape: "continents", size: "large" }), generateMap({ seed: 77, shape: "continents", size: "large" }));
console.log("kontinenter: OK");
