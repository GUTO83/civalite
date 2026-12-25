// Fästningar med hälsa (regelversion 101, Gustafs beslut 2026-12-25): som pallisaden och ringmuren i en boning; en arbetare lagar dem
import assert from "node:assert/strict";
import { createGame, endTurn, reachableTiles, UNIT_TYPES, fortWall, wallHp, wallMax, wallStrength, startRepair, repairProblem, cancelWork, fortProblem,
  startFort, destroyFort, playerView, attackRelationRisks, relationBetween, FORT_ROUNDS } from "../src/shared/game.js";
import { applyAttack, attackProblem, predictWall, predictAttack, wallAt } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 }), grid = gridOf(base.map), T = ["earlytools", "woodworking", "bronzeworking", "masonry", "siege"];
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, techs: [T, T], relations: { "0-1": "war" }, met: [[1], [0]],
  explored: base.explored.map(() => [...base.map.terrain.keys()]) };
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: UNIT_TYPES[type].moves, hp: UNIT_TYPES[type].maxHp, ...more });
const game = ({ fort = {}, units = [], attacker = "warrior", rules = 101 } = {}) => ({ ...flat, rulesVersion: rules, currentSeat: 0, cities: [],
  forts: { [at]: { owner: 1, city: 7, ...fort } }, units: [u(1, attacker, 0, beside), ...units] });
const again = s => ({ ...s, currentSeat: 0, units: s.units.map(x => (x.owner === 0 ? { ...x, mp: 2, hp: UNIT_TYPES[x.type].maxHp } : x)) });
const hp = s => wallHp(fortWall(s, at));

// samma hälsa och styrka som murarna
for (const [kind, max, era, strength] of [["wood", 10, "stone", 3], ["wood", 10, "ancient", 4], ["stone", 20, "stone", 4], ["stone", 20, "ancient", 4]]) {
  const w = fortWall(game({ fort: { kind } }), at);
  assert.deepEqual([wallHp(w), wallMax(w), wallStrength({ ...game(), eras: [era, era] }, w)], [max, max, strength]);
}
// tom fästning: stänger ute, anfalls utan skada på anfallaren, och går att gå in i när den är nedslagen (som då inte skyddar)
for (const kind of ["wood", "stone"]) {
  let s = game({ fort: { kind } }), n = 0;
  assert.ok(!reachableTiles(s, s.units[0]).has(at));
  assert.equal(attackRelationRisks({ ...s, relations: {} }, 0, q, r, () => "neutral").length, 1);
  const out = applyAttack({ ...s, relations: {} }, 0, 1, q, r);
  assert.equal(relationBetween(out.state, 0, 1), "hostile");
  assert.equal(out.event.payload.wall.fort, at);
  while (hp(s) > 0 && n < 40) { s = again(applyAttack(s, 0, 1, q, r).state); n++; assert.equal(s.units[0].q, grid.coord(beside).q); }
  assert.ok(n > 1 && hp(s) === 0 && attackProblem(s, s.units[0], q, r) && reachableTiles(s, s.units[0]).has(at));
  assert.equal(wallAt(u(9, "warrior", 1, at), s.map, [], s.forts), null);
  assert.equal(playerView(s, 0).map.forts[at].hp, 0);
  assert.equal(playerView(s, 0).map.forts[at].hit, undefined);
}
// murbräckan anfaller den; med försvarare träffas båda, +50 % så länge den står, och civila innanför klarar sig
{ const ram = game({ attacker: "ram", fort: { kind: "stone" } }); assert.deepEqual(predictWall(ram, ram.units[0], q, r).damage, [5, 7]);
  const s = game({ units: [u(2, "warrior", 1, at), u(3, "worker", 1, at)] }), p = predictAttack(s, s.units[0], q, r);
  assert.ok(p.defender.bonuses.some(b => b.name === "Träfästning" && b.value === 0.5));
  const a = applyAttack(s, 0, 1, q, r);
  assert.ok(hp(a.state) < 10 && a.event.payload.toDefender > 0 && a.state.units.some(x => x.id === 3));
  const fell = applyAttack({ ...s, units: s.units.map(x => (x.id === 2 ? { ...x, hp: 1 } : x)) }, 0, 1, q, r);
  assert.ok(fell.event.payload.defenderDied && !fell.event.payload.moved && fell.state.units.some(x => x.id === 3));
  // faller både försvararen och fästningen går anfallaren in
  const both = applyAttack({ ...s, forts: { [at]: { owner: 1, city: 7, hp: 1 } }, units: s.units.filter(x => x.id !== 3).map(x => (x.id === 2 ? { ...x, hp: 1 } : x)) }, 0, 1, q, r);
  assert.ok(both.event.payload.moved); }
