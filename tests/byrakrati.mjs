// Byråkrati och sammanknutna boningar (Gustafs beslut 2026-12-19, regelversion 56): varje boning utan förbindelse med sätet
// ger −1 mat, produktion och forskning i alla ägarens boningar, aldrig under 1. Version 55 och äldre: inget.
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, playerView, homeRoutes, looseCities as looseOf, bureaucracyCost, cityYields, cityFood, researchPerRound, cityResearch, growthOutlook } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

assert.deepEqual([[5, 0], [5, 2], [5, 9], [1, 3], [0.5, 3], [-2, 3]].map(([a, n]) => bureaucracyCost(a, n)), [0, 2, 4, 0, 0, 0]);

// en karta av bara fält utan floder; boningar på en rad: sätet i kolumn 4, de andra längre bort
// varje prov av förbindelsen prövar också linjerna på jordgloben (homeRoutes): en väg hem från precis de boningar som inte är lösa
const looseCities = (st, seat) => {
  const out = looseOf(st, seat), own = st.cities.filter(c => c.owner === seat);
  if (st.rulesVersion >= 56 && own.length > 1) {
    const ids = Object.keys(homeRoutes(st, seat)).map(Number), seatId = (own.find(c => c.capital) ?? own.reduce((a, b) => (a.id < b.id ? a : b))).id;
    assert.deepEqual(ids.sort(), own.map(c => c.id).filter(id => id !== seatId && !out.includes(id)).sort());
  }
  return out;
};
const base = (() => {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
  for (const s of [0, 1]) st = foundCity({ ...st, currentSeat: s }, s, st.units.find(u => u.owner === s && u.type === "settler").id).state;
  st.currentSeat = 0;
  st.map = { ...st.map, terrain: st.map.terrain.map(() => "field"), rivers: {}, resources: {} };
  return st;
})();
const grid = gridOf(base.map);
// rutorna rakt åt ett håll från en ruta
const line = (from, d, n) => { const out = [from]; while (out.length < n) out.push(grid.neighbors(out.at(-1)).find(x => x.d === d).j); return out; };
const start = [...Array(grid.count).keys()].find(i => { try { return line(i, 0, 9).every(j => grid.edgeDist(j) > 2); } catch { return false; } });
const path = line(start, 0, 9), dir = 0, back = 3;
const proto = base.cities.find(c => c.owner === 0), enemy = base.cities.find(c => c.owner === 1);
const city = (id, i, more = {}) => ({ ...proto, id, name: `B${id}`, ...grid.coord(i), capital: false, size: 4, store: 0, food: 0, territory: [i], ...more });
const game = (cities, { roads = [], river = [], rules = 56, units = [] } = {}) => {
  const rivers = {};
  river.forEach((i, k) => { rivers[i] = [...(k ? [back] : []), ...(k + 1 < river.length ? [dir] : [])]; });
  return { ...base, rulesVersion: rules, units, map: { ...base.map, rivers }, roads: Object.fromEntries(roads.map(i => [i, 1])), cities };
};
const seat0 = city(1, path[0], { capital: true }), far = city(2, path[8]), mid = city(3, path[4]);
const loose = (cities, o) => looseCities(game(cities, o), 0);

