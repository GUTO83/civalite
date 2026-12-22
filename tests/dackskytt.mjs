// Bågskytt på galärens däck (Gustafs beslut 2026-12-22, regelversion 84): galären skjuter på upp till två rutors håll med bågskyttens
// styrka; mot en enhet på vattnet på rutan bredvid väljer man mellan att skjuta och närstrid med galärens egen styrka
import assert from "node:assert/strict";
import { createGame, unitStrength, unitRangedStrength, unitHp } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
import { applyAttack, attackProblem, attackTargets, predictAttack, predictWall, deckChoice } from "../src/shared/combat.js";

const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 11 });
const g = gridOf(st0.map), mid = g.index(8, 6), at = g.coord(mid);
const ring1 = g.neighbors(mid).map(n => n.j), ring2 = [...new Set(ring1.flatMap(j => g.neighbors(j).map(n => n.j)))].filter(j => j !== mid && !ring1.includes(j));
const near = ring1[0], nearLand = ring1[3], far = ring2.find(j => g.neighbors(j).some(n => n.j === near) && !g.neighbors(j).some(n => n.j === nearLand));
const farLand = ring2.find(j => g.neighbors(j).some(n => n.j === nearLand) && !g.neighbors(j).some(n => n.j === near));
const terrain = st0.map.terrain.map(() => "coast");
terrain[nearLand] = "field"; terrain[farLand] = "field";
const map = { ...st0.map, terrain, rivers: {} };
const foe = (type, i, over = {}) => ({ id: 50, owner: 1, type, ...g.coord(i), mp: 2, hp: 10, ...over });
const game = (enemy, { v = 84, cargo = "archer", hp = 10, gear, cities = [], mp = 3 } = {}) => ({ ...st0, map, rulesVersion: v, currentSeat: 0, cities,
  relations: { "0-1": "war" }, forts: {}, units: [{ id: 1, owner: 0, type: "galley", ...at, mp, hp: 10 },
    ...(cargo ? [{ id: 2, owner: 0, type: cargo, ...at, mp: 2, hp, aboard: 1, ...(gear ? { gear } : {}) }] : []), ...(enemy ? [enemy] : [])] });
const can = (st, i) => attackProblem(st, st.units[0], ...Object.values(g.coord(i))) === null;
const predict = (st, i) => { const { q, r } = g.coord(i); return predictAttack(st, st.units[0], q, r); };
const attack = (st, i) => { const { q, r } = g.coord(i); return applyAttack(st, 0, 1, q, r); };

// räckvidden: två rutor med en bågskytt ombord, annars en
for (const type of ["galley", "warrior"]) assert.ok(can(game(foe(type, far)), far), `${type} två rutor bort`);
assert.ok(can(game(foe("warrior", farLand)), farLand), "på land två rutor bort");
assert.ok(!can(game(foe("galley", far), { cargo: null }), far), "utan last");
assert.ok(!can(game(foe("galley", far), { cargo: "warrior" }), far), "med krigare");
assert.ok(!can(game(foe("galley", far), { v: 83 }), far), "version 83");
assert.ok(!can(game(foe("galley", far), { mp: 0 }), far), "utan förflyttning");
assert.ok(!can(game(foe("worker", far)), far), "civila");
const all = attackTargets(game(foe("galley", far)), game(foe("galley", far)).units[0]);
assert.deepEqual([...all], [far]);

