import { createGame, applyMove, endTurn, reachableTiles, replayFor, visibleTiles } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
import { key, hexDist } from "../src/shared/hex.js";
let checked = 0, withSeen = 0, leaks = 0;
for (let g = 0; g < 60; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "medium", players: 3 }, seed: 1000 + g, civs: ["sweden", "rome", "france"] });
  const events = []; let id = 1;
  for (let step = 0; step < 90; step++) {
    const seat = state.currentSeat;
    for (const { id: uid } of state.units.filter(u => u.owner === seat)) {
      const u = state.units.find(x => x.id === uid);   // ett tidigare drag kan ha bytt plats med den
      if (!u) continue;
      const reach = [...reachableTiles(state, u).values()];
      if (!reach.length) continue;
      // gå mot mitten för att mötas
      reach.sort((a, b) => hexDist(a, { q: 0, r: 0 }) - hexDist(b, { q: 0, r: 0 }));
      const t = reach[Math.floor(Math.random() * Math.min(2, reach.length))];
      const vis = [0, 1, 2].map(s => visibleTiles(state, s));
      const res = applyMove(state, seat, u.id, t.q, t.r);
      // kontrollera seenBy mot synlighet före draget
      const idx = gridOf(state.map);
      res.event.payload.path.forEach(([q, r], i) => {
        for (let s = 0; s < 3; s++) if (s !== seat && vis[s].has(idx.index(q, r)) !== res.event.payload.seenBy[i].includes(s)) throw new Error("seenBy fel");
      });
      events.push({ id: id++, ...res.event });
      state = res.state;
    }
    const e = endTurn(state, seat); events.push({ id: id++, ...e.event }); state = e.state;
    for (let s = 0; s < 3; s++) {
      const rep = replayFor(events, s);
      for (const ev of rep) {
        checked++;
        const src = events.find(x => x.id === ev.id);
        if (ev.type === "desert") {   // det enda egna: öknen tog hälsa när spelaren avslutade sin tur (regelversion 108)
          if (src.seat !== s || src.type !== "end_turn" || ev.unit.owner !== s) throw new Error("någon annans öken");
          continue;
        }
        if (src.seat === s) throw new Error("eget drag med");
        // platsbyte (två egna krigare): den andra figurens väg har egen seenBy
        const seen = ev.unit?.id === src.payload.swap?.unit?.id ? src.payload.swap.seenBy : src.payload.seenBy;
        ev.path.forEach((p, i) => { if (p && !seen[i].includes(s)) leaks++; if (p) withSeen++; });
        if (ev.path.every(p => !p)) throw new Error("tomt drag med");
      }
    }
  }
}
console.log({ checked, withSeen, leaks });
if (leaks) process.exitCode = 1;
