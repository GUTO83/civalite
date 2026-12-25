// Murbräckan (regelversion 100, Gustafs beslut 2026-12-25): anfaller bara murar, med dubbel skada; försvararen slår tillbaka
import assert from "node:assert/strict";
import { createGame, foundCity, setCityBuild, endTurn, applyMove, reachableTiles, UNIT_TYPES, unitMoveCost, fortifyProblem, isFortified, onlyRests, pillageProblem, enemyOccupied, fights, cityUnits } from "../src/shared/game.js";
import { applyAttack, attackProblem, attackTargets, predictAttack, predictWall } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
import { unlocksText } from "../src/client/researchwindow.js";

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 }), grid = gridOf(base.map), T = ["earlytools", "woodworking", "bronzeworking", "masonry", "siege"];
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, techs: [T, T], relations: { "0-1": "war" }, met: [[1], [0]] };
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, far = grid.neighbors(at)[3].j;
const town = { id: 900, owner: 1, name: "Mål", ...grid.coord(at), size: 3, buildings: ["stonewall"], territory: [at] };
const u = (id, type, owner, i, more = {}) => ({ id, type, owner, ...grid.coord(i), mp: UNIT_TYPES[type].moves, hp: UNIT_TYPES[type].maxHp, ...more });
const game = ({ city = {}, guard = null, attacker = "ram", rules = 100, extra = [] } = {}) => ({ ...flat, rulesVersion: rules, currentSeat: 0, cities: [{ ...town, ...city }],
  units: [u(1, attacker, 0, beside), ...(guard ? [u(2, guard, 1, at)] : []), ...extra] });
const { q, r } = grid.coord(at), wallHpOf = s => s.cities[0].wallHp;

// skadan: ungefär dubbelt mot spjutmannens, och ringmuren faller på 4 anfall, pallisaden på 2
const ramWall = predictWall(game(), game().units[0], q, r), spearWall = predictWall(game({ attacker: "spearman" }), game({ attacker: "spearman" }).units[0], q, r);
assert.deepEqual([ramWall.damage, spearWall.damage], [[5, 7], [2, 4]]);
for (const [building, max] of [["stonewall", 4], ["palisade", 2]]) {
  let s = game({ city: { buildings: [building] } }), n = 0;
  while (wallHpOf(s) !== 0 && n < 9) { s = applyAttack({ ...s, units: s.units.map(x => ({ ...x, mp: 2 })) }, 0, 1, q, r).state; n++; }
  assert.ok(Math.abs(n - max) <= 1, `${building}: ${n} anfall`);
  assert.equal(s.units[0].hp, 15);   // ingen försvarare: ingen skada
  assert.deepEqual([s.units[0].q, s.units[0].r, s.pendingCapture], [grid.coord(beside).q, grid.coord(beside).r, undefined]);   // går inte in
  // muren nere: varken anfall eller in i boningen, tom eller med försvarare
  s = { ...s, units: s.units.map(x => ({ ...x, mp: 2 })) };
  assert.ok(attackProblem(s, s.units[0], q, r));
  assert.ok(!reachableTiles(s, s.units[0]).has(at));
  assert.throws(() => applyMove(s, 0, 1, q, r, "take"));
  assert.match(attackProblem({ ...s, units: [...s.units, u(2, "warrior", 1, at)] }, s.units[0], q, r), /bara anfalla murar/);
}
// försvararen: slår tillbaka men tar ingen skada
{ const s = game({ guard: "spearman" }), p = predictAttack(s, s.units[0], q, r), { state, event } = applyAttack(s, 0, 1, q, r);
  assert.ok(p.siege && p.toDefender.join() === "0,0" && p.toAttacker[0] > 0 && p.defenderFalls === 0);
  assert.equal(state.units.find(x => x.id === 2).hp, 10);
  assert.ok(state.units[0].hp < 15 && event.payload.toDefender === 0 && event.payload.wall.damage >= 5);
  const low = applyAttack({ ...s, units: s.units.map(x => (x.id === 1 ? { ...x, hp: 1 } : x)) }, 0, 1, q, r);
  assert.ok(low.event.payload.attackerDied && !low.state.units.some(x => x.id === 1)); }
