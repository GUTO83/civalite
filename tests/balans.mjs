// Balanseringen av landenheterna (Gustafs beslut 2026-12-25): spjutmannen 5 i styrka och 24 i kostnad, krigarens bonus mot
// spjutmän bara till fots, inget +1 på bågskyttens skott i tidiga antiken, och decimalen i skadan avgörs av slumpen.
import assert from "node:assert/strict";
import { createGame, buildCost, buildTurnsLeft, unitStrength, unitRangedStrength, endTurn, UNIT_TYPES } from "../src/shared/game.js";
import { applyAttack, predictAttack, predictWall, damageOdds } from "../src/shared/combat.js";
import { TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";
import { unitAbilities } from "../src/client/unitinfo.js";

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 }), grid = gridOf(base.map);
const T = Object.keys(TECHS).filter(t => ["stone", "ancient"].includes(TECHS[t].era ?? "stone"));
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, techs: [T, T], relations: { "0-1": "war" }, met: [[1], [0]], cities: [], currentSeat: 0 };
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: 2, hp: UNIT_TYPES[type].maxHp, ...more });
const game = (a, d, more = {}) => ({ ...flat, units: [u(1, a, 0, beside, more), u(2, d, 1, at)] });
const look = (...x) => { const s = game(...x); return predictAttack(s, s.units[0], q, r); };
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ${b}`), horse = { gear: { horse: { ready: true } } };

// styrka och kostnad
const st = type => { const s = game(type, "warrior"); return [unitStrength(s.units[0], s), UNIT_TYPES[type].rangedStrength ? unitRangedStrength(s.units[0], s) : null, buildCost(type)]; };
assert.deepEqual([st("spearman"), st("archer")], [[5, null, 30], [2, 2, 28]]);
// spjutmannen blir klar på 30 (regelversion 116; före den 24, tests/priser.mjs)
{
  const town = o => ({ id: 900 + o, owner: o, name: "B", ...grid.coord(grid.index(3 + o * 9, 3)), size: 1, food: 0, production: o ? 0 : 29, build: o ? null : "spearman", territory: [grid.index(3 + o * 9, 3)] });
  let s = { ...flat, units: [], cities: [town(0), town(1)] };
  assert.equal(buildTurnsLeft(s.map, s.cities[0], 1, null, null), 1);
  s = endTurn(endTurn(s, 0).state, 1).state;
  assert.ok(s.units.some(x => x.type === "spearman"));
}
// krigarens bonus: inte till häst
const bonus = p => p.attacker.bonuses.some(b => b.name === "Mot spjutman");
assert.deepEqual([bonus(look("warrior", "spearman")), bonus(look("warrior", "spearman", horse))], [true, false]);
assert.ok(unitAbilities("warrior").some(t => /till fots/.test(t)));

// decimalen: medelskadan blir den väntade, och sannolikheterna blir 1
for (const x of [0.4, 2, 2.6, 3.46, 7.99]) { const odds = damageOdds(x); near(odds.reduce((s, o) => s + o.p, 0), 1); if (x >= 1) near(odds.reduce((s, o) => s + o.p * o.damage, 0), x); }
assert.deepEqual(damageOdds(2.6).map(o => [o.damage, +o.p.toFixed(2)]), [[1, 0.08], [2, 0.36], [3, 0.44], [4, 0.12]]);
assert.equal(damageOdds(0.3, 1)[0].damage, 1);   // muren tar alltid minst 1
// anfallen följer beskedet i rutan: medel och chansen att falla; murbräckan mot en mur också
const N = 4000, play = (s, k) => applyAttack({ ...s, combats: k * 7 }, 0, 1, q, r).event.payload;
for (const [a, d, hp] of [["warrior", "spearman", 3], ["spearman", "warrior", 4], ["archer", "spearman", 2]]) {
  const s = game(a, d); s.units[1].hp = hp; const p = predictAttack(s, s.units[0], q, r); let sum = 0, falls = 0;
  for (let k = 0; k < N; k++) { const e = play(s, k); sum += e.toAttacker; falls += !!e.defenderDied; assert.ok(e.toAttacker >= p.toAttacker[0] && e.toAttacker <= p.toAttacker[1]); }
  near(sum / N, p.outcomes.reduce((x, o) => x + o.p * o.toAttacker, 0), 0.06); near(falls / N, p.defenderFalls, 0.04);
}
{ const s = { ...game("ram", "warrior"), cities: [{ id: 900, owner: 1, name: "Mål", q, r, size: 3, buildings: ["stonewall"], territory: [at] }] }, w = predictWall(s, s.units[0], q, r), seen = new Set();
  for (let k = 0; k < N; k++) seen.add(play(s, k).wall.damage);
  assert.deepEqual([Math.min(...seen), Math.max(...seen)], w.damage); }
console.log({ bad: 0 });
