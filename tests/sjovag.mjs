// Sjövägar (Gustafs beslut 2026-12-26): en arbetare på sjö eller kustvatten anlägger dem ruta för ruta med Vägbygge; de ger förbindelse och
// handel mellan boningar och vägar vid stranden, men ändrar inte förflyttningen.
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, playerView, homeRoutes, looseCities as looseOf, laneProblem, startLane, startRoad, cancelWork, tradeProblem, reachableTiles, ROAD_ROUNDS } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

// en karta av bara fält utan floder; boningar på en rad: sätet i kolumn 4, de andra längre bort
// varje prov av förbindelsen prövar också linjerna på jordgloben (homeRoutes): en väg hem från precis de boningar som inte är lösa
const looseCities = (st, seat) => {
  const out = looseOf(st, seat), own = st.cities.filter(c => c.owner === seat);
  if (own.length > 1) {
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
const game = (cities, { roads = [], river = [], units = [] } = {}) => {
  const rivers = {};
  river.forEach((i, k) => { rivers[i] = [...(k ? [back] : []), ...(k + 1 < river.length ? [dir] : [])]; });
  return { ...base, units, map: { ...base.map, rivers }, roads: Object.fromEntries(roads.map(i => [i, 1])), cities };
};
const seat0 = city(1, path[0], { capital: true }), far = city(2, path[8]), mid = city(3, path[4]);

// sjö på path[3..5], boningar på path[2] och path[6]
const wet = (st, kinds = { [path[3]]: "lake", [path[4]]: "lake", [path[5]]: "lake" }) => ({ ...st, map: { ...st.map, terrain: st.map.terrain.map((t, i) => kinds[i] ?? t) } });
const lanes = (...k) => Object.fromEntries(k.map(n => [path[n], 1]));
const near = city(1, path[2], { capital: true }), over = city(2, path[6]), inland = city(2, path[8]);
const run = (cities, l, o = {}) => looseCities({ ...wet(game(cities, o), o.kinds), lanes: l, harbors: o.harbors ?? {} }, 0);
assert.deepEqual(run([near, over], {}), [2]);
assert.deepEqual(run([near, over], lanes(3, 4, 5)), []);
assert.deepEqual(run([near, over], lanes(3, 5)), [2]);   // en lucka
assert.deepEqual(run([near, over], lanes(3, 4, 5), { kinds: { [path[3]]: "coast", [path[4]]: "coast", [path[5]]: "coast" } }), []);
// en bit in i landet: väg fram till stranden
assert.deepEqual(run([near, inland], lanes(3, 4, 5)), [2]);
assert.deepEqual(run([near, inland], lanes(3, 4, 5), { roads: [path[7]] }), [2]);
assert.deepEqual(run([near, inland], lanes(3, 4, 5), { roads: [path[6], path[7]] }), []);
// inte genom en annans boning, och en sjöväg och en hamn byter man inte mellan ute på vattnet
assert.deepEqual(run([near, inland, { ...city(9, path[6]), owner: 1 }], lanes(3, 4, 5), { roads: [path[7]] }), [2]);
assert.deepEqual(run([near, over], lanes(4, 5), { harbors: { [path[3]]: { city: 1, shore: path[2] } } }), [2]);
// vägen hem ruta för ruta, och hamnarna som förut
assert.deepEqual(homeRoutes({ ...wet(game([near, over])), lanes: lanes(3, 4, 5) }, 0), { 2: path.slice(2, 7).reverse() });
assert.deepEqual(homeRoutes({ ...wet(game([near, over])), harbors: { [path[3]]: { city: 1, shore: path[2] }, [path[5]]: { city: 2, shore: path[6] } } }, 0), { 2: path.slice(2, 7).reverse() });

// bygget
const T = ["earlytools", "fishing", "roadbuilding"], w = (i, more = {}) => ({ id: 900, owner: 0, type: "worker", ...grid.coord(i), mp: 2, home: 1, ...more });
let st = { ...wet(game([near, over], { units: [w(path[4])] })), lanes: lanes(3, 5), techs: [T, []], currentSeat: 0 };
assert.equal(laneProblem(st, w(path[4]), T), null);
assert.equal(laneProblem(st, w(path[4]), ["fishing"]), "Kräver Vägbygge");
assert.equal(laneProblem(st, w(path[3]), T), "Rutan har redan en sjöväg");
assert.match(laneProblem(st, w(path[1]), T), /sjö eller kustvatten/);
assert.match(laneProblem(wet(st, { [path[4]]: "water" }), w(path[4]), T), /sjö eller kustvatten/);
assert.ok(laneProblem(st, { ...w(path[4]), type: "warrior" }, T));
assert.throws(() => startRoad(st, 0, 900));
assert.deepEqual(looseCities(st, 0), [2]);
assert.ok(tradeProblem(st, near, over));
const reach = s => [...reachableTiles(s, s.units[0]).keys()].sort();
assert.deepEqual(reach(st), reach({ ...st, lanes: {} }));   // förflyttningen är densamma
st = startLane(st, 0, 900).state;
assert.throws(() => startLane({ ...st, units: [{ ...st.units[0], mp: 2 }] }, 0, 900));
assert.ok(!cancelWork(st, 0, 900).state.units[0].work);
for (let k = 0; k < ROAD_ROUNDS; k++) { assert.ok(!st.lanes[path[4]], "för tidigt"); st = endTurn(endTurn(st, 0).state, 1).state; }
assert.equal(st.lanes[path[4]], 1);
const left = st.units.find(u => u.id === 900);
assert.ok(left && !left.work, "arbetaren står kvar");
assert.deepEqual(looseCities(st, 0), []);
assert.equal(tradeProblem(st, st.cities[0], st.cities[1]), null);
const v = playerView(st, 0), other = playerView(st, 1);
assert.deepEqual([v.map.lanes[path[4]], v.loose.length], [1, 0]);
for (const i of Object.keys(other.map.lanes)) assert.ok(other.map.terrain[i] != null, "bara utforskade rutor");
// första sjövägen i ett spel som inte har några
let first = startLane({ ...st, lanes: undefined, units: [w(path[4])], currentSeat: 0 }, 0, 900).state;
for (let k = 0; k < ROAD_ROUNDS; k++) first = endTurn(endTurn(first, 0).state, 1).state;
assert.deepEqual(first.lanes, lanes(4));
console.log("sjövägar OK");