// två rutor bort: bågskyttens distansstyrka och hälsa, inget avdrag för vattnet, ingen skada tillbaka
{
  const st = game(foe("galley", far)), p = predict(st, far), archer = st.units[1];
  assert.ok(p.ranged && p.unharmed && p.fighter.type === "archer");
  assert.equal(p.attacker.base, unitRangedStrength(archer, st));
  assert.equal(p.attacker.strength, unitRangedStrength(archer, st));
  assert.ok(predict(game(foe("galley", far), { hp: 4 }), far).attacker.strength < p.attacker.strength, "skadad bågskytt skjuter sämre");
  const horse = { horse: { ready: true } };
  assert.equal(predict(game(foe("warrior", farLand), { gear: horse }), farLand).attacker.bonuses.length, 0, "ingen ryttarbonus ombord");
  const { state, event } = attack(st, far), ship = state.units.find(u => u.id === 1), deck = state.units.find(u => u.id === 2);
  assert.equal(unitHp(ship), 10); assert.equal(unitHp(deck), 10);
  assert.ok(ship.mp === 0 && deck.mp === 0 && deck.aboard === 1, "båda har gjort sitt");
  assert.ok(event.payload.ranged && event.payload.shooter === "archer" && !event.payload.moved);
  assert.equal(10 - unitHp(state.units.find(u => u.id === 50)), event.payload.toDefender);
}
// faller målet på håll står galären kvar
{
  const { state, event } = attack(game(foe("warrior", far, { hp: 1 })), far);
  assert.ok(event.payload.defenderDied && g.index(state.units[0].q, state.units[0].r) === mid);
}
// rutan bredvid, på vattnet: galärens egen styrka, närstrid, precis som i version 83
for (const type of ["galley", "warrior"]) {
  const st = game(foe(type, near)), p = predict(st, near), old = predict(game(foe(type, near), { v: 83 }), near);
  assert.ok(!p.ranged && p.fighter.type === "galley" && p.attacker.base === unitStrength(st.units[0], st), `${type} bredvid`);
  assert.deepEqual(p.expected, old.expected);
  assert.ok(!attack(st, near).event.payload.ranged);
}
// samma mål, men spelaren väljer att bågskytten skjuter
for (const type of ["galley", "warrior"]) {
  const st = game(foe(type, near)), { q, r } = g.coord(near), p = predictAttack(st, st.units[0], q, r, true);
  assert.deepEqual(deckChoice(st, st.units[0], q, r), { melee: true, shoot: true });
  assert.ok(p.ranged && p.unharmed && p.fighter.type === "archer" && p.attacker.base === unitRangedStrength(st.units[1], st));
  const { state, event } = applyAttack(st, 0, 1, q, r, true);
  assert.ok(event.payload.ranged && event.payload.shooter === "archer" && unitHp(state.units[0]) === 10 && !event.payload.moved);
}
// inget val: två rutor bort, på land, utan bågskytt eller i version 83; shoot utan bågskytt ändrar inget
for (const [st, i] of [[game(foe("galley", far)), far], [game(foe("warrior", nearLand)), nearLand], [game(foe("galley", near), { cargo: "warrior" }), near], [game(foe("galley", near), { v: 83 }), near]])
  assert.equal(deckChoice(st, st.units[0], ...Object.values(g.coord(i))), null);
{ const st = game(foe("galley", near), { cargo: "warrior" }), { q, r } = g.coord(near); assert.ok(!applyAttack(st, 0, 1, q, r, true).event.payload.ranged, "utan bågskytt"); }
// civila i en båt bredvid: bara galären kan
{ const st = game(foe("worker", near)), { q, r } = g.coord(near); assert.deepEqual(deckChoice(st, st.units[0], q, r), { melee: true, shoot: false }); }
// rutan bredvid, på land: galären kan inte gå dit, så bågskytten skjuter
assert.ok(predict(game(foe("warrior", nearLand)), nearLand).fighter.type === "archer" && can(game(foe("warrior", nearLand)), nearLand));
assert.ok(!can(game(foe("warrior", nearLand), { v: 83 }), nearLand), "v83: galären når inte land");
// en boning med mur: bågskytten skjuter på muren
{
  const cities = [{ id: 9, owner: 1, name: "X", ...g.coord(farLand), size: 1, territory: [farLand], buildings: ["palisade"] }], st = game(null, { cities }), { q, r } = g.coord(farLand);
  const w = predictWall(st, st.units[0], q, r);
  assert.ok(w.ranged && w.attacker.unit.type === "archer" && w.attacker.base === unitRangedStrength(st.units[1], st));
  const { event } = attack(st, farLand);
  assert.ok(event.payload.ranged && event.payload.wall.damage >= w.damage[0] && event.payload.wall.damage <= w.damage[1]);
}
console.log("bågskytt på däck: OK");
