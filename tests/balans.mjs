// Balanseringen av landenheterna (regelversion 107, Gustafs beslut 2026-12-25): spjutmannen 5 i styrka och 24 i kostnad, krigarens bonus mot
// spjutmän bara till fots, inget +1 på bågskyttens skott i tidiga antiken, och decimalen i skadan avgörs av slumpen. Version 106: som förut.
import assert from "node:assert/strict";
import { createGame, buildCost, buildTurnsLeft, unitStrength, unitRangedStrength, setCityBuild, endTurn, UNIT_TYPES, BUILDABLE } from "../src/shared/game.js";
import { applyAttack, predictAttack, predictWall, damageOdds } from "../src/shared/combat.js";
import { TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";
import { unitAbilities } from "../src/client/unitinfo.js";

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 }), grid = gridOf(base.map);
const T = Object.keys(TECHS).filter(t => ["stone", "ancient"].includes(TECHS[t].era ?? "stone"));
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, techs: [T, T], relations: { "0-1": "war" }, met: [[1], [0]], cities: [], currentSeat: 0 };
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: 2, hp: UNIT_TYPES[type].maxHp, ...more });
const game = (rulesVersion, a, d, more = {}) => ({ ...flat, rulesVersion, units: [u(1, a, 0, beside, more), u(2, d, 1, at)] });
const look = (...x) => { const s = game(...x); return predictAttack(s, s.units[0], q, r); };
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ${b}`), horse = { gear: { horse: { ready: true } } };

// styrka och kostnad
const st = (rules, type) => { const s = game(rules, type, "warrior"); return [unitStrength(s.units[0], s), UNIT_TYPES[type].rangedStrength ? unitRangedStrength(s.units[0], s) : null, buildCost(type, rules)]; };
assert.deepEqual([st(106, "spearman"), st(107, "spearman")], [[4, null, 32], [5, null, 24]]);
assert.deepEqual([st(106, "archer"), st(107, "archer")], [[2, 3, 28], [2, 2, 28]]);
for (const t of BUILDABLE.filter(t => t !== "spearman")) assert.equal(buildCost(t, 107), buildCost(t, 106), t);
// spjutmannen blir klar på 24 i version 107 men inte i 106
for (const [rules, done] of [[107, true], [106, false]]) {
  const town = o => ({ id: 900 + o, owner: o, name: "B", ...grid.coord(grid.index(3 + o * 9, 3)), size: 1, food: 0, production: o ? 0 : 23, build: o ? null : "spearman", territory: [grid.index(3 + o * 9, 3)] });
  let s = { ...flat, rulesVersion: rules, units: [], cities: [town(0), town(1)] };
  assert.equal(buildTurnsLeft(s.map, s.cities[0], 1, null, null, rules) === 1, done);
  s = endTurn(endTurn(s, 0).state, 1).state;
  assert.equal(s.units.some(x => x.type === "spearman"), done, `v${rules}`);
}
// krigarens bonus: till häst bara i 106
const bonus = p => p.attacker.bonuses.some(b => b.name === "Mot spjutman");
assert.deepEqual([bonus(look(107, "warrior", "spearman")), bonus(look(107, "warrior", "spearman", horse)), bonus(look(106, "warrior", "spearman", horse))], [true, false, true]);
assert.ok(unitAbilities("warrior", 107).some(t => /till fots/.test(t)) && !unitAbilities("warrior", 106).some(t => /till fots/.test(t)));

// decimalen: medelskadan blir den väntade, sannolikheterna blir 1, och 106 avrundar som förut
for (const x of [0.4, 2, 2.6, 3.46, 7.99]) { const odds = damageOdds(x, 107); near(odds.reduce((s, o) => s + o.p, 0), 1); if (x >= 1) near(odds.reduce((s, o) => s + o.p * o.damage, 0), x); }
assert.deepEqual(damageOdds(2.6, 106).map(o => o.damage), [2, 3, 4]);
assert.deepEqual(damageOdds(2.6, 107).map(o => [o.damage, +o.p.toFixed(2)]), [[1, 0.08], [2, 0.36], [3, 0.44], [4, 0.12]]);
assert.equal(damageOdds(0.3, 107, 1)[0].damage, 1);   // muren tar alltid minst 1
// anfallen följer beskedet i rutan: medel och chansen att falla, i båda versionerna; murbräckan mot en mur också
const N = 4000, play = (s, k) => applyAttack({ ...s, combats: k * 7 }, 0, 1, q, r).event.payload;
for (const rules of [106, 107]) for (const [a, d, hp] of [["warrior", "spearman", 3], ["spearman", "warrior", 4], ["archer", "spearman", 2]]) {
  const s = game(rules, a, d); s.units[1].hp = hp; const p = predictAttack(s, s.units[0], q, r); let sum = 0, falls = 0;
  for (let k = 0; k < N; k++) { const e = play(s, k); sum += e.toAttacker; falls += !!e.defenderDied; assert.ok(e.toAttacker >= p.toAttacker[0] && e.toAttacker <= p.toAttacker[1]); }
  near(sum / N, p.outcomes.reduce((x, o) => x + o.p * o.toAttacker, 0), 0.06); near(falls / N, p.defenderFalls, 0.04);
}
{ const s = { ...game(107, "ram", "warrior"), cities: [{ id: 900, owner: 1, name: "Mål", q, r, size: 3, buildings: ["stonewall"], territory: [at] }] }, w = predictWall(s, s.units[0], q, r), seen = new Set();
  for (let k = 0; k < N; k++) seen.add(play(s, k).wall.damage);
  assert.deepEqual([Math.min(...seen), Math.max(...seen)], w.damage); }
console.log({ bad: 0 });
