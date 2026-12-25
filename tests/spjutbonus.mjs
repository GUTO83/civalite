// Krigaren får +25 % mot spjutmän (Gustafs beslut 2026-12-25): i alla strider från regelversion 106, i 105 bara när den anfaller
import assert from "node:assert/strict";
import { createGame, UNIT_TYPES } from "../src/shared/game.js";
import { applyAttack, predictAttack } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
import { unitAbilities } from "../src/client/unitinfo.js";

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 }), grid = gridOf(base.map);
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, relations: { "0-1": "war" }, met: [[1], [0]], cities: [], currentSeat: 0 };
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: 2, hp: UNIT_TYPES[type].maxHp, ...more });
const game = (rulesVersion, attacker, defender, more) => ({ ...flat, rulesVersion, units: [u(1, attacker, 0, beside, more), u(2, defender, 1, at)] });
const look = (...a) => { const s = game(...a); return predictAttack(s, s.units[0], q, r); };
const names = side => side.bonuses.map(b => `${b.name} ${b.value}`), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);

const now = look(105, "warrior", "spearman"), old = look(104, "warrior", "spearman");
near(now.attacker.strength, old.attacker.strength * 1.25);
near(now.defender.strength, old.defender.strength);
assert.deepEqual([names(now.attacker), names(old.attacker)], [["Mot spjutman 0.25"], []]);
// bara krigaren, bara mot spjutmän och bara i anfall
for (const [a, d] of [["spearman", "warrior"], ["warrior", "warrior"], ["spearman", "spearman"], ["warrior", "archer"]]) {
  const x = look(105, a, d), y = look(104, a, d);
  near(x.attacker.strength, y.attacker.strength); near(x.defender.strength, y.defender.strength);
}
// försvar: från version 106
{ const x = look(106, "spearman", "warrior"), y = look(105, "spearman", "warrior");
  near(x.defender.strength, y.defender.strength * 1.25); near(x.attacker.strength, y.attacker.strength);   // öppet fält: inga andra bonusar
  assert.deepEqual([names(x.defender), names(y.defender)], [["Mot spjutman 0.25"], []]);
  near(look(106, "warrior", "spearman").attacker.strength, now.attacker.strength);
  near(look(106, "warrior", "warrior").defender.strength, look(105, "warrior", "warrior").defender.strength); }
// till häst: läggs ihop med öppen mark, och spjutmannen har kvar sitt mot häst
const horse = { gear: { horse: { ready: true } } };
assert.deepEqual(names(look(105, "warrior", "spearman", horse).attacker), ["Mot spjutman 0.25", "Till häst på öppen mark 0.25"]);
assert.ok(names(look(105, "warrior", "spearman", horse).defender).includes("Mot häst 0.5"));
// anfallet räknar som beskedet: medelskadan över många anfall
const mean = rules => { let sum = 0; for (let k = 0; k < 400; k++) sum += applyAttack({ ...game(rules, "warrior", "spearman"), turn: k, decoSalt: k * 7919 }, 0, 1, q, r).event.payload.toDefender; return sum / 400; };
// försvaret i själva anfallet: summan över olika hälsa, eftersom skadan avrundas
{ const hurt = rules => Array.from({ length: 9 }, (_, k) => { let sum = 0;
    for (let n = 0; n < 60; n++) { const s = game(rules, "spearman", "warrior"); s.units[1].hp = k + 2;
      sum += applyAttack({ ...s, turn: n, decoSalt: n * 7919 }, 0, 1, q, r).event.payload.toAttacker; } return sum; }).reduce((a, b) => a + b, 0);
  assert.ok(hurt(106) > hurt(105), "krigaren slår hårdare tillbaka"); }
const [m105, m104] = [mean(105), mean(104)];
assert.ok(Math.abs(m105 - Math.round(now.expected.toDefender)) < 0.3 && Math.abs(m104 - Math.round(old.expected.toDefender)) < 0.3, `${m105} ${m104}`);
assert.ok(unitAbilities("warrior", 105).some(t => /spjutman/.test(t)) && !unitAbilities("warrior", 104).some(t => /spjutman/.test(t)) && unitAbilities("warrior", 106).some(t => /i strid mot spjutmän/.test(t)));
console.log({ bad: 0, skada: [m104, m105], vantad: [old.expected, now.expected].map(e => [e.toDefender, e.toAttacker].map(x => +x.toFixed(2))) });
