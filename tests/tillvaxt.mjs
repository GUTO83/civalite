// Långsammare tillväxt (regelversion 114, Gustafs beslut 2026-12-26): nya storlekar kostar allt mer mat, och invånare från den fjärde äter 3
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, cityFood, cityYields, growthNeeded, growthOutlook, peopleEat, feedCity, STORE_MAX, RULES_VERSION } from "../src/shared/game.js";

const old = { rulesVersion: 113 }, now = { rulesVersion: 114 }, sizes = [1, 2, 3, 4, 5, 9];
assert.ok(RULES_VERSION >= 114);
assert.deepEqual(sizes.map(n => growthNeeded(n, old)), [15, 21, 27, 33, 39, 63]);
assert.deepEqual(sizes.map(n => growthNeeded(n, now)), [15, 23, 35, 51, 71, 191]);
assert.deepEqual(sizes.map(n => peopleEat(n, old)), [2, 4, 6, 8, 10, 18]);
assert.deepEqual(sizes.map(n => peopleEat(n, now)), [2, 4, 6, 9, 12, 24]);
for (const n of sizes) { assert.equal(growthNeeded(n), growthNeeded(n, now)); assert.equal(peopleEat(n), peopleEat(n, now)); }   // utan spel: de nuvarande reglerna
// 30 samlade mat räcker från storlek 3 i den gamla versionen men inte i den nya
assert.equal(feedCity({ size: 3, food: 25, store: STORE_MAX }, 5, old).size, 4);
assert.equal(feedCity({ size: 3, food: 25, store: STORE_MAX }, 5, now).size, 3);

// hela rundor: utsikten i fönstret stämmer med det som händer, i båda versionerna
for (const v of [113, 114]) for (const size of [1, 2, 4]) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 4114 });
  st = { ...foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state, rulesVersion: v };
  st = { ...st, cities: st.cities.map(c => ({ ...c, size, store: STORE_MAX, buildings: ["granary"] })) };
  const c = () => st.cities[0], f = cityFood(st.map, c(), 1, null, null, 0, st);
  assert.equal(f.surplus, cityYields(st.map, c()).food - peopleEat(size, st));
  const out = growthOutlook(st.map, c(), 1, null, null, 0, st);
  if (out.kind !== "grow") continue;
  for (let k = 1; k <= out.rounds; k++) {
    st = endTurn(endTurn(st, 0).state, 1).state;
    assert.equal(c().size, k < out.rounds ? size : size + 1, `version ${v}, storlek ${size}, runda ${k} av ${out.rounds}`);
  }
}
console.log("tillvaxt: ok");
