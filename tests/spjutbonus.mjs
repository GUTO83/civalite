// Krigaren får +50 % mot spjutmän (Gustafs beslut 2026-12-26; före regelversion 113: +25 %): i alla strider, men bara till fots
import assert from "node:assert/strict";
import { createGame, UNIT_TYPES } from "../src/shared/game.js";
import { applyAttack, predictAttack } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
import { unitAbilities } from "../src/client/unitinfo.js";

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 }), grid = gridOf(base.map);
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, relations: { "0-1": "war" }, met: [[1], [0]], cities: [], currentSeat: 0 };
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: 2, hp: UNIT_TYPES[type].maxHp, ...more });
const game = (attacker, defender, more) => ({ ...flat, units: [u(1, attacker, 0, beside, more), u(2, defender, 1, at)] });
const look = (...a) => { const s = game(...a); return predictAttack(s, s.units[0], q, r); };
const names = side => side.bonuses.map(b => `${b.name} ${b.value}`), near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ${b}`);

// i anfall och i försvar
const now = look("warrior", "spearman"), back = look("spearman", "warrior");
near(now.attacker.strength, now.attacker.base * 1.5);
near(back.defender.strength, back.defender.base * 1.5);
assert.deepEqual([names(now.attacker), names(now.defender), names(back.attacker), names(back.defender)], [["Mot spjutman 0.5"], [], [], ["Mot spjutman 0.5"]]);
// regelversion 112: +25 %, i beskedet och i anfallet
{
  const old = { ...game("warrior", "spearman"), rulesVersion: 112 }, p = predictAttack(old, old.units[0], q, r);
  near(p.attacker.strength, p.attacker.base * 1.25);
  assert.deepEqual(names(p.attacker), ["Mot spjutman 0.25"]);
  let sum = 0;
  for (let k = 0; k < 2000; k++) sum += applyAttack({ ...old, combats: k * 7 }, 0, 1, q, r).event.payload.toDefender;
  near(sum / 2000, p.expected.toDefender, 0.1);
}
assert.ok(unitAbilities("warrior").some(t => t.startsWith("Får +50 % i strid mot spjutmän")));
// bara krigaren och bara mot spjutmän
for (const [a, d] of [["warrior", "warrior"], ["spearman", "spearman"], ["warrior", "archer"]]) for (const side of ["attacker", "defender"]) assert.deepEqual(names(look(a, d)[side]), []);
// till häst: ingen bonus mot spjutmannen, som har sin mot häst
const horse = { gear: { horse: { ready: true } } };
assert.deepEqual(names(look("warrior", "spearman", horse).attacker), ["Till häst på öppen mark 0.25"]);
assert.ok(names(look("warrior", "spearman", horse).defender).includes("Mot häst 0.5"));
// anfallet räknar som beskedet: medelskadan åt båda hållen över många anfall
const mean = (a, d, key) => { let sum = 0; for (let k = 0; k < 2000; k++) sum += applyAttack({ ...game(a, d), combats: k * 7 }, 0, 1, q, r).event.payload[key]; return sum / 2000; };
near(mean("warrior", "spearman", "toDefender"), now.expected.toDefender, 0.1);
near(mean("spearman", "warrior", "toAttacker"), back.expected.toAttacker, 0.1);
assert.ok(unitAbilities("warrior").some(t => /i strid mot spjutmän, till fots/.test(t)));
console.log({ bad: 0 });
