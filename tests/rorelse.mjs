// Förflyttning (Gustafs beslut 2026-12-03): en enhet går bara in på en ruta om poängen räcker,
// utom första steget med alla poäng kvar (skog/kulle med flod kostar 3, enheterna har 2).
import { createGame, reachableTiles, tileMoveCost, hasRiver } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let checks = 0, bad = 0, dear3 = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
for (let g = 0; g < 30; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 900 + g });
  const grid = gridOf(base.map);
  const state = { ...base, cities: [], units: [], roads: {} };
  const cost = i => tileMoveCost(base.map, i);
  const all = [...Array(grid.count).keys()];
  // från en flodlös ruta in på en granne som kostar 2 (inte flod till flod)
  for (const want of [2, 3]) {
    const start = all.find(i => cost(i) != null && !hasRiver(base.map, i) &&
      grid.neighbors(i).some(({ j }) => j !== undefined && cost(j) === want));
    if (start === undefined) continue;
    const dear = grid.neighbors(start).find(({ j }) => j !== undefined && cost(j) === want).j;
    const unit = mp => ({ id: 1, owner: 0, type: "warrior", ...grid.coord(start), mp });
    if (want === 3) dear3++;
    ok(reachableTiles(state, unit(2)).has(dear), `fulla poäng: får gå in (kostnad ${want})`);
    ok(!reachableTiles(state, unit(1)).has(dear), `1 poäng räcker inte (kostnad ${want})`);
  }
}
console.log(`rörelse: ${checks} kontroller (kostnad 3: ${dear3}), bad ${bad}`);
