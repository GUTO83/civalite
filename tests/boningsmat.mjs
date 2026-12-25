// (Gustafs beslut 2026-12-22) Större förråd +2 mat, och +2 mat till en boning på en ruta med färskvatten
import assert from "node:assert/strict";
import { createGame, foundCity, cityYields, cityFood, hasFreshWater, endTurn, tileYields, cityTerritory } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let wet = 0, dry = 0;
for (let seed = 1; seed <= 40 && !(wet && dry); seed++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const c = st.cities.at(-1), fresh = hasFreshWater(st.map, gridOf(st.map).index(c.q, c.r));
  const food = (city = c, speed = 1) => cityYields(st.map, city, speed, null, null).food;
  const store = { ...c, buildings: ["granary"] }, water = fresh ? 2 : 0;
  fresh ? wet++ : dry++;
  // rutornas mat, utan boningens egen ruta
  const center = gridOf(st.map).index(c.q, c.r), tiles = cityTerritory(st.map, c).filter(i => i !== center).reduce((s, i) => s + tileYields(st.map, i).food, 0);
  assert.equal(food() - tiles, water, "färskvatten");
  assert.equal(food(store) - food(), 2, "Större förråd");
  assert.equal(food(store, 2), food(store), "inte gånger hastigheten");
  assert.equal(cityFood(st.map, store).surplus - cityFood(st.map, c).surplus, 2);
  // i spelet: maten som samlas på en runda
  const after = endTurn(endTurn(st, 0).state, 1).state.cities.find(x => x.id === c.id);
  assert.equal(after.store + after.food, Math.max(0, cityFood(st.map, c).surplus), "maten i spelet");
}
assert.ok(wet && dry, "provet behöver boningar både med och utan färskvatten");
console.log("boningens mat: OK");
