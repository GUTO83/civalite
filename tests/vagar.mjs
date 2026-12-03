// Vägar: vem och var man får bygga (teknologi, flod kräver bro, inte vatten/berg/is/boning), att
// vägen blir klar efter ROAD_ROUNDS och syns för andra på utforskade rutor, och att det kostar en
// tredjedel att gå från väg till väg (en boning räknas som väg).
import { createGame, endTurn, playerView, roadProblem, startRoad, reachableTiles, hasRiver, tileMoveCost, ROAD_ROUNDS, ROAD_MOVE } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
import { isSea } from "../src/shared/terrain.js";

let checks = 0, bad = 0, leaks = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const ROADS = ["woodworking", "roadbuilding"], BRIDGES = [...ROADS, "bridgebuilding"];
const worker = (id, i, grid, owner = 0) => ({ id, owner, type: "worker", ...grid.coord(i), mp: 2 });

let games = 0, riverChecked = 0, moveChecked = 0;
for (let g = 0; g < 25; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 500 + g });
  const grid = gridOf(state.map);
  const T = state.map.terrain;
  const flat = [...Array(grid.count).keys()].filter(i => (T[i] === "field" || T[i] === "forest") && !hasRiver(state.map, i));
  const river = [...Array(grid.count).keys()].find(i => hasRiver(state.map, i) && tileMoveCost(state.map, i) != null);
  const sea = [...Array(grid.count).keys()].find(i => isSea(T[i]));
  const blocked = [...Array(grid.count).keys()].find(i => !isSea(T[i]) && tileMoveCost(state.map, i) == null);
  if (!flat.length) continue;
  games++;
  state = { ...state, cities: [], units: [], techs: [ROADS, ROADS] };
  const view = techs => ({ ...state, techs: [techs, techs] });
  // vem och var
  ok(roadProblem(state, worker(1, flat[0], grid), ["woodworking"]) !== null, "kräver Vägbygge");
  ok(roadProblem(state, worker(1, flat[0], grid), ROADS) === null, "arbetare med Vägbygge på land");
  ok(roadProblem(state, { ...worker(1, flat[0], grid), type: "warrior" }, ROADS) !== null, "bara arbetare");
  if (sea != null) ok(roadProblem(state, worker(1, sea, grid), BRIDGES) !== null, "inte på vatten");
  if (blocked != null) ok(roadProblem(state, worker(1, blocked, grid), BRIDGES) !== null, "inte på berg eller is");
  const c = grid.coord(flat[0]);
  ok(roadProblem({ ...state, cities: [{ id: 9, owner: 0, q: c.q, r: c.r }] }, worker(1, flat[0], grid), ROADS) !== null, "inte på en boning");
  if (river != null) {
    riverChecked++;
    ok(roadProblem(state, worker(1, river, grid), ROADS) !== null, "flod kräver Brobygge");
    ok(roadProblem(state, worker(1, river, grid), BRIDGES) === null, "flod med Brobygge går");
  }
  // bygga: tar turen, klar efter ROAD_ROUNDS av ägarens turslut
  let st = { ...state, units: [worker(1, flat[0], grid)], currentSeat: 0 };
  expectError(() => startRoad(st, 1, 1), "inte ens tur");
  st = startRoad(st, 0, 1).state;
  ok(st.units[0].mp === 0 && st.units[0].work?.road, "vägbygget tar turen");
  expectError(() => startRoad({ ...st, units: [{ ...st.units[0], mp: 2 }] }, 0, 1), "bygger redan väg här");
  for (let r = 0; r < ROAD_ROUNDS; r++) {
    ok(!st.roads?.[flat[0]], "inte klar för tidigt");
    st = endTurn(st, 0).state;
    if (r < ROAD_ROUNDS - 1) st = endTurn(st, 1).state;
  }
  ok(st.roads[flat[0]] === 1 && !st.units[0].work, "vägen klar efter " + ROAD_ROUNDS + " rundor");
  // andra ser vägen bara om de utforskat rutan
  const other = playerView({ ...st, explored: [st.explored[0], []] }, 1);
  if (other.map.roads[flat[0]]) leaks++;
  const seen = playerView({ ...st, explored: [st.explored[0], [flat[0]]] }, 1);
  ok(seen.map.roads[flat[0]] === 1, "andra ser vägen på utforskade rutor");

  // förflyttning: en rak väg; krigaren (2 i förflyttning) går 6 vägrutor
  for (const start of flat) {
    for (let d = 0; d < 6; d++) {
      const line = [start];
      while (line.length < 8) {
        const n = grid.neighbors(line[line.length - 1])[d]?.j;
        if (n === undefined || !flat.includes(n)) break;
        line.push(n);
      }
      if (line.length < 8) continue;
      const roads = Object.fromEntries(line.slice(0, 7).map(i => [i, 1]));
      const w = { id: 5, owner: 0, type: "warrior", ...grid.coord(line[0]), mp: 2 };
      const reach = reachableTiles({ ...state, roads, units: [w] }, w);
      ok(reach.get(line[3])?.left === 1, "tre vägsteg kostar 1 (" + reach.get(line[3])?.left + ")");
      ok(reach.get(line[6])?.left === 0, "sex vägsteg kostar 2 (" + reach.get(line[6])?.left + ")");
      const noRoad = reachableTiles({ ...state, roads: {}, units: [w] }, w);
      ok(!noRoad.has(line[6]), "utan väg når den inte lika långt");
      // en boning räknas som väg: boning på andra rutan i stället för väg
      const { [line[1]]: _, ...withGap } = roads;
      const cq = grid.coord(line[1]);
      const viaCity = reachableTiles({ ...state, roads: withGap, units: [w], cities: [{ id: 9, owner: 0, q: cq.q, r: cq.r }] }, w);
      ok(Math.abs((viaCity.get(line[2])?.left ?? -9) - (2 - 2 * ROAD_MOVE)) < 1e-9, "boningen räknas som väg (" + viaCity.get(line[2])?.left + ")");
      moveChecked++;
      break;
    }
    if (moveChecked >= games) break;
  }
}
console.log(`vägar: ${games} spel, ${checks} kontroller (flod ${riverChecked}, förflyttning ${moveChecked}), bad ${bad}, leaks ${leaks}`);
if (games < 10 || riverChecked < 3 || moveChecked < 3) { console.log("för få fall"); bad++; }
process.exitCode = bad || leaks ? 1 : 0;
