// Vägar: vem och var man får bygga (teknologi; bro på flod kräver Brobygge; inte på vatten, berg,
// is eller boning), att
// vägen blir klar efter ROAD_ROUNDS och syns för andra på utforskade rutor, och att det kostar en
// ROAD_MOVE (som ett fält) att gå från väg till väg (en boning räknas som väg), och att ett steg längs floden kostar
// som ett vanligt fält (men inte mellan flodrutor som inte hänger ihop).
import { createGame, endTurn, playerView, roadProblem, startRoad, reachableTiles, hasRiver, alongRiver, tileMoveCost, ROAD_ROUNDS, ROAD_MOVE, RIVER_MOVE, destroyBridge, bridgeProblem, cityResourceBalance, revokeClaim, relationBetween } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
import { isSea } from "../src/shared/terrain.js";
const round = s => endTurn(endTurn(s, 0).state, 1).state;   // en runda: tillbaka till spelare 0

let checks = 0, bad = 0, leaks = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const ROADS = ["woodworking", "roadbuilding"], BRIDGES = [...ROADS, "bridgebuilding"];
// kartan med bara de här rutorna farbara (resten berg), så att bara den väg som provas finns
const only = (map, keep) => ({ ...map, terrain: map.terrain.map((t, i) => (keep.includes(i) ? t : "mountain")) });
const worker = (id, i, grid, owner = 0) => ({ id, owner, type: "worker", ...grid.coord(i), mp: 2 });

