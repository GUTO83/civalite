// Pallisad och ringmur med hälsa (Gustafs beslut 2026-12-19, regelversion 60): 10 och 20 i hälsa, styrka 3/4 och 4; de stänger ute
// andra, tar anfallet utan att anfallaren skadas, och repareras i boningens produktion men inte turen efter ett anfall.
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, setCityBuild, applyMove, reachableTiles, playerView, replayFor, relationBetween, attackRelationRisks, buildTurnsLeft,
  wallHp, wallMax, wallStands, wallStrength, repairOf, cityResourceBalance, buildExists, unitHp, BUILDINGS, REPAIRS } from "../src/shared/game.js";
import { applyAttack, attackProblem, attackTargets, predictWall, predictAttack, defenseBonus } from "../src/shared/combat.js";
import { TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";

assert.deepEqual([BUILDINGS.palisade.name, BUILDINGS.palisade.hp, BUILDINGS.stonewall.name, BUILDINGS.stonewall.hp], ["Träpallisad", 10, "Ringmur", 20]);
let base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
for (const s of [0, 1]) base = foundCity({ ...base, currentSeat: s }, s, base.units.find(u => u.owner === s && u.type === "settler").id).state;
const grid = gridOf(base.map);
const town = base.cities.find(c => c.owner === 1), other = base.cities.find(c => c.owner === 0), center = grid.index(town.q, town.r);
const around = grid.neighbors(center).map(n => n.j), T = base.map.terrain.map((t, i) => (i === center || around.includes(i) ? "field" : t));
base = { ...base, currentSeat: 0, map: { ...base.map, terrain: T, rivers: {}, resources: {} }, improvements: {}, relations: { "0-1": "war" }, met: [[1], [0]],
  explored: base.explored.map(() => T.map((_, i) => i)) };
const unit = (id, owner, type, i, more = {}) => ({ id, owner, type, ...grid.coord(i), mp: 2, hp: 10, ...more });
const game = ({ wall = "palisade", units = [], rules = 60, city = {}, techs = base.techs, ...more } = {}) => ({ ...base, rulesVersion: rules, techs, units,
  cities: [other, { ...town, size: 3, store: 10, buildings: wall ? [wall] : [], ...city }], ...more });
const c = st => st.cities.find(x => x.id === town.id), me = unit(900, 0, "warrior", around[0]);
const hit = (st, id = 900) => applyAttack(st, 0, id, town.q, town.r);
const fresh = st => ({ ...st, currentSeat: 0, units: st.units.map(u => (u.owner === 0 ? { ...u, mp: 2 } : u)) });

// en tom boning med mur: går inte att gå in i, men att anfalla; utan mur och i version 59 som förut
assert.ok(!reachableTiles(game({ units: [me] }), me).has(center));
assert.ok(attackTargets(game({ units: [me] }), me).has(center));
assert.throws(() => applyMove(game({ units: [me] }), 0, 900, town.q, town.r, "take"));
for (const st of [game({ units: [me], wall: null }), game({ units: [me], rules: 59 })]) {
  assert.equal(reachableTiles(st, me).get(center)?.capture, true);
  assert.equal(attackProblem(st, me, town.q, town.r), "Det finns ingen fiende där");
}
// ägaren själv går in och ut
const own = unit(901, 1, "warrior", around[1]);
assert.ok(reachableTiles({ ...game({ units: [own] }), currentSeat: 1 }, own).has(center));

// styrkan: pallisad 3 i stenåldern och 4 från antiken, ringmur 4
const ancient = [base.techs[0], Object.keys(TECHS)];
assert.deepEqual([["palisade", base.techs], ["palisade", ancient], ["stonewall", base.techs], ["stonewall", ancient]]
  .map(([wall, techs]) => { const st = game({ wall, techs }), v = playerView(st, 0); assert.equal(wallStrength(v, v.cities.find(x => x.id === town.id)), wallStrength(st, c(st))); return wallStrength(st, c(st)); }), [3, 4, 4, 4]);

// anfallet: bara muren tar skada, försvararen innanför inte, och ingen går in förrän den är nedslagen
for (const [wall, max] of [["palisade", 10], ["stonewall", 20]]) for (const type of ["warrior", "archer"]) {
  const guard = unit(902, 1, "warrior", center), worker = unit(903, 1, "worker", center);
  let st = game({ wall, units: [unit(900, 0, type, around[0], { hp: 7 }), guard, worker] }), blows = 0;
  assert.deepEqual([wallHp(c(st)), wallMax(c(st))], [max, max]);
  while (wallStands(st, c(st))) {
    const before = wallHp(c(st)), p = predictWall(st, st.units[0], town.q, town.r), out = hit(st), w = out.event.payload.wall;
    assert.equal(w.damage, before - wallHp(c(out.state)));
    assert.ok(w.damage >= 1 && (w.damage <= p.damage[1]) && (w.damage >= p.damage[0] || w.hp === 0));
    assert.deepEqual(out.state.units.map(unitHp), [7, 10, unitHp(worker)]);
    assert.deepEqual([out.state.units[0].q, out.state.units[0].r, out.state.units[0].mp], [me.q, me.r, 0]);
    assert.equal(out.state.pendingCapture, undefined);
    st = fresh(out.state); blows++;
    assert.ok(blows < 40);
  }
  assert.ok(blows >= max / 5, `${wall} föll på ${blows}`);
  // nedslagen: försvararen går att anfalla och får inget skydd av muren
  assert.equal(predictWall(st, st.units[0], town.q, town.r), null);
  assert.ok(predictAttack(st, st.units[0], town.q, town.r).military);
  assert.ok(hit(st).event.payload.defender);
  assert.equal(defenseBonus(guard, st.map, st.cities, null, 60), 0);
  // och en tom boning går att gå in i
  const empty = { ...st, units: [me] };
  const taken = applyMove(empty, 0, 900, town.q, town.r, "take").state;
  assert.equal(c(taken).owner, 0);
  assert.ok(!c(taken).wallHit && wallHp(c(taken)) === 0);
}
// version 59: muren ger +50 % och försvararen slåss som förut
{ const st = game({ rules: 59, units: [me, unit(902, 1, "warrior", center)] }), out = hit(st);
  assert.ok(out.event.payload.defender && !out.event.payload.wall && c(out.state).wallHp === undefined);
  assert.equal(defenseBonus(st.units[1], st.map, st.cities, null, 59), 0.5); }
// kulle hjälper muren, och ett anfall i fred blir krig och meddelas
{ const hill = game({ units: [me] }); hill.map = { ...hill.map, terrain: T.map((t, i) => (i === center ? "hill" : t)) };
  assert.equal(predictWall(hill, me, town.q, town.r).defender.strength, 3 * 1.25);
  const calm = game({ units: [me], relations: { "0-1": "neutral" } });
  assert.deepEqual(attackRelationRisks(calm, 0, town.q, town.r, () => "neutral").map(r => r.to), ["war"]);
  const out = hit(calm), shown = replayFor([{ ...out.event, id: 1 }], 1);
  assert.equal(relationBetween(out.state, 0, 1), "war");
  assert.deepEqual(shown.map(e => e.type), ["attacked", "attack"]);
  assert.equal(shown[1].wall.hp, wallHp(c(out.state)));
  assert.equal(playerView(out.state, 0).cities.find(x => x.id === town.id).wallHp, wallHp(c(out.state))); }

// reparation
{
  const next = st => endTurn(st, st.currentSeat).state;
  const techs = base.techs.map(t => [...t, "woodworking"]);
  let st = hit(game({ units: [me], techs })).state;
  const build = `repair_palisade`;
  assert.equal(repairOf(c(st)), build);
  assert.equal(REPAIRS[build].cost, BUILDINGS.palisade.cost);
  st = next(st);   // ägarens tur: nyss anfallen
  assert.equal(st.currentSeat, 1);
  assert.throws(() => setCityBuild(st, 1, town.id, build), /nyss anfallits/);
  const left = wallHp(c(st));
  st = next(next(st));   // inget nytt anfall: ägarens nästa tur
  assert.ok(!c(st).wallHit);
  const balance = JSON.stringify(cityResourceBalance(st, c(st), st.techs[1]));
  st = setCityBuild(st, 1, town.id, build).state;
  assert.equal(JSON.stringify(cityResourceBalance(st, c(st), st.techs[1])), balance);   // ingen ny resurs, även om ingen är ledig
  assert.equal(c(st).buildClaim, undefined);
  const rounds = buildTurnsLeft(st.map, c(st), 1, null, {}, 60);
  // anfalls muren igen står reparationen still en runda och börjar sedan om där den var
  let again = next(st);
  again = hit(fresh(again)).state;
  const worse = wallHp(c(again)), stock = c(again).production;
  assert.ok(worse < left);
  again = next(again);
  assert.deepEqual([c(again).production, c(again).build], [stock, build]);
  again = next(next(again));
  assert.ok(c(again).production > stock || wallHp(c(again)) === 10);
  // ostörd: hel på så många rundor som det står
  let k = 0;
  while (c(st).build === build) { assert.equal(wallHp(c(st)), left); st = next(next(st)); k++; assert.ok(k < 60); }
  assert.equal(k, rounds);
  assert.deepEqual([wallHp(c(st)), c(st).wallHp, c(st).buildings], [10, undefined, ["palisade"]]);
  assert.throws(() => setCityBuild(st, 1, town.id, build), /ingen skadad mur/);
  // en ny ringmur ersätter den skadade pallisaden och är hel
  const swap = { ...game({ techs: techs.map(t => [...t, "masonry"]), city: { wallHp: 3, build: "stonewall", production: 999, buildClaim: "stone" } }), currentSeat: 0,
    improvements: { [around[2]]: "stone" }, improvedFor: { [around[2]]: town.id } };
  swap.map = { ...swap.map, resources: { [around[2]]: "stone" } };
  const done = c(next(swap));
  assert.deepEqual([done.buildings, wallHp(done), done.wallHp], [["stonewall"], 20, undefined]);
}
assert.ok(!buildExists("repair_palisade", { rulesVersion: 59 }));
assert.throws(() => setCityBuild({ ...game({ rules: 59, city: { wallHp: 3 } }), currentSeat: 1 }, 1, town.id, "repair_palisade"));
console.log("murar: OK");
