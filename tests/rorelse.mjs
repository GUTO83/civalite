// Förflyttning (Gustafs beslut 2026-12-03): en enhet går bara in på en ruta om poängen räcker,
// utom första steget med alla poäng kvar (skog/kulle med flod kostar 3, enheterna har 2).
import { createGame, reachableTiles, tileMoveCost, hasRiver, applyMove, playerView, facingAngle, hasFreshWater } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let checks = 0, bad = 0, dear3 = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
for (let g = 0; g < 30; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 900 + g });
  const grid = gridOf(base.map);
  const state = { ...base, cities: [], units: [], roads: {} };
  const cost = i => tileMoveCost(base.map, i);
  const all = [...Array(grid.count).keys()];
  // färskvatten intill en flod, som intill en sjö (Gustafs beslut 2026-12-03)
  const byRiver = all.find(i => cost(i) != null && !hasRiver(base.map, i) && grid.neighbors(i).some(({ j }) => j !== undefined && hasRiver(base.map, j)));
  if (byRiver !== undefined) ok(hasFreshWater(base.map, byRiver), "färskvatten intill en flod");
  const dry = all.find(i => cost(i) != null && !hasRiver(base.map, i) && grid.neighbors(i).every(({ j }) => j === undefined || (!hasRiver(base.map, j) && base.map.terrain[j] !== "lake")));
  if (dry !== undefined) ok(!hasFreshWater(base.map, dry), "inget färskvatten långt från floder och sjöar");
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
    // efter ett steg står figuren vänd åt det håll den gick, och andra ser det (Gustafs beslut 2026-12-03)
    if (want === 2) {
      const w = { ...unit(2), id: 77 };
      const moved = applyMove({ ...state, currentSeat: 0, units: [w] }, 0, 77, grid.coord(dear).q, grid.coord(dear).r).state;
      const angle = facingAngle(grid, grid.coord(start), grid.coord(dear));
      ok(moved.units[0].facing === angle, "vänd åt det håll den gick");
      const seen = playerView(moved, 1).units.find(u => u.id === 77);
      ok(!seen || seen.facing === angle, "andra ser hållet");
      const g = grid.pos(grid.coord(start).q, grid.coord(start).r), h = grid.pos(grid.coord(dear).q, grid.coord(dear).r);
      ok(Math.abs(Math.sin(angle) - (h.x - g.x) / Math.hypot(h.x - g.x, h.z - g.z)) < 0.02 || grid.wrapWidth, "vinkeln pekar mot rutan");
    }
  }
}
console.log(`rörelse: ${checks} kontroller (kostnad 3: ${dear3}), bad ${bad}`);
