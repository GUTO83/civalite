// Hopliten (Gustafs beslut 2026-12-25, regelversion 110): en grekisk spjutman med färdiga kopparvapen har +1 i styrka till och heter hoplit
import assert from "node:assert/strict";
import { createGame, UNIT_TYPES, unitStrength, isHoplite, unitName, theUnit, theUnitCap, playerView, replayFor, endTurn } from "../src/shared/game.js";
import { applyAttack, predictAttack, attackProblem } from "../src/shared/combat.js";
import { applyMove } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
import { unitStats } from "../src/client/unitinfo.js";

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150, civs: ["greece", "rome"] }), grid = gridOf(base.map);
const all = base.map.terrain.map((_, i) => i);
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, relations: { "0-1": "war" }, met: [[1], [0]], cities: [], currentSeat: 0, explored: [all, all] };
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const copper = ready => ({ gear: { copper: { city: 1, ready } } });
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: 2, hp: UNIT_TYPES[type].maxHp, ...more });
const game = (rulesVersion, units) => ({ ...flat, rulesVersion, units });
const greek = u(1, "spearman", 0, beside, copper(true)), roman = u(2, "spearman", 1, at, copper(true));

// styrkan: 7 mot andras 6; i version 109 lika
const now = game(110, [greek, roman]), old = game(109, [greek, roman]);
assert.deepEqual([unitStrength(greek, now), unitStrength(roman, now), unitStrength(greek, old)], [7, 6, 6]);
assert.deepEqual([predictAttack(now, greek, q, r).attacker.base, predictAttack(now, greek, q, r).defender.base, predictAttack(old, greek, q, r).attacker.base], [7, 6, 6]);
// inte förrän kopparn är klar, inte utan koppar, och bara spjutmannen
for (const x of [u(1, "spearman", 0, beside, copper(false)), u(1, "spearman", 0, beside), u(1, "warrior", 0, beside, copper(true))]) assert.ok(!isHoplite(x, now));
assert.equal(unitStrength(u(1, "spearman", 0, beside), now), 5);
// utan civilisationer (äldre spel)
assert.ok(!isHoplite(greek, { ...now, civs: undefined }));

// namnet
assert.deepEqual([unitName(greek, now), theUnit(greek, now), theUnitCap(greek, now), unitName(greek, old), theUnit(roman, now), unitName("hoplite")],
  ["Hoplit", "hopliten", "Hopliten", "Spjutman", "spjutmannen", "Hoplit"]);
assert.match(attackProblem(now, { ...greek, mp: 0 }, q, r), /^Hopliten har inga/);
assert.match(attackProblem(old, { ...greek, mp: 0 }, q, r), /^Spjutmannen har inga/);

// motståndaren ser hopliten i sin vy, med samma styrka
const seen = playerView(now, 1).units.find(x => x.id === 1), pv = playerView(now, 1);
assert.ok(isHoplite(seen, pv) && unitStrength(seen, pv) === 7);
// rutan om enheten
assert.ok(unitStats(greek, now).some(([n, v]) => n === "Egen enhet" && v === "Grekland") && !unitStats(greek, old).some(([n]) => n === "Egen enhet"));

// händelserna: märket finns även när hopliten fallit, och bara i version 110
for (const [st, mark] of [[now, true], [old, undefined]]) {
  const hit = applyAttack(st, 0, 1, q, r).event;
  assert.equal(hit.payload.attacker.hoplite, mark);
  assert.equal(hit.payload.defender.hoplite, undefined);
  const ev = replayFor([{ id: 1, ...hit }], 1).find(e => e.type === "attack");
  assert.equal(ev.attacker.hoplite, mark);
  const free = grid.neighbors(beside).map(n => n.j).find(j => j !== at), to = grid.coord(free);
  assert.equal(applyMove(st, 0, 1, to.q, to.r).event.payload.unit.hoplite, mark);
}
// öknen tar hälsa: beskedet nämner hopliten
const dry = { ...now, map: { ...now.map, terrain: now.map.terrain.map(() => "desert") } };
const end = endTurn(dry, 0).event;
assert.equal(replayFor([{ id: 1, ...end }], 0).find(e => e.type === "desert").unit.hoplite, true);
console.log("hoplit: OK");