// reparationen: står still rundan efter anfallet, sedan steg för steg; från grunden FORT_ROUNDS rundor; arbetaren står kvar
for (const [kind, max] of [["wood", 10], ["stone", 20]]) {
  let s = game({ fort: { kind, hp: 0 }, units: [u(3, "worker", 1, at)] });
  s = { ...s, currentSeat: 1, units: s.units.map(x => ({ ...x, mp: 2 })) };
  assert.ok(repairProblem({ ...s, forts: { [at]: { ...s.forts[at], hit: true } } }, s.units[1]));
  assert.ok(fortProblem({ ...s, forts: { [at]: { ...s.forts[at], hit: true } } }, s.units[1], T, kind === "wood" ? "stone" : "wood").includes("nyss anfallits"));
  s = startRepair(s, 1, 3).state;
  assert.equal(s.units[1].work.left, FORT_ROUNDS);
  assert.throws(() => startRepair(s, 1, 3));
  const seen = [];
  for (let k = 0; k < FORT_ROUNDS; k++) { s = endTurn(endTurn(s, 1).state, 0).state; seen.push(hp(s)); }
  assert.deepEqual(seen, kind === "wood" ? [4, 8, 10] : [7, 14, 20]);
  const w = s.units.find(x => x.id === 3);
  assert.ok(w && !w.work && s.forts[at].hp === undefined && s.forts[at].city === 7 && hp(s) === max);
  assert.equal(repairProblem(s, w), "Fästningen är hel");
}
// anfallen under reparationen: står still en runda, sedan vidare; det lagade finns kvar när arbetet avbryts
{ let s = game({ fort: { kind: "stone", hp: 5 }, units: [u(3, "worker", 1, at)] });
  s = endTurn(startRepair({ ...s, currentSeat: 1 }, 1, 3).state, 1).state;
  s = applyAttack(again(s), 0, 1, q, r).state;
  const low = hp(s); assert.ok(low < 5 && s.forts[at].hit);
  s = endTurn(s, 0).state; assert.equal(hp(s), low); assert.ok(s.units.find(x => x.id === 3).work.repair);
  s = endTurn(s, 1).state; assert.ok(!s.forts[at].hit);
  s = endTurn(s, 0).state; assert.equal(hp(s), low + 7);
  s = cancelWork(s, 1, 3).state; assert.equal(hp(s), low + 7);
  // någon annans fästning går inte att laga, men en nedslagen går att bränna
  assert.ok(repairProblem(s, u(8, "worker", 0, at)));
  const ruin = game({ fort: { hp: 0 } }), inside = { ...ruin, units: [{ ...ruin.units[0], q, r }] };
  assert.equal(endTurn(endTurn(destroyFort(inside, 0, 1).state, 0).state, 1).state.forts?.[at], undefined); }
// version 100: ingen hälsa; vem som helst kan gå in, och en tom fästning går inte att anfalla
{ const s = game({ rules: 100 });
  assert.equal(fortWall(s, at), null);
  assert.ok(reachableTiles(s, s.units[0]).has(at) && attackProblem(s, s.units[0], q, r) && repairProblem(s, u(3, "worker", 1, at)));
  const a = applyAttack({ ...s, units: [...s.units, u(2, "warrior", 1, at)] }, 0, 1, q, r);
  assert.ok(!a.event.payload.wall && a.state.forts[at].hit === undefined && a.state.forts[at].hp === undefined); }
console.log("fästningshälsa ok");