let games = 0, riverChecked = 0, moveChecked = 0, riverMoves = 0, bridges = 0, separateRivers = 0;
for (let g = 0; g < 25; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 500 + g });
  delete state.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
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
    ok(roadProblem(state, worker(1, river, grid), ROADS) !== null, "vägen tar stopp vid floden utan Brobygge");
    expectError(() => startRoad({ ...state, units: [worker(1, river, grid)], currentSeat: 0 }, 0, 1), "väg på flod utan Brobygge");
    // bro kräver 1 ledigt trä i arbetarens hemboning, som träfästningen (Gustafs beslut 2026-12-06)
    ok(/hör inte till/.test(roadProblem(state, worker(1, river, grid), BRIDGES) ?? ""), "bro utan hemboning");
    const woodTile = flat.find(i => i !== flat[0]) ?? flat[0], cc = grid.coord(flat[0]);
    // gott om mark, så att boningen inte får matbrist (då försvinner arbetare; Gustafs beslut 2026-12-06)
    const town = { id: 9, owner: 0, name: "Bo", q: cc.q, r: cc.r, size: 1, territory: [...new Set([...flat.slice(0, 10), woodTile])] };
    const homed = (id, i) => ({ ...worker(id, i, grid), home: 9 });
    const noWood = { ...state, cities: [town], currentSeat: 0, techs: [BRIDGES, BRIDGES] };
    ok(/Kräver 1 trä/.test(roadProblem(noWood, homed(1, river), BRIDGES) ?? ""), "bro utan trä");
    let ws = { ...noWood, map: { ...state.map, resources: { ...(state.map.resources ?? {}), [woodTile]: "wood" } }, improvements: { [woodTile]: "wood" }, improvedFor: { [woodTile]: 9 }, units: [homed(1, river), homed(2, river)] };
    ok(roadProblem(ws, homed(1, river), BRIDGES) === null, "bro med Brobygge och trä");
    ws = startRoad(ws, 0, 1).state;
    ok(ws.units[0].work?.bridge && cityResourceBalance(ws, town, BRIDGES).wood?.free === 0, "trät tas i anspråk när bron börjar");
    ok(/Kräver 1 trä/.test(roadProblem(ws, ws.units[1], BRIDGES) ?? ""), "samma trä räcker inte till två broar");
    ws = { ...ws, units: ws.units.filter(u => u.id === 1) };   // bara den som bygger
    for (let k = 0; k < ROAD_ROUNDS; k++) ws = endTurn(endTurn(ws, 0).state, 1).state;
    ok(ws.roads[river] && ws.bridges?.[river]?.city === 9 && cityResourceBalance(ws, town, BRIDGES).wood?.used === 1, "bron håller trät");
    // egna broar med anspråket; andras (på utforskade rutor) bara med ägaren (Gustafs önskemål 2026-12-13, för varningen)
    const other = playerView(ws, 1).map.bridges?.[river];
    ok(playerView(ws, 0).map.bridges?.[river]?.city === 9 && (!other || (other.owner === 0 && other.city === undefined)), "egna broars anspråk i vyn");
    const w8 = { id: 8, owner: 0, type: "warrior", ...grid.coord(river), mp: 2 };
    // tar en hel runda (Gustafs önskemål 2026-12-07): bron försvinner när spelarens nästa tur börjar
    const razed = round(destroyBridge({ ...ws, units: [...ws.units, w8] }, 0, 8).state);
    ok(!razed.bridges?.[river] && cityResourceBalance(razed, town, BRIDGES).wood?.free === 1, "riven bro släpper trät");
    let rv = revokeClaim(ws, 0, 9, { kind: "bridge", tile: river }).state;
    for (let k = 0; k < 4 && rv.roads[river]; k++) rv = endTurn(endTurn(rv, 0).state, 1).state;
    ok(!rv.roads[river] && !rv.bridges?.[river], "återkallad bro försvinner");
    // bron räknas som väg: väg – bro – väg korsar floden för ROAD_MOVE (som ett fält) per steg
    const sides = grid.neighbors(river).map(({ j }) => j).filter(j => j !== undefined && !hasRiver(state.map, j) && tileMoveCost(state.map, j) != null);
    if (sides.length >= 2) {
      const [a, b] = sides;
      const w = { id: 7, owner: 0, type: "warrior", ...grid.coord(a), mp: 2 };
      const world = { ...state, map: only(state.map, [a, river, b]), units: [w] };
      const withBridge = reachableTiles({ ...world, roads: { [a]: 1, [river]: 1, [b]: 1 } }, w);
      const steps = grid.neighbors(a).some(({ j }) => j === b) ? 1 : 2;   // ligger sidorna intill varandra går vägen direkt
      ok(Math.abs((withBridge.get(b)?.left ?? -9) - Math.max(0, 2 - steps * ROAD_MOVE)) < 1e-9, "över bron för ROAD_MOVE per steg (" + withBridge.get(b)?.left + ")");
      ok(Math.abs((withBridge.get(river)?.left ?? -9) - (2 - ROAD_MOVE)) < 1e-9, "upp på bron för ROAD_MOVE");
      // upp på bron utifrån (utan väg på startrutan): kostar som rutan, men bron stoppar inte (Gustafs beslut 2026-12-05)
      const fromOff = reachableTiles({ ...world, roads: { [river]: 1 } }, w);
      ok(fromOff.get(river)?.viaRiver === true && fromOff.get(river)?.left === Math.max(0, 2 - tileMoveCost(state.map, river)), "upp på bron utifrån: kostar som rutan men stoppar inte");
      ok(reachableTiles({ ...world, roads: {} }, w).get(river)?.viaRiver === false, "flodruta utan bro stoppar");
      // förstöra bron (Gustafs beslut 2026-12-05): bara stridande figurer, allas broar
      const onBridge = { id: 8, owner: 0, type: "warrior", ...grid.coord(river), mp: 2 };
      const bw = { ...world, currentSeat: 0, roads: { [a]: 1, [river]: 1, [b]: 1 }, units: [onBridge] };
      const started = destroyBridge(bw, 0, 8).state;
      ok(started.roads[river] && started.units[0].mp === 0 && started.units[0].raze?.kind === "bridge", "bron står kvar en runda, tar turen");
      expectError(() => destroyBridge({ ...started, units: [{ ...started.units[0], mp: 2 }] }, 0, 8), "bränner redan");
      const gone = round(started);
      ok(!gone.roads[river] && gone.roads[a] && !gone.units[0].raze, "bron borta efter en runda, vägarna kvar");
      ok(gone.wrecks?.[river]?.bridge === "wood", "ingen lämning efter bron");
      ok(reachableTiles({ ...gone, currentSeat: 0 }, w).get(river)?.viaRiver === false, "en förstörd bro räknas som bro");
      ok(JSON.stringify(gone.relations ?? {}) === JSON.stringify(bw.relations ?? {}), "egen bro (eller utan ägare): relationen påverkas inte");
      // någon annans bro (Gustafs önskemål 2026-12-13): fientlig redan när det börjar; krig förblir krig
      const theirs = { ...bw, bridges: { [river]: { owner: 1, city: 99 } }, met: [[1], [0]] };
      ok(relationBetween(destroyBridge(theirs, 0, 8).state, 0, 1) === "hostile", "någon annans bro: fientlig");
      ok(relationBetween(destroyBridge({ ...theirs, relations: { "0-1": "war" } }, 0, 8).state, 0, 1) === "war", "krig förblir krig");
      ok(destroyBridge(theirs, 0, 8).event.payload.owner === 1, "ägaren i händelsen");
      ok(bridgeProblem(bw, { ...onBridge, type: "worker" }) != null && bridgeProblem(bw, { ...onBridge, type: "settler" }) != null, "arbetare och bosättare kan inte riva");
      ok(bridgeProblem({ ...bw, roads: { [river]: 1 } }, { ...onBridge, owner: 1 }) == null, "allas broar");
      expectError(() => destroyBridge(gone, 0, 8), "ingen bro kvar");
      const noBridge = reachableTiles({ ...world, roads: { [a]: 1, [b]: 1 } }, w);
      ok(noBridge.get(river)?.left === Math.max(0, 2 - tileMoveCost(state.map, river)), "utan bro stannar man upp vid floden");
      bridges++;
    }
    // längs floden kostar som ett vanligt fält, 1 (stegen följer flodens sträckning; Gustafs beslut 2026-12-03)
    const chain = [river];
    while (chain.length < 4) {
      const c = chain[chain.length - 1];
      const n = grid.neighbors(c).filter(({ d }) => alongRiver(state.map, c, d)).map(({ j }) => j)
        .find(j => j !== undefined && tileMoveCost(state.map, j) != null && !chain.includes(j));
      if (n === undefined) break;
      chain.push(n);
    }
    if (chain.length === 4) {
      const w = { id: 5, owner: 0, type: "warrior", ...grid.coord(chain[0]), mp: 2 };
      const reach = reachableTiles({ ...state, map: only(state.map, chain), units: [w] }, w);
      // kortaste antal steg inom kedjan (floden kan vika så att det finns genvägar)
      const hops = new Map([[chain[0], 0]]), queue = [chain[0]];
      while (queue.length) { const c = queue.shift(); for (const { j, d } of grid.neighbors(c)) if (chain.includes(j) && alongRiver(state.map, c, d) && !hops.has(j)) { hops.set(j, hops.get(c) + 1); queue.push(j); } }
      const k = chain.find(c => hops.get(c) === 2) ?? chain[2], want = 2 - hops.get(k) * RIVER_MOVE;
      ok(Math.abs((reach.get(k)?.left ?? -9) - want) < 1e-9, `${hops.get(k)} steg längs floden kostar ${hops.get(k)} (${reach.get(k)?.left})`);
      riverMoves++;
    }
    // två flodrutor bredvid varandra som inte hänger ihop: kostar som vanligt
    {
      const all = [...Array(grid.count).keys()];
      for (const a of all) {
        if (!hasRiver(state.map, a) || tileMoveCost(state.map, a) == null) continue;
        const nb = grid.neighbors(a).find(({ j, d }) => j !== undefined && hasRiver(state.map, j) && tileMoveCost(state.map, j) != null && !alongRiver(state.map, a, d));
        if (!nb) continue;
        const w = { id: 7, owner: 0, type: "warrior", ...grid.coord(a), mp: 9 };
        const reach = reachableTiles({ ...state, map: only(state.map, [a, nb.j]), units: [w] }, w);
        ok(reach.get(nb.j)?.left === 9 - tileMoveCost(state.map, nb.j), "mellan två floder som inte hänger ihop kostar det som vanligt");
        separateRivers++;
        break;
      }
    }
    // från land utan flod in på floden kostar som vanligt (flodens extra rörelse)
    const dry = grid.neighbors(river).map(({ j }) => j).find(j => j !== undefined && !hasRiver(state.map, j) && tileMoveCost(state.map, j) != null);
    if (dry !== undefined) {
      const w = { id: 6, owner: 0, type: "warrior", ...grid.coord(dry), mp: 9 };
      const reach = reachableTiles({ ...state, map: only(state.map, [dry, river]), units: [w] }, w);
      ok(reach.get(river)?.left === 9 - tileMoveCost(state.map, river), "in på floden från torra land kostar som vanligt");
    }
  }
  // bygga: tar turen, klar efter ROAD_ROUNDS av ägarens turstart
  let st = { ...state, units: [worker(1, flat[0], grid)], currentSeat: 0 };
  expectError(() => startRoad(st, 1, 1), "inte ens tur");
  st = startRoad(st, 0, 1).state;
  ok(st.units[0].mp === 0 && st.units[0].work?.road, "vägbygget tar turen");
  expectError(() => startRoad({ ...st, units: [{ ...st.units[0], mp: 2 }] }, 0, 1), "bygger redan väg här");
  for (let r = 0; r < ROAD_ROUNDS; r++) {
    ok(!st.roads?.[flat[0]], "inte klar för tidigt");
    st = endTurn(endTurn(st, 0).state, 1).state;   // arbetet räknas när ägarens tur börjar (Gustafs beslut 2026-12-04)
  }
  ok(st.roads[flat[0]] === 1 && !st.units[0].work, "vägen klar efter " + ROAD_ROUNDS + " rundor");
  ok(st.units.some(u => u.id === 1 && u.type === "worker"), "arbetaren står kvar efter vägbygget (förbrukas inte)");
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
      // väg till väg kostar som ett fält, som längs floden (Gustafs beslut 2026-12-05, tidigare en tredjedel)
      ok(reach.get(line[1])?.left === 1, "ett vägsteg kostar 1 (" + reach.get(line[1])?.left + ")");
      ok(reach.get(line[2])?.left === 0, "två vägsteg kostar 2 (" + reach.get(line[2])?.left + ")");
      // extrasteget längs vägen (Gustafs beslut 2026-12-04): ett vägsteg till utöver poängen, men bara ett
      ok(reach.get(line[3])?.bonus === true, "ett extra vägsteg utöver poängen");
      ok(!reach.has(line[4]), "bara ett extra steg");
      ok(!reachableTiles({ ...state, roads, units: [{ ...w, riverStep: true }] }, { ...w, riverStep: true }).has(line[3]), "extrasteget redan använt");
      const short = Object.fromEntries(line.slice(0, 3).map(i => [i, 1]));
      const rShort = reachableTiles({ ...state, roads: short, units: [w] }, w);
      ok(!rShort.has(line[3]) || rShort.get(line[3]).bonus !== true, "inte från väg ut på mark utan väg");
      // in på vägen utifrån: som om vägen inte fanns – kullen kostar för kullen (Gustafs beslut 2026-12-05)
      const hillRoad = { ...state.map, terrain: state.map.terrain.map((t, i) => (i === line[1] ? "hill" : t)) };
      const rIn = reachableTiles({ ...state, map: hillRoad, roads: { [line[1]]: 1 }, units: [w] }, w);
      ok(rIn.get(line[1])?.left === Math.max(0, 2 - tileMoveCost(hillRoad, line[1])), "in på väg på en kulle kostar för kullen (" + rIn.get(line[1])?.left + ")");
      // terräng som annars kostar mer (kulle) straffar inte längs vägen
      const hilly = { ...state.map, terrain: state.map.terrain.map((t, i) => (line.includes(i) ? "hill" : t)) };
      const rHill = reachableTiles({ ...state, map: hilly, roads, units: [w] }, w);
      ok(rHill.get(line[2])?.left === 0 && rHill.get(line[3])?.bonus === true, "kullar längs vägen kostar som fält");
      ok(tileMoveCost(hilly, line[1]) > ROAD_MOVE, "kullen kostar mer utan väg");
      const roads8 = Object.fromEntries(line.map(i => [i, 1]));
      // in på vägen utifrån med sista poängen: extrasteget längs vägen går ändå (Gustafs beslut 2026-12-04)
      const offRoad = { ...roads8 }; delete offRoad[line[0]];
      const w1 = { ...w, mp: tileMoveCost(state.map, line[1]) };   // går in på vägen med sina sista poäng (rutans vanliga kostnad)
      const r1 = reachableTiles({ ...state, roads: offRoad, units: [w1] }, w1);
      ok(r1.get(line[1])?.left === 0 && r1.get(line[2])?.bonus === true, "in på vägen utifrån spärrar inte extrasteget" + JSON.stringify([r1.get(line[1]), r1.get(line[2])?.bonus, state.map.terrain[line[1]]]));
      const noRoad = reachableTiles({ ...state, roads: {}, units: [w] }, w);
      ok(!noRoad.has(line[6]), "utan väg når den inte lika långt");
      // en boning räknas som väg: boning på andra rutan i stället för väg
      const { [line[1]]: _, ...withGap } = roads;
      const cq = grid.coord(line[1]);
      const viaCity = reachableTiles({ ...state, roads: withGap, units: [w], cities: [{ id: 9, owner: 0, q: cq.q, r: cq.r }] }, w);
      ok(Math.abs((viaCity.get(line[2])?.left ?? -9) - Math.max(0, 2 - 2 * ROAD_MOVE)) < 1e-9 && viaCity.get(line[3])?.bonus === true, "boningen räknas som väg (" + viaCity.get(line[2])?.left + ")");
      moveChecked++;
      break;
    }
    if (moveChecked >= games) break;
  }
}
// regelversion 19 (Gustafs önskemål 2026-12-13): bron förbrukar arbetaren
{
  const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 11 });
  delete st0.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(st0.map);
  const tile = [...st0.map.terrain.keys()].find(i => hasRiver(st0.map, i) && !st0.units.some(u => grid.index(u.q, u.r) === i));
  if (tile !== undefined) {
    const w = { id: 77, owner: 1, type: "worker", ...grid.coord(tile), mp: 2, work: { road: true, bridge: true, tile, left: 1, city: 5 } };
    for (const [v, gone] of [[19, true], [18, false]]) {
      const after = endTurn({ ...st0, rulesVersion: v, currentSeat: 0, units: [...st0.units, w] }, 0).state;
      ok(after.roads?.[tile] && after.bridges?.[tile]?.owner === 1, `v${v}: bron byggdes inte`);
      ok(!after.units.some(u => u.id === 77) === gone, `v${v}: arbetaren ${gone ? "förbrukades inte" : "försvann"}`);
    }
  } else ok(false, "ingen flodruta");
}
console.log(`vägar: ${games} spel, ${checks} kontroller (flod ${riverChecked}, broar ${bridges}, längs flod ${riverMoves}, skilda floder ${separateRivers}, förflyttning ${moveChecked}), bad ${bad}, leaks ${leaks}`);
if (games < 10 || riverChecked < 3 || moveChecked < 3 || riverMoves < 3 || bridges < 3) { console.log("för få fall"); bad++; }
process.exitCode = bad || leaks ? 1 : 0;
