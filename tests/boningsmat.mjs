// Regelversion 79 (Gustafs beslut 2026-12-22): Större förråd +2 mat, och +2 mat till en boning på en ruta med färskvatten
import assert from "node:assert/strict";
import { createGame, foundCity, cityYields, cityFood, hasFreshWater, endTurn, RULES_VERSION } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let wet = 0, dry = 0;
for (let seed = 1; seed <= 40 && !(wet && dry); seed++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const c = st.cities.at(-1), fresh = hasFreshWater(st.map, gridOf(st.map).index(c.q, c.r));
  const food = (rules, city = c, speed = 1) => cityYields(st.map, city, speed, null, null, rules).food;
  const store = { ...c, buildings: ["granary"] }, water = fresh ? 2 : 0;
  fresh ? wet++ : dry++;
  assert.equal(food(79) - food(78), water, "färskvatten");
  assert.equal(food(79, store) - food(79), 2, "Större förråd");
  assert.equal(food(78, store), food(78), "version 78: bara större förråd");
  assert.equal(food(79, store, 2), food(79, store), "inte gånger hastigheten");
  assert.equal(cityFood(st.map, store, 1, null, null, 0, 0, 79).surplus - cityFood(st.map, store, 1, null, null, 0, 0, 78).surplus, water + 2);
  // i spelet: maten som samlas på en runda skiljer lika mycket mellan versionerna
  const kept = v => { let t = { ...st, rulesVersion: v }; t = endTurn(endTurn(t, 0).state, 1).state; const e = t.cities.find(x => x.id === c.id); return (e.store ?? 0) + (e.food ?? 0); };
  if (food(78) >= 2) assert.equal(kept(79) - kept(78), water, "maten i spelet");
}
assert.ok(wet && dry, "provet behöver boningar både med och utan färskvatten");
assert.ok(RULES_VERSION >= 79);
console.log("boningens mat: OK");