// väg
assert.deepEqual(loose([seat0, far]), [2]);
assert.deepEqual(loose([seat0, far], { rules: 55 }), []);
assert.deepEqual(loose([seat0]), []);
assert.deepEqual(loose([seat0, far], { roads: path.slice(1, 8) }), []);
assert.deepEqual(loose([seat0, far], { roads: path.slice(1, 8).filter(i => i !== path[5]) }), [2]);   // en lucka
assert.deepEqual(loose([seat0, mid, far], { roads: path.slice(1, 8).filter(i => i !== path[4]) }), []);   // via en annan egen boning
assert.deepEqual(loose([seat0, { ...mid, owner: 1 }, far], { roads: path.slice(1, 8) }), [2]);   // inte genom en annans boning
assert.deepEqual(loose([{ ...seat0, capital: false }, mid, { ...far, capital: true }], { roads: path.slice(5, 8) }), [1]);   // sätet flyttat
// flod: båda vid samma flod
assert.deepEqual(loose([seat0, far], { river: path }), []);
// floden når inte fram, och då hjälper bara väg till en bro
assert.deepEqual(loose([seat0, far], { river: path.slice(2, 7) }), [2]);
assert.deepEqual(loose([seat0, far], { river: path.slice(2, 7), roads: [path[1], path[7]] }), [2]);   // väg fram till floden, men ingen bro
assert.deepEqual(loose([seat0, far], { river: path.slice(2, 7), roads: [path[1], path[2], path[6], path[7]] }), []);   // broar vid båda ändarna
assert.deepEqual(loose([seat0, far], { river: path.slice(0, 7), roads: [path[6], path[7]] }), []);   // sätet vid floden, bro i andra änden
// två floder bredvid varandra som inte hänger ihop
{ const st = game([seat0, far], { river: path }); st.map.rivers = { ...st.map.rivers, [path[4]]: [back], [path[5]]: [dir] };
  assert.deepEqual(looseCities(st, 0), [2]); }

// avdragen: två lösa boningar ger −2 i alla tre, golvet är 1
{
  const st = game([seat0, mid, far]), n = looseCities(st, 0).length;
  assert.equal(n, 2);
  for (const c of st.cities) {
    const y0 = cityYields(st.map, c, 1, null, null, 56).production, y = cityYields(st.map, c, 1, null, null, 56, n).production;
    assert.equal(y, Math.max(Math.min(y0, 1), y0 - 2));
    const f0 = cityFood(st.map, c).surplus, f = cityFood(st.map, c, 1, null, null, 0, n).surplus;
    assert.equal(f, Math.max(Math.min(f0, 1), f0 - 2));
  }
  assert.equal(researchPerRound(st.cities, 0, 1, n), 3 * (4 - 2));
  assert.equal(researchPerRound(st.cities, 0, 1, 50), 3);   // 1 per boning
  // boningarnas delar (fliken Forskning) blir tillsammans spelarens forskning, med och utan projekt och byråkrati
  for (const rules of [55, 56, 64, 91]) for (const loose of [0, 1, 2, 50]) for (const build of [null, "elderThinks"]) {
    const mine = st.cities.filter(c => c.owner === 0).map((c, k) => (k ? c : { ...c, build }));
    assert.equal(mine.reduce((sum, c) => sum + cityResearch(c, 1, loose, rules).total, 0), researchPerRound(mine, 0, 1, loose, rules));
  }
  assert.equal(researchPerRound(st.cities.map(c => ({ ...c, size: 1 })), 0, 1, n), 3);
  // byråkratin ger aldrig svält, och lindrar inte en brist som redan finns
  const big = { ...far, size: 1, territory: path.slice(5, 9) };
  assert.ok(cityFood(st.map, big).surplus > 1);
  assert.equal(cityFood(st.map, big, 1, null, null, 0, 50).surplus, 1);
  assert.equal(growthOutlook(st.map, big, 1, null, null, 0, 50).kind, "grow");
  assert.equal(cityFood(st.map, big, 1, null, null, 20, 50).surplus, cityFood(st.map, big, 1, null, null, 20).surplus);
}

