import { createGame, reachableTiles, applyMove, endTurn, playerView, visibleTiles, tileMoveCost } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
// 1. Förflyttning och synfält över sömmen på en karta som bara är fält
const W = 12, H = 8;
const map = { width: W, height: H, wrapX: true, terrain: Array(W * H).fill("field"), rivers: {} };
const g = gridOf(map);
const at = (col, row) => g.coord(row * W + col);
const u = { id: 1, owner: 0, type: "warrior", ...at(0, 4), mp: 2 };
const state = { map, units: [u, { id: 2, owner: 1, type: "warrior", ...at(6, 4), mp: 2 }], cities: [], explored: [[], []], settings: { players: 2 }, currentSeat: 0, turn: 1 };
const reach = reachableTiles(state, u);
const cols = [...reach.keys()].map(i => i % W);
console.log("räckvidd över sömmen:", cols.includes(W - 1) && cols.includes(W - 2), "antal", reach.size);
const target = [...reach.values()].find(t => t.i % W === W - 2 && Math.floor(t.i / W) === 4);
const res = applyMove(state, 0, 1, target.q, target.r);
const moved = res.state.units[0];
console.log("efter draget:", { q: moved.q, r: moved.r, index: g.index(moved.q, moved.r), col: g.index(moved.q, moved.r) % W, path: res.event.payload.path });
const vis = [...visibleTiles(res.state, 0)].map(i => i % W);
console.log("ser åt båda hållen:", vis.includes(0) && vis.includes(W - 4));

// 2. Slumpad fuzz på riktiga kartor: alla drag giltiga, ingen dubbelstapling, vyerna läcker inget
let moves = 0, errs = 0;
for (let gm = 0; gm < 60; gm++) {
  let st = createGame({ settings: { shape: "pangea", size: ["small", "medium", "large"][gm % 3], players: [2, 3, 4][gm % 3] }, seed: gm * 977 + 1 });
  const gg = gridOf(st.map);
  for (let step = 0; step < 60; step++) {
    const seat = st.currentSeat;
    for (const { id } of st.units.filter(x => x.owner === seat)) {
      const un = st.units.find(x => x.id === id);   // ett tidigare drag kan ha bytt plats med den (två krigare från start)
      if (!un) continue;
      const opts = [...reachableTiles(st, un).values()];
      if (!opts.length) continue;
      const t = opts[Math.floor(Math.random() * opts.length)];
      st = applyMove(st, seat, un.id, t.q, t.r).state; moves++;
    }
    for (const un of st.units) if (gg.index(un.q, un.r) === undefined || un.q !== gg.coord(gg.index(un.q, un.r)).q) errs++;
    const per = new Map();
    for (const un of st.units) { const k = gg.index(un.q, un.r) + (un.type === "settler" ? "c" : "m"); per.set(k, (per.get(k) ?? 0) + 1); }
    for (const v of per.values()) if (v > 1) errs++;
    for (let s = 0; s < st.settings.players; s++) {
      const v = playerView(st, s);
      if (v.map.width !== st.map.width || !v.map.wrapX) errs++;
      for (const k of Object.keys(v.map.rivers)) if (v.map.terrain[+k] == null) errs++;
    }
    st = endTurn(st, seat).state;
  }
}
console.log({ moves, errs });
