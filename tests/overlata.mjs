// Överlåta en arbetare (Gustafs beslut 2026-12-04): inom en annan egen boningsgräns kan arbetaren få
// den boningen som hemboning; ett påbörjat arbete ger sedan sin resurs dit. Tar ingen förflyttning.
import { createGame, transferUnit, transferProblem, transferTargets, cityTerritory, reachableTiles } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0, cases = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
for (let g = 0; g < 20; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 4400 + g });
  const grid = gridOf(base.map);
  const land = [...Array(grid.count).keys()].filter(i => base.map.terrain[i] === "field" || base.map.terrain[i] === "forest");
  // två egna boningar långt ifrån varandra, och en fiendes
  const a = land[0], b = land.find(i => grid.dist(grid.coord(i), grid.coord(a)) >= 5);
  const e = land.find(i => grid.dist(grid.coord(i), grid.coord(a)) >= 5 && grid.dist(grid.coord(i), grid.coord(b)) >= 5);
  if (b === undefined || e === undefined) continue;
  const city = (id, owner, i) => ({ id, owner, name: "B" + id, ...grid.coord(i), size: 1 });
  const cities = [city(1, 0, a), city(2, 0, b), city(3, 1, e)];
  const inB = cityTerritory(base.map, cities[1]).find(i => i !== b);
  const worker = { id: 10, owner: 0, type: "worker", ...grid.coord(inB), mp: 2, home: 1, work: { tile: inB, resource: "wood", left: 2, city: 1 } };
  let st = { ...base, cities, units: [worker], currentSeat: 0 };
  cases++;
  ok(transferTargets(st, worker).map(c => c.id).join() === "2", "kan överlåtas till boningen den står i");
  ok(transferProblem(st, worker, 1) != null, "inte till den den redan hör till");
  ok(transferProblem(st, worker, 3) != null, "inte till en annan spelares");
  ok(transferProblem(st, { ...worker, type: "warrior" }, 2) == null, "även andra enheter kan överlåtas (Gustafs beslut 2026-12-05)");
  ok(transferProblem(st, { ...worker, ...grid.coord(a) }, 2) != null, "måste stå inom gränsen");
  expectError(() => transferUnit(st, 1, 10, 2), "inte ens tur");
  const res = transferUnit(st, 0, 10, 2);
  const w = res.state.units[0];
  ok(w.home === 2 && w.work.city === 2, "hemboningen byts, arbetet går dit");
  // överlåtelsen tar arbetarens drag (Gustafs beslut 2026-12-05)
  ok(w.mp === 0 && w.riverStep === true && reachableTiles(res.state, w).size === 0, "inga förflyttningspoäng och inget extrasteg kvar");
  ok(res.event.type === "transfer", "händelse");
}
console.log(`överlåta: ${cases} fall, ${checks} kontroller, bad ${bad}`);
if (cases < 5) { bad++; console.log("för få fall"); }
process.exitCode = bad ? 1 : 0;
