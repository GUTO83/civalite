// Boningens egen ruta ger varken mat eller produktion (Gustafs beslut 2026-12-19); resursen försvinner, och
// kulle och flod ger bara försvar. Boningen har minst 1 produktion.
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, cityYields, cityFood, tileYields, resourcesOnTile, growthOutlook, cityTerritory, freshWaterFood } from "../src/shared/game.js";
import { defenseBonus } from "../src/shared/combat.js";
import { TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";

for (let g = 0; g < 40; g++) {
  const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g });
  const u = st0.units.find(x => x.owner === 0 && x.type === "settler"), grid = gridOf(st0.map), at = grid.index(u.q, u.r);
  // en resurs på rutan försvinner när boningen anläggs
  st0.map = { ...st0.map, resources: { ...st0.map.resources, [at]: "wheat" } };
  const st = foundCity(st0, 0, u.id).state, c = st.cities[0], own = cityTerritory(st.map, c).filter(i => i !== at).map(i => tileYields(st.map, i)), sum = k => own.reduce((s, y) => s + y[k], 0);
  // bara rutorna runt om räknas, och storleken ger 1
  assert.equal(cityYields(st.map, c).food - freshWaterFood(st.map, at), sum("food"));
  assert.equal(cityYields(st.map, c).production, sum("production") + 1);
  assert.ok(!(at in st.map.resources));
  assert.deepEqual(resourcesOnTile(st, at, Object.keys(TECHS)), []);
  // utan rutor som ger något: 1 produktion, även med byråkrati, och fiender på rutorna runt om
  assert.equal(cityYields(st.map, { ...c, territory: [at] }, 1, null, null, 5).production, 1);
  // en hel runda räknar med regeln
  {
    const s = st, after = endTurn(endTurn(s, 0).state, 1).state.cities[0];
    assert.equal(after.production, cityYields(s.map, c, 1, {}, null).production);
    const f = cityFood(s.map, c, 1, {}, null, 0).surplus;
    assert.equal(after.store + after.food, Math.max(0, f));
    assert.equal(growthOutlook(s.map, c, 1, {}, null, 0).kind, f > 0 ? "grow" : "still");
  }
  // kulle och flod: försvaret är kvar
  const def = { type: "warrior", owner: 0, q: c.q, r: c.r, hp: 10 };
  const on = (terrain, rivers) => defenseBonus(def, { ...st.map, terrain: st.map.terrain.map((x, i) => (i === at ? terrain : x)), rivers }, st.cities, null);
  assert.equal(on("field", {}), 0);
  assert.equal(on("hill", {}), 0.25);
  assert.equal(on("field", { [at]: [0] }), 0.25);
  assert.equal(on("hill", { [at]: [0] }), 0.5);
}

// storleken ger 1, 1, 2, 2, 3, 3 … produktion utöver rutorna
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const grid = gridOf(st.map), base = st.cities[0], at = grid.index(base.q, base.r);
  const prod = (c, loose = 0) => cityYields(st.map, c, 1, null, null, loose).production;
  const tiles = base.territory.filter(i => i !== at).reduce((s, i) => s + tileYields(st.map, i).production, 0);
  [1, 1, 2, 2, 3, 3, 4].forEach((want, k) => {
    const c = { ...base, size: k + 1 };
    assert.equal(prod(c), tiles + want);
    assert.equal(prod({ ...c, territory: [at] }), want);
    assert.equal(prod({ ...c, territory: [at] }, 50), 1);   // byråkratins golv
    const s = { ...st, cities: [{ ...c, food: 0, store: 0 }] };
    assert.equal(endTurn(endTurn(s, 0).state, 1).state.cities[0].production, tiles + want);
  });
}
console.log("boningsruta: OK");

// Berg ger +1 produktion, även utan flod (Gustafs beslut 2026-12-23)
{
  const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
  const st = foundCity(st0, 0, st0.units.find(x => x.owner === 0 && x.type === "settler").id).state, c = st.cities[0], grid = gridOf(st.map);
  const i = c.territory.find(t => t !== grid.index(c.q, c.r)), map = { ...st.map, terrain: st.map.terrain.with(i, "mountain"), rivers: {} };
  assert.deepEqual(tileYields(map, i), { food: 0, production: 1 });
  assert.equal(tileYields({ ...map, rivers: { [i]: [0] } }, i).production, 1);
  assert.equal(tileYields({ ...map, rivers: { [i]: [0] } }, i).food, 1);
}