// regelversion 61 (Gustafs beslut 2026-12-19): matöverskottet får gå ned till 0, aldrig under; produktion och forskning som förut
{
  const st = game([seat0, mid, far]), c = { ...far, size: 1, territory: path.slice(5, 9) };
  const full = cityFood(st.map, c).surplus, food = (upkeep, rules, n = 2) => cityFood(st.map, c, 1, null, null, upkeep, n, rules);
  assert.equal(cityFood(st.map, c, 1, null, null, 0, 0, 61).surplus, cityFood(st.map, c, 1, null, null, 0, 0, 60).surplus);
  const free = cityFood(st.map, c, 1, null, null, 0, 0, 60).surplus;
  assert.ok(full > 0 && free > 0);
  for (const [left, v60, v61] of [[4, 2, 2], [2, 1, 0], [1, 1, 0], [0, 0, 0], [-2, -2, -2]]) {
    assert.deepEqual([food(free - left, 60).surplus, food(free - left, 61).surplus], [v60, v61], `överskott ${left}`);
  }
  assert.equal(food(free - 1, 61, 50).surplus, 0);
  assert.equal(growthOutlook(st.map, c, 1, null, null, free - 1, 2, 61).kind, "still");
  assert.deepEqual([60, 61].map(r => cityYields(st.map, c, 1, null, null, r, 50).production), [1, 1]);
}

