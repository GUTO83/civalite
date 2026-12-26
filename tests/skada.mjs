// Regelversion 115 (Gustafs beslut 2026-12-26): en skillnad i styrka märks tydligare i skadan; version 114 räknar som förut, med roten
import assert from "node:assert/strict";
import { createGame, UNIT_TYPES, RULES_VERSION } from "../src/shared/game.js";
import { applyAttack, predictAttack, predictWall, expectedDamage, BASE_DAMAGE } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ${b}`), old = { rulesVersion: 114 }, now = { rulesVersion: 115 };
assert.ok(RULES_VERSION >= 115);
for (const w of [old, now]) { const e = expectedDamage(4, 4, w); near(e.toDefender, BASE_DAMAGE); near(e.toAttacker, BASE_DAMAGE); }   // lika styrka: som förut
near(expectedDamage(8, 4, old).toDefender, 3 * Math.sqrt(2));
near(expectedDamage(8, 4, now).toDefender, 3 * 2 ** 0.75);
near(expectedDamage(8, 4, now).toAttacker, 3 / 2 ** 0.75);

// anfallet i WR75, runda 68: spjutman mot krigare med koppar i skog. Rutan och anfallet räknar lika, i båda versionerna
const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 }), grid = gridOf(base.map);
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: 2, hp: UNIT_TYPES[type].maxHp, ...more });
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map((t, i) => (i === at ? "forest" : "field")), rivers: {}, resources: {} }, techs: [["bronzeworking"], ["bronzeworking"]],
  relations: { "0-1": "war" }, met: [[1], [0]], cities: [], currentSeat: 0, units: [u(1, "spearman", 0, beside), u(2, "warrior", 1, at, { gear: { copper: { ready: true } } })] };
const looks = [old, now].map(w => {
  const s = { ...flat, ...w }, p = predictAttack(s, s.units[0], q, r), N = 4000;
  let given = 0, taken = 0;
  for (let k = 0; k < N; k++) { const e = applyAttack({ ...s, combats: k * 7 }, 0, 1, q, r).event.payload; given += e.toDefender; taken += e.toAttacker; }
  near(given / N, p.expected.toDefender, 0.08); near(taken / N, p.expected.toAttacker, 0.08);
  return p.expected;
});
assert.ok(looks[1].toDefender < looks[0].toDefender && looks[1].toAttacker > looks[0].toAttacker);
// murar följer samma regel
const wall = w => { const s = { ...flat, ...w, units: [u(1, "archer", 0, beside)], cities: [{ id: 900, owner: 1, name: "Mål", q, r, size: 3, buildings: ["stonewall"], territory: [at] }] }, p = predictWall(s, s.units[0], q, r); return expectedDamage(p.attacker.strength, p.defender.strength, s).toDefender; };
assert.ok(wall(now) < wall(old));
// regelversion 116: skotten räknas med roten igen, i rutan, i anfallet och mot murar; närstrid är som i 115
{
  near(expectedDamage(2, 4, { rulesVersion: 116 }, true).toDefender, 3 * Math.sqrt(0.5)); near(expectedDamage(2, 4, now, true).toDefender, 3 * 0.5 ** 0.75); near(expectedDamage(8, 4, { rulesVersion: 116 }).toDefender, 3 * 2 ** 0.75);
  const shot = v => { const s = { ...flat, rulesVersion: v, units: [u(1, "archer", 0, beside), u(2, "warrior", 1, at)] }, p = predictAttack(s, s.units[0], q, r, true), N = 4000; let sum = 0;
    for (let k = 0; k < N; k++) sum += applyAttack({ ...s, combats: k * 7 }, 0, 1, q, r, true).event.payload.toDefender;
    assert.ok(p.ranged); near(sum / N, p.expected.toDefender, 0.08); return p.expected.toDefender; };
  near(shot(116), shot(114)); assert.ok(shot(115) < shot(116));
}
console.log({ bad: 0 });
