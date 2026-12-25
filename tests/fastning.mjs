// Träfästning (Gustafs beslut 2026-12-05): en arbetare bygger den på sin ruta; kräver 1 ledigt trä i arbetarens
// hemboning (tas i anspråk när bygget börjar), tar 3 rundor och förbrukar arbetaren. Vägar går igenom den.
import { createGame } from "./hjalp-tra.mjs";   // med Träarbete från start
import { foundCity, startFort, fortProblem, endTurn, cityResourceBalance, cityTerritory, playerView,
  startRoad, FORT_ROUNDS, startImprove, replayFor, hasRiver, cancelWork, destroyStructure, destroyProblem, relationBetween } from "../src/shared/game.js";
import { combatStrength } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
const KNOWN = ["earlytools", "woodworking"];   // teknologierna i proven: med Träarbete syns trä

let games = 0, checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const round = st => endTurn(endTurn(st, 0).state, 1).state;
for (let g = 0; g < 30 && games < 12; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7300 + g });
  delete state.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(state.map);
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = state.cities.find(c => c.owner === 0), center = grid.index(city.q, city.r);
  const terr = cityTerritory(state.map, city).filter(i => i !== center && state.map.terrain[i] === "field");
  if (terr.length < 3) continue;
  games++;
  const [woodTile, fortTile, other] = terr;
  // en arbetare från boningen på en ruta inom gränsen
  const worker = { id: 900, owner: 0, type: "worker", ...grid.coord(fortTile), mp: 2, home: city.id };
  state = { ...state, units: [...state.units, worker, { ...worker, id: 901, ...grid.coord(other) }] };
  ok(/Kräver 1 trä/.test(fortProblem(state, worker, KNOWN) ?? ""), "utan trä går det inte");
  // ett förädlat trä åt boningen
  state = { ...state, map: { ...state.map, resources: { ...(state.map.resources ?? {}), [woodTile]: "wood" } },
    improvements: { [woodTile]: "wood" }, improvedFor: { [woodTile]: city.id } };
  ok(fortProblem(state, worker, KNOWN) == null, "med ett ledigt trä går det");
  expectError(() => startFort(state, 0, 1), "bara arbetare");
  state = startFort(state, 0, 900).state;
  ok(cityResourceBalance(state, city, KNOWN).wood?.free === 0, "trät tas i anspråk direkt");
  { const cancelled = cancelWork(state, 0, 900).state;   // avbryta arbetet (Gustafs önskemål 2026-12-06): trät blir ledigt
    ok(!cancelled.units.find(u => u.id === 900).work && cityResourceBalance(cancelled, city, KNOWN).wood?.free === 1, "avbrutet bygge släpper trät");
    expectError(() => cancelWork(cancelled, 0, 900), "inget arbete att avbryta"); }
  ok(/Kräver 1 trä/.test(fortProblem(state, state.units.find(u => u.id === 901), KNOWN) ?? ""), "samma trä räcker inte till två");
  for (let k = 0; k < FORT_ROUNDS; k++) state = round(state);
  ok(state.forts?.[fortTile]?.owner === 0 && state.forts[fortTile].city === city.id, "fästningen står klar efter 3 rundor");
  ok(!state.units.some(u => u.id === 900), "arbetaren är förbrukad");
  ok(cityResourceBalance(state, city, KNOWN).wood?.used === 1, "fästningen håller trät");
  // träfästningen ger +50 % i försvar som pallisaden (Gustafs beslut 2026-12-05)
  const guard = { id: 950, owner: 0, type: "warrior", ...grid.coord(fortTile), mp: 2, hp: 10 };
  const diff = combatStrength(guard, state.map, true, state.cities, state.forts) - combatStrength(guard, state.map, true, state.cities, {});
  ok(Math.abs(diff - 0.5 * combatStrength(guard, state.map, false)) < 1e-9, "fästningen ger +50 % (läggs till terrängens bonus)");
  ok(playerView(state, 0).map.forts?.[fortTile]?.city === city.id, "ägaren ser fästningen med hemboning");
  // väg genom fästningen
  const roadWorker = { id: 902, owner: 0, type: "worker", ...grid.coord(fortTile), mp: 2, home: city.id };
  const withRoad = { ...state, techs: [[...KNOWN, "roadbuilding", "bridgebuilding"], state.techs?.[1] ?? []], units: [...state.units, roadWorker] };
  // på en flodruta blir vägen en bro, som också kräver trä – och fästningen har redan tagit boningens enda (Gustafs beslut 2026-12-06)
  if (hasRiver(state.map, fortTile)) expectError(() => startRoad(withRoad, 0, 902), "bro utan ledigt trä");
  else ok(!!startRoad(withRoad, 0, 902).state, "väg kan byggas på fästningens ruta");
  expectError(() => startFort({ ...state, units: [...state.units, { ...roadWorker, id: 903 }] }, 0, 903), "två fästningar på samma ruta");
  // notis när en förädling blir klar (Gustafs beslut 2026-12-05): ägaren får en post i uppspelningen
  let st = { ...state, map: { ...state.map, resources: { ...state.map.resources, [other]: "wood" } } };
  st = startImprove(st, 0, 901, "wood").state;
  const events = [];
  for (let k = 0; k < 3; k++) for (const seat of [0, 1]) { const r = endTurn(st, seat); events.push({ id: events.length + 1, ...r.event }); st = r.state; }
  const notes = replayFor(events, 0).filter(e => e.type === "improved");
  ok(notes.length === 1 && notes[0].resource === "wood" && notes[0].city === city.id, "ägaren får veta att förädlingen är klar");
  ok(!replayFor(events, 1).some(e => e.type === "improved"), "andra får inte veta");
}
// förstöra en träfästning (Gustafs önskemål 2026-12-13): stridande figur på rutan, en hel runda, trät blir ledigt
{
  const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7300 });
  delete st0.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(st0.map);
  const enemy = st0.units.find(u => u.owner === 1 && u.type === "warrior");
  const i = grid.index(enemy.q, enemy.r);
  const st = { ...st0, currentSeat: 1, forts: { [i]: { owner: 0, city: 99 } } };
  ok(destroyProblem(st, enemy, "fort") === null, "kan inte förstöra träfästningen");
  const settler = st0.units.find(u => u.owner === 1 && u.type === "settler");
  ok(destroyProblem({ ...st, forts: { [grid.index(settler.q, settler.r)]: { owner: 0 } } }, settler, "fort") !== null, "civil fick förstöra");
  // någon annans träfästning (Gustafs önskemål 2026-12-13): fientlig redan när det börjar, ägaren får en ruta
  const sr = destroyStructure({ ...st, met: [[1], [0]] }, 1, enemy.id, "fort");
  ok(relationBetween(sr.state, 0, 1) === "hostile", "någon annans träfästning: inte fientlig");
  ok(relationBetween(destroyStructure({ ...st, relations: { "0-1": "war" } }, 1, enemy.id, "fort").state, 0, 1) === "war", "krig förblev inte krig");
  ok(replayFor([{ id: 1, seat: 1, type: "raze", payload: sr.event.payload }], 0).some(e => e.type === "razing" && e.kind === "fort"), "ägaren fick ingen ruta");
  const started = destroyStructure(st, 1, enemy.id, "fort").state;
  ok(started.forts[i] && started.units.find(u => u.id === enemy.id).raze?.kind === "fort", "började inte förstöra");
  expectError(() => destroyStructure({ ...started, units: started.units.map(u => (u.id === enemy.id ? { ...u, mp: 2 } : u)) }, 1, enemy.id, "fort"), "förstör redan");
  const done = endTurn(endTurn(started, 1).state, 0).state;
  ok(done.forts[i] == null && !done.units.find(u => u.id === enemy.id).raze, "träfästningen försvann inte när turen började");
  // lämningen syns kvar utan egenskaper, och försvinner när en ny fästning står klar (Gustafs önskemål 2026-12-19)
  ok(done.wrecks?.[i]?.fort === "wood" && playerView(done, 1).map.wrecks[i]?.fort === "wood" && playerView(done, 1).map.forts[i] == null, "ingen lämning");
  const doneStone = endTurn(endTurn(destroyStructure({ ...st, forts: { [i]: { owner: 0, city: 99, kind: "stone" } } }, 1, enemy.id, "fort").state, 1).state, 0).state;
  ok(doneStone.wrecks?.[i]?.fort === "stone", "lämningen är inte av sten");
  const worker = { id: 901, owner: 1, type: "worker", q: enemy.q, r: enemy.r, mp: 0, work: { tile: i, fort: true, left: 1, city: 99 } };
  const rebuilt = endTurn(endTurn({ ...done, units: [...done.units, worker] }, 1).state, 0).state;
  ok(rebuilt.forts[i] && !rebuilt.wrecks?.[i], "lämningen finns kvar efter ny fästning");
  // flyttade figuren därifrån: inget händer
  const moved = { ...started, units: started.units.map(u => (u.id === enemy.id ? { ...u, ...grid.coord(grid.neighbors(i).find(n => n.j !== undefined).j) } : u)) };
  ok(endTurn(endTurn(moved, 1).state, 0).state.forts[i] != null, "försvann fast figuren gått");
}
console.log(`träfästning: ${games} spel, ${checks} kontroller, bad ${bad}`);
if (games < 5) { bad++; console.log("för få spel"); }
process.exitCode = bad ? 1 : 0;
