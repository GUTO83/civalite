// Boningens egen ruta ger varken mat eller produktion från regelversion 57 (Gustafs beslut 2026-12-19); resursen försvinner, och
// kulle och flod ger bara försvar. Boningen har minst 1 produktion. Version 56: som förut.
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, cityYields, cityFood, tileYields, resourcesOnTile, unitUpkeep, growthOutlook } from "../src/shared/game.js";
import { defenseBonus } from "../src/shared/combat.js";
import { TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";

let floor = 0;
for (let g = 0; g < 40; g++) {
  const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g });
  const u = st0.units.find(x => x.owner === 0 && x.type === "settler"), grid = gridOf(st0.map), at = grid.index(u.q, u.r);
  // en resurs på rutan försvinner när boningen anläggs
  st0.map = { ...st0.map, resources: { ...st0.map.resources, [at]: "wheat" } };
  const st = foundCity(st0, 0, u.id).state, c = st.cities[0], t = tileYields(st.map, at);
  assert.ok(!(at in st.map.resources));
  assert.deepEqual(resourcesOnTile(st, at, Object.keys(TECHS)), []);
  const old = cityYields(st.map, c, 1, null, null, 56), now = cityYields(st.map, c, 1, null, null, 57);
  assert.equal(now.food, old.food - t.food);
  assert.equal(now.production, Math.max(1, old.production - Math.max(1, t.production)));
  if (old.production - Math.max(1, t.production) < 1) floor++;
  assert.equal(cityFood(st.map, c, 1, null, null, 0, 0, 57).surplus, cityFood(st.map, c, 1, null, null, 0, 0, 56).surplus - t.food);
  // utan rutor som ger något: 1 produktion, även med byråkrati, och fiender på rutorna runt om
  assert.equal(cityYields(st.map, { ...c, territory: [at] }, 1, null, null, 57, 5).production, 1);
  // en hel runda räknar med regeln
  for (const rules of [56, 57]) {
    const s = { ...st, rulesVersion: rules, units: st.units.map(({ home, ...x }) => x) };
    const after = endTurn(endTurn(s, 0).state, 1).state.cities[0];
    assert.equal(after.production, cityYields(s.map, c, 1, {}, null, rules).production);
    const f = cityFood(s.map, c, 1, {}, null, unitUpkeep(s.units, c, rules), 0, rules).surplus;
    assert.equal(after.store + after.food, Math.max(0, f));
    assert.equal(growthOutlook(s.map, c, 1, {}, null, 0, 0, rules).kind, f > 0 ? "grow" : "still");
  }
  // kulle och flod: försvaret är kvar
  const def = { type: "warrior", owner: 0, q: c.q, r: c.r, hp: 10 };
  const on = (terrain, rivers) => defenseBonus(def, { ...st.map, terrain: st.map.terrain.map((x, i) => (i === at ? terrain : x)), rivers }, st.cities, null, 57);
  assert.equal(on("field", {}), 0);
  assert.equal(on("hill", {}), 0.25);
  assert.equal(on("field", { [at]: [0] }), 0.25);
  assert.equal(on("hill", { [at]: [0] }), 0.5);
}
assert.ok(floor > 0, "golvet provades aldrig");

// regelversion 58: storleken ger 1, 1, 2, 2, 3, 3 … produktion utöver rutorna; version 57 inget
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const grid = gridOf(st.map), base = st.cities[0], at = grid.index(base.q, base.r);
  const prod = (c, rules, loose = 0) => cityYields(st.map, c, 1, null, null, rules, loose).production;
  const tiles = base.territory.filter(i => i !== at).reduce((s, i) => s + tileYields(st.map, i).production, 0);
  [1, 1, 2, 2, 3, 3, 4].forEach((want, k) => {
    const c = { ...base, size: k + 1 };
    assert.equal(prod(c, 58), tiles + want);
    assert.equal(prod(c, 57), Math.max(1, tiles));
    assert.equal(prod({ ...c, territory: [at] }, 58), want);
    assert.equal(prod({ ...c, territory: [at] }, 58, 50), 1);   // byråkratins golv
    const s = { ...st, rulesVersion: 58, cities: [{ ...c, food: 0, store: 0 }] };
    assert.equal(endTurn(endTurn(s, 0).state, 1).state.cities[0].production, tiles + want);
  });
}
console.log("boningsruta: OK");

// Berg ger +1 produktion från regelversion 92, även utan flod (Gustafs beslut 2026-12-23)
{
  const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
  const st = foundCity(st0, 0, st0.units.find(x => x.owner === 0 && x.type === "settler").id).state, c = st.cities[0], grid = gridOf(st.map);
  const i = c.territory.find(t => t !== grid.index(c.q, c.r)), map = { ...st.map, terrain: st.map.terrain.with(i, "mountain"), rivers: {} };
  assert.deepEqual([tileYields(map, i, 91), tileYields(map, i, 92)], [{ food: 0, production: 0 }, { food: 0, production: 1 }]);
  assert.equal(tileYields({ ...map, rivers: { [i]: [0] } }, i, 92).production, 1);
  assert.equal(tileYields({ ...map, rivers: { [i]: [0] } }, i, 92).food, 1);
  const rich = { ...map, terrain: map.terrain.map((t, k) => (c.territory.includes(k) && k !== i ? "hill" : t)) };   // så att golvet på 1 produktion inte döljer skillnaden
  const made = rules => cityYields(rich, c, 1, null, null, rules).production;
  assert.equal(made(92) - made(91), 1);
}
