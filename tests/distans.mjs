// Distansanfall: bågskytten skjuter utan att själv ta skada, går inte in på rutan, når 2 rutor med fri
// sikt men bara 1 över kulle/skog/berg, dödar civila utan försvarare (regelversion 86), försvarar sig med närstridsstyrkan,
// kräver Jakt för att byggas, och förhandsbeskedet stämmer.
import { createGame, setCityBuild, UNIT_TYPES } from "../src/shared/game.js";
import { applyAttack, attackProblem, attackTargets, combatStrength, predictAttack } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";

let checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };

let games = 0;
for (let g = 0; g < 20; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 900 + g });
  const grid = gridOf(base.map);
  // tre rutor i rad (a – b – c) långt från kanten; gör dem till fält utan flod
  let line = null;
  for (let a = 0; a < grid.count && !line; a++) for (let d = 0; d < 6 && !line; d++) {
    const b = grid.neighbors(a)[d]?.j, c = b === undefined ? undefined : grid.neighbors(b)[d]?.j;
    if (b !== undefined && c !== undefined && grid.dist(grid.coord(a), grid.coord(c)) === 2) line = [a, b, c, d];
  }
  if (!line) continue;
  games++;
  const [a, b, c, d] = line;
  const terrain = [...base.map.terrain]; for (const i of [a, b, c]) terrain[i] = "field";
  const rivers = { ...base.map.rivers }; for (const i of [a, b, c]) delete rivers[i];
  const map = { ...base.map, terrain, rivers };
  const archer = { id: 1, owner: 0, type: "archer", ...grid.coord(a), mp: 2, hp: 10 };
  const enemy = { id: 2, owner: 1, type: "warrior", ...grid.coord(c), mp: 2, hp: 10 };
  let state = { ...base, map, cities: [], currentSeat: 0, units: [archer, enemy] };

  // två rutor bort med fri sikt: går; skjuter, tar ingen skada, står kvar
  ok(attackProblem(state, archer, enemy.q, enemy.r) === null, "skjuter 2 rutor med fri sikt");
  ok(attackTargets(state, archer).has(c), "målet syns som röd ruta");
  const res = applyAttack(state, 0, 1, enemy.q, enemy.r);
  const a2 = res.state.units.find(u => u.id === 1), e2 = res.state.units.find(u => u.id === 2);
  ok(a2.hp === 10 && a2.q === archer.q && a2.r === archer.r && a2.mp === 0, "bågskytten tar ingen skada och står kvar");
  ok(!e2 || e2.hp < 10, "fienden tar skada");
  ok(res.event.payload.ranged === true && res.event.payload.toAttacker === 0, "händelsen är ett distansanfall");
  // regelversion 18 (Gustafs önskemål 2026-12-13): fienden på en kulle kan bara beskjutas från rutan bredvid, eller från en kulle
  { const tHill = [...terrain]; tHill[c] = "hill";
    const onHill = { ...state, map: { ...map, terrain: tHill } };
    ok(attackProblem({ ...onHill, rulesVersion: 18 }, archer, enemy.q, enemy.r) !== null, "v18: sköt på kullen 2 rutor bort");
    ok(!attackTargets({ ...onHill, rulesVersion: 18 }, archer).has(c), "v18: kullen syns som mål 2 rutor bort");
    ok(attackProblem({ ...onHill, rulesVersion: 17 }, archer, enemy.q, enemy.r) === null, "v17: kullen 2 rutor bort gick");
    const tBoth = [...tHill]; tBoth[a] = "hill";
    ok(attackProblem({ ...state, map: { ...map, terrain: tBoth }, rulesVersion: 18 }, archer, enemy.q, enemy.r) === null, "v18: från en kulle till en kulle gick inte");
    const near = { ...enemy, ...grid.coord(b) }, tNear = [...terrain]; tNear[b] = "hill";
    ok(attackProblem({ ...state, map: { ...map, terrain: tNear }, units: [archer, near], rulesVersion: 18 }, archer, near.q, near.r) === null, "v18: kullen bredvid gick inte"); }
  // skog, kulle eller berg emellan: bara en ruta
  for (const t of ["forest", "hill", "mountain"]) {
    const blocked = { ...state, map: { ...map, terrain: terrain.map((x, i) => (i === b ? t : x)) } };
    ok(attackProblem(blocked, archer, enemy.q, enemy.r) !== null, `ingen fri sikt över ${t}`);
  }
  // från en kulle (Gustafs beslut 2026-12-05): över kulle och skog går det, oavsett målets terräng; berg stoppar
  for (const t of ["forest", "hill", "mountain"]) for (const target of ["field", "forest", "hill"]) {
    const high = { ...state, map: { ...map, terrain: terrain.map((x, i) => (i === a ? "hill" : i === b ? t : i === c ? target : x)) } };
    const want = t !== "mountain";
    ok((attackProblem(high, archer, enemy.q, enemy.r) === null) === want, `från kulle över ${t} mot ${target}: ${want ? "går" : "stoppar"}`);
  }
  // grannruta: går alltid
  const near = { ...enemy, ...grid.coord(b) };
  ok(attackProblem({ ...state, units: [archer, near] }, archer, near.q, near.r) === null, "skjuter på granne-ruta");
  // tre rutor bort: utom räckhåll
  const far = grid.neighbors(c)[d]?.j;
  if (far !== undefined && grid.dist(grid.coord(a), grid.coord(far)) === 3) {
    const farEnemy = { ...enemy, ...grid.coord(far) };
    ok(attackProblem({ ...state, units: [archer, farEnemy] }, archer, farEnemy.q, farEnemy.r) !== null, "tre rutor är utom räckhåll");
  }
  // bara civila på rutan: dör direkt från regelversion 86 (Gustafs beslut 2026-12-22), går inte i version 85
  const civ = { id: 3, owner: 1, type: "settler", ...grid.coord(c) };
  for (const type of ["settler", "worker"]) {
    const alone = { ...state, units: [archer, { ...civ, type }] };
    ok(attackProblem({ ...alone, rulesVersion: 85 }, archer, civ.q, civ.r) !== null, `v85: sköt på ${type}`);
    ok(!attackTargets({ ...alone, rulesVersion: 85 }, archer).has(c), `v85: ${type} syns som mål`);
    ok(attackTargets({ ...alone, rulesVersion: 86 }, archer).has(c), `v86: ${type} syns inte som mål`);
    const { state: after, event } = applyAttack({ ...alone, rulesVersion: 86 }, 0, 1, civ.q, civ.r);
    const shot = after.units.find(u => u.id === 1);
    ok(after.units.length === 1 && shot.q === archer.q && shot.r === archer.r && shot.hp === 10 && shot.mp === 0, `v86: ${type} dör och bågskytten står kvar`);
    ok(event.payload.ranged && !event.payload.moved && event.payload.civilians.length === 1, `v86: händelsen för ${type}`);
  }
  // innanför en mur som står: skottet träffar muren, civila klarar sig
  const walled = applyAttack({ ...state, units: [archer, civ], cities: [{ id: 9, owner: 1, name: "X", ...grid.coord(c), size: 1, territory: [c], buildings: ["palisade"] }] }, 0, 1, civ.q, civ.r);
  ok(walled.event.payload.wall && walled.state.units.some(u => u.id === 3), "civila bakom en mur klarar sig");
  // fienden faller: bågskytten går inte in, civila på rutan klarar sig
  const weak = { ...enemy, hp: 1 };
  const kill = applyAttack({ ...state, units: [archer, weak, civ] }, 0, 1, weak.q, weak.r).state;
  ok(!kill.units.some(u => u.id === 2) && kill.units.find(u => u.id === 1).q === archer.q && kill.units.some(u => u.id === 3),
    "fienden faller men bågskytten går inte in och civila klarar sig");
  // en krigare (närstrid) kan fortfarande bara anfalla granne-rutor och tar skada
  const warrior = { id: 4, owner: 0, type: "warrior", ...grid.coord(a), mp: 2, hp: 10 };
  ok(attackProblem({ ...state, units: [warrior, enemy] }, warrior, enemy.q, enemy.r) !== null, "krigaren når inte 2 rutor");
  // bågskytten försvarar sig med närstridsstyrkan (1, Gustafs beslut 2026-12-05), skjuter med distansstyrkan (3)
  ok(Math.abs(combatStrength(archer, map, false) - 3) < 1e-9 && Math.abs(combatStrength(archer, map, true) - 1) < 1e-9, "styrka 3 när den skjuter, 1 när den försvarar sig");
  // förhandsbeskedet: ingen skada på bågskytten, och chansen att fienden faller stämmer
  const hurt = { ...enemy, hp: 3 };
  const pred = predictAttack({ ...state, units: [archer, hurt] }, archer, hurt.q, hurt.r);
  ok(pred.ranged && pred.toAttacker[0] === 0 && pred.toAttacker[1] === 0 && pred.attackerFalls === 0, "förhandsbeskedet: bågskytten skadas inte");
  let fell = 0; const N = 600;
  for (let k = 0; k < N; k++) if (!applyAttack({ ...state, units: [archer, hurt], combats: k }, 0, 1, hurt.q, hurt.r).state.units.some(u => u.id === 2)) fell++;
  ok(Math.abs(fell / N - pred.defenderFalls) < 0.07, `chansen att fienden faller (${(fell / N).toFixed(2)} mot ${pred.defenderFalls.toFixed(2)})`);
}
// bygga bågskytt kräver Jakt
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 1 });
  st = { ...st, currentSeat: 0, cities: [{ id: 50, owner: 0, name: "Test", q: 0, r: 0, size: 1 }] };
  expectError(() => setCityBuild(st, 0, 50, "archer"), "bågskytt utan Jakt");
  const withHunting = { ...st, techs: [["woodworking", "hunting", "archery"], ["woodworking"]] };   // regelversion 25: Pilbåge
  ok(setCityBuild(withHunting, 0, 50, "archer").state.cities[0].build === "archer", "bågskytt med Jakt");
  ok(UNIT_TYPES.archer.range === 2 && UNIT_TYPES.archer.rangedStrength === 3 && UNIT_TYPES.archer.strength === 1, "bågskyttens värden");
}
console.log(`distans: ${games} spel, ${checks} kontroller, bad ${bad}`);
if (games < 10) { console.log("för få spel"); bad++; }
process.exitCode = bad ? 1 : 0;