// hela rundan räknar likadant som vyn, och version 55 är som om boningarna vore sammanknutna
{
  const cities = [seat0, mid, far].map((c, k) => ({ ...c, size: 2, territory: [path[k * 4], ...grid.neighbors(path[k * 4]).map(x => x.j)] }));
  const round = o => { const st = game([...cities, enemy], o); return endTurn(endTurn(st, 0).state, 1).state; };
  const own = st => st.cities.filter(c => c.owner === 0);
  const off = round({}), old = round({ rules: 55 }), on = round({ roads: path.slice(1, 8) });
  assert.deepEqual(own(on), own(old));
  assert.equal(on.research[0].points, old.research[0].points);
  own(off).forEach((c, k) => {
    const st = game([...cities, enemy]), want = cityYields(st.map, cities[k], 1, {}, null, 56, 2).production;
    assert.equal(c.production, want);
    const sum = x => x.store + x.food;
    assert.equal(sum(own(old)[k]) - sum(c), cityFood(st.map, cities[k], 1, {}, null, 0, 2).bureaucracy);
  });
  assert.equal(old.research[0].points - off.research[0].points, 3);   // storlek 2: 2 → 1 i var och en
  // vyn: bara egna lösa boningar, och inget fält i äldre spel
  assert.deepEqual(playerView(game([...cities, enemy]), 0).loose, [3, 2]);
  assert.deepEqual(playerView(game([...cities, enemy]), 1).loose, []);
  assert.ok(!("loose" in playerView(game([...cities, enemy], { rules: 55 }), 0)));
}
// regelversion 63 (Gustafs beslut 2026-12-20): hamnar knyter samman boningar över vattnet
{
  const sea = new Set(path.slice(3, 6).flatMap(i => [i, ...grid.neighbors(i).map(x => x.j)]).filter(i => ![path[2], path[6]].includes(i)));   // ett sund mellan path[2] och path[6]
  const near = city(1, path[2], { capital: true }), over = city(2, path[6]), inland = city(2, path[8]);
  const port = (c, shore) => ({ city: c, ...(shore != null ? { shore } : {}) });
  const run = (cities, harbors, { rules = 63, roads = [], dry = [] } = {}) => {
    const st = game(cities, { rules, roads });
    st.map = { ...st.map, terrain: st.map.terrain.map((t, i) => (sea.has(i) && !dry.includes(i) ? (i === path[4] ? "water" : "coast") : t)) };
    return looseCities({ ...st, harbors }, 0);
  };
  const both = { [path[3]]: port(1, path[2]), [path[5]]: port(2, path[6]) };
  assert.deepEqual(run([near, over], both), []);   // båda boningarna intill var sin hamn
  assert.deepEqual(run([near, over], both, { rules: 62 }), [2]);   // äldre spel: som förut
  assert.deepEqual(run([near, over], { [path[3]]: both[path[3]] }), [2]);   // hamn bara i ena änden
  assert.deepEqual(run([near, over], {}), [2]);
  // en bit in i landet: väg hela vägen till rutan bryggan går ut från
  assert.deepEqual(run([near, inland], both), [2]);
  assert.deepEqual(run([near, inland], both, { roads: [path[7]] }), [2]);   // vägen når inte fram till bryggan
  assert.deepEqual(run([near, inland], both, { roads: [path[6]] }), [2]);   // och inte fram till boningen
  assert.deepEqual(run([near, inland], both, { roads: [path[6], path[7]] }), []);
  const other = grid.neighbors(path[5]).map(x => x.j).find(j => j !== path[6] && j !== path[4] && !grid.neighbors(path[6]).some(x => x.j === j));
  assert.deepEqual(run([near, inland], { ...both, [path[5]]: port(2, other) }, { roads: [path[6], path[7]], dry: [other] }), [2]);   // bryggan går åt ett annat håll
  // sätet en bit in i landet
  const seat = city(1, path[0], { capital: true });
  assert.deepEqual(run([seat, over], both), [2]);
  assert.deepEqual(run([seat, over], both, { roads: [path[1], path[2]] }), []);
  // en annans hamn räknas inte, och inte hamnar vid skilda vatten
  assert.deepEqual(run([near, over, { ...mid, id: 9, owner: 1 }], { ...both, [path[5]]: port(9, path[6]) }), [2]);
  const across = [path[4], ...grid.neighbors(path[4]).map(x => x.j).filter(i => i !== path[3] && i !== path[5])];   // land tvärs över sundet
  assert.deepEqual(run([near, over], both, { dry: across }), [2]);
  // vidare på väg från en boning vid vattnet till en längre in
  assert.deepEqual(run([near, over, city(3, path[8])], both, { roads: [path[7]] }), []);
}
// vägen hem ruta för ruta, och med en glugg i det outforskade (vyn vet att boningen hänger ihop, men inte hur)
{
  const roads = path.slice(1, 8), st = game([seat0, far], { roads });
  assert.deepEqual(homeRoutes(st, 0), { 2: [...path].reverse() });
  assert.deepEqual(homeRoutes(st, 0, st.cities[1]), { 1: path });   // till en annan boning (handeln)
  const hole = { ...game([seat0, far], { roads: roads.filter(i => ![path[4], path[5]].includes(i)) }), loose: [] };
  assert.deepEqual(homeRoutes(hole, 0), { 2: [...path].reverse().filter(i => ![path[4], path[5]].includes(i)) });
  assert.deepEqual(homeRoutes({ ...hole, loose: [2] }, 0), {});
}
// regelversion 64 (Gustafs beslut 2026-12-20): −2 produktion och −2 forskning per lös boning, golv 1; maten som förut
{
  const st = game([seat0, mid, far]), c = { ...far, size: 8 };
  const made = r => cityYields(st.map, c, 1, null, null, r).production, prod = (r, n) => cityYields(st.map, c, 1, null, null, r, n).production;
  assert.ok(made(64) > 3);
  assert.deepEqual([prod(63, 1), prod(64, 1), prod(64, 50)], [made(63) - 1, made(64) - 2, 1]);
  assert.deepEqual([63, 64].map(r => researchPerRound(st.cities, 0, 1, 1, r)), [3 * 3, 3 * 2]);
  assert.equal(researchPerRound(st.cities, 0, 1, 2, 64), 3);   // golvet 1 per boning
  for (const n of [0, 1, 2, 50]) assert.deepEqual(cityFood(st.map, c, 1, null, null, 0, n, 64), cityFood(st.map, c, 1, null, null, 0, n, 63));
  // hela rundan: servern drar lika mycket som vyn visar
  const own = [seat0, far].map(x => ({ ...x, size: 4 }));
  const points = rules => endTurn(endTurn(game([...own, enemy], { rules }), 0).state, 1).state.research[0].points;
  assert.equal(points(63) - points(64), 2);
}
console.log("byråkrati: OK");
