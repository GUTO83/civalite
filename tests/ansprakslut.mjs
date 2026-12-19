// När det som håller en resurs försvinner blir anspråket ledigt direkt (Gustafs önskemål 2026-12-18): enheter som upplöses,
// stupar eller går under, utrustning, murar som ersätts, fästningar och broar som förstörs, byggen och arbeten som avbryts.
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, cityTerritory, cityResourceBalance, cityClaims, disbandUnit, cancelWork, setCityBuild, captureCity } from "../src/shared/game.js";
import { applyAttack, attackProblem } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
import { isPassable } from "../src/shared/terrain.js";

let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 8100 });
delete st.amountSalt;
const grid = gridOf(st.map);
st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
const c0 = st.cities[0], id = c0.id, home = { city: id };
const center = grid.index(c0.q, c0.r), T = st.map.terrain;
const land = cityTerritory(st.map, c0).filter(i => i !== center && isPassable(T[i]));
const [a] = land;
const b = land.find(i => grid.neighbors(a).some(n => n.j === i));
assert.ok(b != null);
const at = i => grid.coord(i);
const used = (s, r) => cityResourceBalance(s, s.cities.find(c => c.id === id), s.techs[0])[r]?.used ?? 0;
const unit = (over = {}) => ({ id: 700, owner: 0, type: "warrior", ...at(a), mp: 2, hp: 10, home: id, ...over });
const base = (units, over = {}, city = {}) => ({ ...st, techs: st.techs.map(t => [...t, "woodworking", "flintknapping", "masonry"]), units,
  cities: st.cities.map(c => ({ ...c, ...city })), relations: { "0-1": "war" }, met: [[1], [0]], ...over });
const foe = over => ({ id: 800, owner: 1, type: "warrior", ...at(b), mp: 2, hp: 10, ...over });

// utrustad figur och galär: upplöses
let s = base([unit({ gear: { flintaxe: { ...home, ready: true } } }), unit({ id: 701, type: "galley", uses: { ...home, resource: "wood" } })]);
assert.deepEqual([used(s, "flint"), used(s, "wood")], [1, 1]);
s = disbandUnit(disbandUnit(s, 0, 700).state, 0, 701).state;
assert.deepEqual([used(s, "flint"), used(s, "wood"), cityClaims(s, s.cities[0]).length], [0, 0, 0]);
// stupar i strid, både som försvarare och som anfallare
s = { ...base([unit({ hp: 1, gear: { flintaxe: { ...home, ready: true } } }), foe()]), currentSeat: 1 };
assert.equal(attackProblem(s, s.units[1], at(a).q, at(a).r), null);
s = applyAttack(s, 1, 800, at(a).q, at(a).r).state;
assert.ok(!s.units.some(u => u.id === 700));
assert.equal(used(s, "flint"), 0);
s = base([unit({ hp: 1, gear: { flintaxe: { ...home, ready: true } } }), foe({ type: "spearman" })]);
s = applyAttack(s, 0, 700, at(b).q, at(b).r).state;
assert.ok(!s.units.some(u => u.id === 700));
assert.equal(used(s, "flint"), 0);
// fästning och bro som bränns: lediga när förstörelsen är klar (rutan får en flod, så att vägen räknas som en bro)
st = { ...st, map: { ...st.map, rivers: { ...st.map.rivers, [a]: [0] } } };
for (const [kind, key] of [["fort", "forts"], ["bridge", "bridges"]]) {
  s = { ...base([foe({ ...at(a), raze: { kind, tile: a } }), unit({ ...at(center) })], { [key]: { [a]: { owner: 0, ...home } }, roads: { [a]: 1 } }), currentSeat: 0 };
  assert.equal(used(s, "wood"), 1);
  s = endTurn(s, 0).state;
  assert.ok(!s[key]?.[a], `${kind} förstörs`);
  assert.equal(used(s, "wood"), 0);
}
// arbete: avbryts, och arbetaren upplöses
const work = { fort: true, tile: a, rounds: 2, ...home };
s = base([unit({ type: "worker", work })]);
assert.equal(used(s, "wood"), 1);
assert.equal(used(cancelWork(s, 0, 700).state, "wood"), 0);
assert.equal(used(disbandUnit(s, 0, 700).state, "wood"), 0);
// bygge som avbryts
s = base([unit()], {}, { build: "palisade", buildClaim: "wood" });
assert.equal(used(s, "wood"), 1);
assert.equal(used(setCityBuild(s, 0, id, null).state, "wood"), 0);
// stenmuren ersätter pallisaden: trät blir ledigt och stenen tas
const tile = land.find(i => i !== a && i !== b);
s = { ...base([unit({ ...at(center) })], { improvements: { [tile]: "stone" }, improvedFor: {}, map: { ...st.map, resources: { ...st.map.resources, [tile]: "stone" } } },
  { buildings: ["palisade"], build: "stonewall", buildClaim: "stone", production: 500 }), currentSeat: 1 };
s = endTurn(s, 1).state;
assert.deepEqual(s.cities[0].buildings, ["stonewall"]);
assert.deepEqual([used(s, "wood"), used(s, "stone")], [0, 1]);
console.log("anspråk upphör: ok");