// inget annat än murar
{ const s = game({ extra: [u(3, "warrior", 1, grid.neighbors(beside).map(n => n.j).find(j => j !== at && j !== undefined))] });
  assert.deepEqual([...attackTargets(s, s.units[0])], [at]); }
{ const s = game({ city: { buildings: [] }, guard: "warrior" }); assert.equal(attackTargets(s, s.units[0]).size, 0); }
// varken hot, förskansning, plundring eller kanot; andra kan anfalla den
{ const s = game(), ram = s.units[0];
  assert.ok(!fights(ram) && onlyRests(ram) && !isFortified({ ...ram, fortify: "done" }) && !fortifyProblem(ram, s) && pillageProblem(s, ram));
  assert.ok(!enemyOccupied(s, 1).has(beside));
  const wet = { ...s, map: { ...s.map, terrain: s.map.terrain.map(() => "coast") }, techs: [[...T, "canoebuilding"], T] };
  assert.equal(unitMoveCost(wet, ram, far), null);
  assert.ok(unitMoveCost(wet, u(9, "warrior", 0, beside), far) != null);
  // som arbetare och bosättare: förstörs när den anfalls ensam, men en stridande enhet på samma ruta försvarar den
  const foe = { ...s, currentSeat: 1, units: [ram, u(2, "warrior", 1, at)] }, c = grid.coord(beside);
  assert.ok(!applyAttack(foe, 1, 2, c.q, c.r).state.units.some(x => x.type === "ram"));
  const guarded = applyAttack({ ...foe, units: [...foe.units, u(3, "spearman", 0, beside)] }, 1, 2, c.q, c.r);
  assert.ok(guarded.event.payload.defender.type === "spearman" && guarded.state.units.some(x => x.type === "ram"));
  // delar ruta med en stridande enhet men inte med en annan civil, och båda kan anfalla muren därifrån
  const near = grid.neighbors(beside).map(n => n.j).find(j => j !== undefined && j !== at), step = type => reachableTiles({ ...s, units: [{ ...ram, ...grid.coord(near) }, u(4, type, 0, beside)] }, { ...ram, ...grid.coord(near) }).get(beside);
  for (const t of ["warrior", "spearman"]) assert.ok(step(t) && !step(t).swap, t);
  for (const t of ["worker", "settler", "ram"]) assert.ok(!step(t) || step(t).swap, t);   // bara platsbyte, inte samma ruta
  const both = { ...s, units: [ram, u(4, "spearman", 0, beside)] };
  assert.deepEqual([[...attackTargets(both, both.units[0])], [...attackTargets(both, both.units[1])]], [[at], [at]]); }
// bygga: Belägring och 1 trä, som tas i anspråk; finns inte i version 99
{ const forest = grid.neighbors(at)[1].j, own = { ...town, owner: 0, buildings: [], territory: [at, forest], capital: true };
  const wood = (rules, has = true) => ({ ...flat, rulesVersion: rules, currentSeat: 0, units: [], cities: [own], map: { ...flat.map, terrain: flat.map.terrain.map((t, i) => (i === forest ? "forest" : t)) }, improvements: has ? { [forest]: "wood" } : {}, improvedFor: has ? { [forest]: 900 } : {} });
  assert.throws(() => setCityBuild(wood(100, false), 0, 900, "ram"), /trä/);
  assert.throws(() => setCityBuild(wood(99), 0, 900, "ram"));
  assert.throws(() => setCityBuild({ ...wood(100), techs: [T.slice(0, 4), T] }, 0, 900, "ram"), /Belägring/);
  let s = setCityBuild(wood(100), 0, 900, "ram").state;
  s = { ...s, cities: s.cities.map(c => ({ ...c, production: 100 })) };
  s = endTurn(endTurn(s, 0).state, 1).state;
  assert.deepEqual(cityUnits(s.units, own).map(x => [x.type, x.uses?.resource]), [["ram", "wood"]]); }
assert.deepEqual([unlocksText("siege", 100), unlocksText("siege", 99)], ["Murbräcka", ""]);
console.log("murbräcka: OK");
