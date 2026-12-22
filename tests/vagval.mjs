// Vägvalet (Gustafs önskemål 2026-12-22): finns flera vägar till samma ruta väljs den som lämnar mest förflyttning kvar,
// sedan den med extrasteget kvar, sedan den kortaste och sist den som följer vägen.
import { createGame, reachableTiles } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let bad = 0, checks = 0, zones = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 501 });
const grid = gridOf(base.map);
const map = { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {} };
const near = i => grid.neighbors(i).map(({ j }) => j).filter(j => j !== undefined);
const start = [...Array(grid.count).keys()].find(i => near(i).length === 6 && near(i).every(j => near(j).length === 6));
const unit = { id: 1, owner: 0, type: "warrior", ...grid.coord(start) };
const go = (roads, units = [unit], terrain = map.terrain) =>
  reachableTiles({ ...base, map: { ...map, terrain }, roads, cities: [], units, relationTo: () => "war" }, unit);
const via = t => grid.index(...t.path[1]);
for (const goal of new Set(near(start).flatMap(near))) {
  if (goal === start || near(start).includes(goal)) continue;
  const mids = near(start).filter(j => near(j).includes(goal));
  for (const mid of mids.length > 1 ? mids : []) {
    const roads = { [start]: 1, [mid]: 1, [goal]: 1 };
    ok(via(go(roads).get(goal)) === mid, "lika många poäng: följer vägen");
    const dear = map.terrain.map((t, i) => (i === goal ? "forest" : t));   // skogen kostar 2 utan väg, 1 med
    ok(via(go(roads, [unit], dear).get(goal)) === mid, "vägen genom skogen");
    // en fiende vars zon når målet: går det att komma in i zonen utifrån ska extrasteget vara kvar
    for (const e of near(goal).filter(x => x !== start && !mids.includes(x) && !near(start).includes(x))) {
      const t = go(roads, [unit, { id: 2, owner: 1, type: "warrior", ...grid.coord(e) }]).get(goal);
      const free = mids.filter(m => !near(e).includes(m));
      if (!t || !free.length || near(e).includes(start)) continue;
      zones++;
      ok(!t.zoc && free.includes(via(t)), "går inte genom kontrollzonen i onödan");
    }
  }
}
if (checks < 12 || !zones) { console.log("för få fall"); bad++; }
console.log(`vägval: ${checks} kontroller (kontrollzon ${zones}), bad ${bad}`);
process.exitCode = bad ? 1 : 0;
