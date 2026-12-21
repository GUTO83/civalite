// Pallisad och ringmur med hälsa (Gustafs beslut 2026-12-19, regelversion 60): 10 och 20 i hälsa, styrka 3/4 och 4; de stänger ute
// andra, anfalls samtidigt som försvararen utan att skada anfallaren, och repareras i boningens produktion men inte turen efter ett anfall.
import assert from "node:assert/strict";
import { cityYields, createGame, foundCity, endTurn, setCityBuild, applyMove, reachableTiles, playerView, replayFor, relationBetween, attackRelationRisks, buildTurnsLeft,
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

// ingen försvarare: bara muren tar skada, anfallaren inte, civila klarar sig, och ingen går in förrän den är nedslagen
for (const [wall, max] of [["palisade", 10], ["stonewall", 20]]) for (const type of ["warrior", "archer"]) {
  const worker = unit(903, 1, "worker", center);
  let st = game({ wall, units: [unit(900, 0, type, around[0], { hp: 7 }), worker] }), blows = 0;
  assert.deepEqual([wallHp(c(st)), wallMax(c(st))], [max, max]);
  while (wallStands(st, c(st))) {
    const before = wallHp(c(st)), p = predictWall(st, st.units[0], town.q, town.r), out = hit(st), w = out.event.payload.wall;
    assert.equal(w.damage, before - wallHp(c(out.state)));
    assert.ok(w.damage >= 1 && w.damage <= p.damage[1] && (w.damage >= p.damage[0] || w.hp === 0));
    assert.equal(unitHp(out.state.units[0]), 7);
    assert.equal(out.state.units.length, 2);
    assert.deepEqual([out.state.units[0].q, out.state.units[0].r, out.state.units[0].mp], [me.q, me.r, 0]);
    assert.equal(out.state.pendingCapture, undefined);
    st = fresh(out.state); blows++;
    assert.ok(blows < 40);
  }
  assert.ok(blows >= max / 5, `${wall} föll på ${blows}`);
  assert.equal(predictWall(st, st.units[0], town.q, town.r), null);
  // en tom boning med nedslagen mur går att gå in i
  const taken = applyMove({ ...st, units: [me] }, 0, 900, town.q, town.r, "take").state;
  assert.equal(c(taken).owner, 0);
  assert.ok(!c(taken).wallHit && wallHp(c(taken)) === 0);
}
// med försvarare: muren och försvararen anfalls var för sig i samma anfall (Gustafs beslut 2026-12-19)
for (const type of ["warrior", "archer"]) {
  const guard = unit(902, 1, "warrior", center), worker = unit(903, 1, "worker", center), mine = unit(900, 0, type, around[0]);
  const st = game({ units: [mine, guard, worker] }), out = hit(st), p = out.event.payload, foe = out.state.units.find(u => u.id === 902);
  assert.ok(p.wall.damage >= 1 && p.toDefender >= 1);
  assert.deepEqual([wallHp(c(out.state)), unitHp(foe)], [10 - p.wall.damage, 10 - p.toDefender]);
  // anfallaren skadas av försvararen i närstrid, aldrig av muren
  assert.equal(unitHp(out.state.units[0]), 10 - p.toAttacker);
  assert.equal(p.toAttacker > 0, type === "warrior");
  // muren skyddar (+50 %) så länge den har hälsa, sedan inte; striden mot försvararen räknas som i version 59
  assert.equal(defenseBonus(guard, st.map, st.cities, null, 60), 0.5);
  assert.deepEqual([p.toDefender, p.toAttacker], (x => [x.toDefender, x.toAttacker])(hit({ ...st, rulesVersion: 59 }).event.payload));
  const down = game({ units: [mine, guard, worker], city: { wallHp: 0 } });
  assert.equal(defenseBonus(guard, down.map, down.cities, null, 60), 0);
  assert.equal(hit(down).event.payload.wall, undefined);
  assert.ok(predictAttack(down, mine, town.q, town.r).expected.toDefender > predictAttack(st, mine, town.q, town.r).expected.toDefender);
  // försvararen faller men muren står: ingen går in och den civila klarar sig
  const weak = hit(game({ units: [mine, { ...guard, hp: 1 }, worker] }));
  assert.deepEqual([weak.event.payload.defenderDied, weak.event.payload.moved, weak.state.pendingCapture], [true, false, undefined]);
  assert.deepEqual(weak.state.units.map(u => u.id), [900, 903]);
  // båda faller i samma anfall: i närstrid går figuren in och väljer, som förut
  const both = hit(game({ units: [mine, { ...guard, hp: 1 }], city: { wallHp: 1 } }));
  assert.deepEqual([both.event.payload.wall.hp, both.event.payload.moved, !!both.state.pendingCapture], [0, type === "warrior", type === "warrior"]);
  // muren faller men inte försvararen
  const open = hit(game({ units: [mine, guard], city: { wallHp: 1 } }));
  assert.deepEqual([open.event.payload.wall.hp, open.event.payload.moved, open.event.payload.defenderDied], [0, false, false]);
  // den anfallna får veta båda skadorna
  const seen = replayFor([{ ...out.event, id: 1 }], 1).find(e => e.type === "attack");
  assert.deepEqual([seen.yourDamage, seen.wall.damage], [p.toDefender, p.wall.damage]);
}
// en anfallare som faller har ändå skadat muren
{ const out = hit(game({ units: [unit(900, 0, "warrior", around[0], { hp: 1 }), unit(902, 1, "warrior", center)] }));
  assert.ok(out.event.payload.attackerDied && wallHp(c(out.state)) < 10 && !out.state.units.some(u => u.id === 900)); }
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
// regelversion 62 (Gustafs beslut 2026-12-19): muren lagas drag för drag, dragets andel av hela byggkostnaden gånger full hälsa
for (const [wall, start] of [["palisade", 0], ["palisade", 4], ["stonewall", 3]]) {
  const build = `repair_${wall}`, { cost, hp: max } = BUILDINGS[wall], next = st => endTurn(st, st.currentSeat).state;
  let st = { ...game({ wall, rules: 62, city: { wallHp: start, production: 0, size: 1, territory: [center, ...around] } }), currentSeat: 1 };
  st.map = { ...st.map, terrain: st.map.terrain.map((t, i) => (i === around[2] ? "hill" : t)) };
  st = setCityBuild(st, 1, town.id, build).state;
  const rounds = buildTurnsLeft(st.map, c(st), 1, null, {}, 62);
  let spent = 0, k = 0;
  while (c(st).build === build) {
    const before = wallHp(c(st)), per = cityYields(st.map, c(st), 1, {}, null, 62).production;   // boningen kan växa under tiden
    st = next(next(st)); k++; spent += per;
    assert.ok(k < 80);
    const want = Math.min(max, start + Math.floor(spent / cost * max + 1e-9));
    assert.equal(wallHp(c(st)), want, `${wall}: drag ${k}`);
    if (per >= cost / max) assert.ok(wallHp(c(st)) > before);
    if (wallHp(c(st)) > 0) assert.ok(wallStands(st, c(st)));   // skyddar igen så fort den har hälsa
  }
  assert.ok(k <= rounds && k >= rounds - 4, `${k} drag, ${rounds} väntade`);
  assert.deepEqual([wallHp(c(st)), c(st).wallHp, c(st).production, c(st).build], [max, undefined, 0, null]);
}
// byter man bygge mitt i är den lagade hälsan kvar, och efter ett anfall står reparationen still
{ const at = more => ({ ...game({ rules: 62, techs: base.techs.map(t => [...t, "earlytools"]), city: { wallHp: 5, build: "repair_palisade", production: 2, ...more } }) });
  const hurt = c(endTurn(at({ wallHit: true }), 0).state);
  assert.deepEqual([hurt.wallHp, hurt.production, hurt.build], [5, 2, "repair_palisade"]);
  assert.equal(c(setCityBuild({ ...at({}), currentSeat: 1 }, 1, town.id, "toolshed").state).wallHp, 5);
  // version 61: hälsan först när allt är betalt
  assert.equal(c(endTurn({ ...at({}), rulesVersion: 61 }, 0).state).wallHp, 5); }
assert.ok(!buildExists("repair_palisade", { rulesVersion: 59 }));
assert.throws(() => setCityBuild({ ...game({ rules: 59, city: { wallHp: 3 } }), currentSeat: 1 }, 1, town.id, "repair_palisade"));
// regelversion 69 (Gustafs beslut 2026-12-20): även ett anfall mot en boning med nedslagen mur hindrar reparation och en ny mur
{
  const next = st => endTurn(st, st.currentSeat).state, guard = unit(902, 1, "warrior", center), bow = unit(900, 0, "archer", around[0]);
  const techs = base.techs.map(t => [...t, "woodworking", "masonry"]), stone = { improvements: { [around[2]]: "stone" }, improvedFor: { [around[2]]: town.id } };
  const at = (rules, city = {}, wall = "palisade") => { const st = game({ rules, wall, units: [bow, guard], techs, city: { wallHp: 0, ...city }, ...stone });
    return { ...st, map: { ...st.map, resources: { [around[2]]: "stone" } } }; };
  const set = (st, build) => () => setCityBuild(st, 1, town.id, build);
  const was = hit(at(69));
  assert.equal(was.event.payload.wall, undefined);   // muren låg redan nere
  let st = next(was.state);
  assert.equal(c(st).wallHit, true);
  for (const build of ["repair_palisade", "stonewall"]) assert.throws(set(st, build), /nyss anfallits/);
  assert.doesNotThrow(set(st, "warrior"));
  st = next(next(st));   // inget nytt anfall: nästa tur går båda
  for (const build of ["repair_palisade", "stonewall"]) assert.doesNotThrow(set(st, build));
  // en mur som står men anfallits hindrar också en ny mur; utan anfall går båda
  const standing = next(hit(at(69, { wallHp: undefined })).state);
  for (const build of ["repair_palisade", "stonewall"]) assert.throws(set(standing, build), /nyss anfallits/);
  for (const build of ["repair_palisade", "stonewall"]) assert.doesNotThrow(set({ ...at(69), currentSeat: 1 }, build));
  // version 68: som förut
  const old = next(hit(at(68)).state);
  for (const build of ["repair_palisade", "stonewall"]) assert.doesNotThrow(set(old, build));
  // ett pågående murbygge står still en runda, även om det redan är betalt, och blir sedan klart
  const going = next(hit(at(69, { build: "stonewall", buildClaim: "stone", production: 39 })).state);
  assert.deepEqual([c(going).build, c(going).production, c(going).buildings], ["stonewall", 39, ["palisade"]]);
  assert.deepEqual([c(next(next(going))).build, c(next(next(going))).buildings], [null, ["stonewall"]]);
  assert.deepEqual(c(next(hit(at(68, { build: "stonewall", buildClaim: "stone", production: 39 })).state)).buildings, ["stonewall"]);
  // en boning som aldrig haft någon mur märks inte
  assert.equal(c(hit(at(69, { wallHp: undefined }, null)).state).wallHit, undefined);
}
// regelversion 75 (Gustafs beslut 2026-12-21): utan mur går det inte heller att börja bygga en efter ett anfall
{
  const next = st => endTurn(st, st.currentSeat).state, guard = unit(902, 1, "warrior", center), bow = unit(900, 0, "archer", around[0]);
  const techs = base.techs.map(t => [...t, "woodworking", "masonry"]), stone = { improvements: { [around[2]]: "stone" }, improvedFor: { [around[2]]: town.id } };
  const at = rules => { const st = game({ rules, wall: null, units: [bow, guard], techs, ...stone }); return { ...st, map: { ...st.map, resources: { [around[2]]: "stone" } } }; };
  const set = (st, build) => () => setCityBuild(st, 1, town.id, build);
  let st = next(hit(at(75)).state);
  assert.equal(c(st).wallHit, true);
  for (const build of ["palisade", "stonewall"]) assert.throws(set(st, build), /nyss anfallits/);
  assert.doesNotThrow(set(st, "warrior"));
  st = next(next(st));
  assert.doesNotThrow(set(st, "stonewall"));   // (trä har boningen inte ledigt, så pallisaden prövas bara före)
  assert.doesNotThrow(set(next(hit(at(74)).state), "stonewall"));
}
console.log("murar: OK");
