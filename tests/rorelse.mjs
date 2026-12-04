// Förflyttning (Gustafs beslut 2026-12-03): en enhet går bara in på en ruta om poängen räcker,
// utom första steget med alla poäng kvar (skog/kulle med flod kostar 3, enheterna har 2).
import { createGame, reachableTiles, tileMoveCost, hasRiver, applyMove, endTurn, playerView, facingAngle, hasFreshWater } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let checks = 0, bad = 0, dear3 = 0, bonusChecks = 0;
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

  // extrasteget längs floden (Gustafs beslut 2026-12-04): ett steg utöver poängen, en gång per tur, bara längs floden
  const along = i => grid.neighbors(i).filter(({ j, d }) => j !== undefined && cost(j) != null && base.map.rivers?.[i]?.includes(d)).map(({ j }) => j);
  let chain = null;
  for (const a of all) {
    if (cost(a) == null) continue;
    for (const b of along(a)) for (const c of along(b)) for (const d of along(c)) for (const e of along(d)) {
      if (new Set([a, b, c, d, e]).size === 5 && !chain) chain = [a, b, c, d, e];
    }
  }
  if (chain) {
    bonusChecks++;
    const [a, b, c, d, e] = chain, at = i => grid.coord(i);
    const wr = (i, mp, extra = {}) => ({ id: 5, owner: 0, type: "warrior", ...at(i), mp, ...extra });
    const reach = u => reachableTiles({ ...state, units: [u] }, u);
    const r2 = reach(wr(a, 2));
    ok(r2.has(c) && !r2.get(c).bonus, "poängen räcker till två flodsteg");
    ok(r2.has(d) && r2.get(d).bonus, "ett flodsteg till utöver poängen");
    ok(!r2.has(e) || r2.get(e).path.length < 5, "femte flodrutan nås inte med ett extrasteg");
    const moved = applyMove({ ...state, currentSeat: 0, units: [wr(a, 2)] }, 0, 5, at(d).q, at(d).r).state.units[0];
    ok(moved.mp === 0 && moved.riverStep === true, "extrasteget används upp (mp 0, riverStep)");
    ok(reach(moved).size === 0, "inget mer steg samma tur");
    // slut på poäng men extrasteget kvar: ett steg längs floden, men inte ut från floden
    const zero = reach(wr(b, 0));
    ok(zero.has(c) && zero.get(c).bonus, "0 poäng kvar: ett flodsteg går");
    ok([...zero.keys()].every(i => along(b).includes(i)), "0 poäng: bara längs floden");
    ok(reach(wr(b, 0, { riverStep: true })).size === 0, "0 poäng, extrasteget använt: inget");
    // ny tur återställer extrasteget (spelare 1 avslutar, sedan spelare 0:s tur igen)
    const tw = { ...state, currentSeat: 0, units: [{ ...moved }, { id: 6, owner: 1, type: "warrior", q: 0, r: 0 }] };
    const t1 = endTurn(tw, 0).state, t0 = endTurn(t1, 1).state;
    const back = t0.units.find(u => u.id === 5);
    ok(back && !("riverStep" in back) && back.mp === 2, "ny tur: extrasteget är tillbaka");
  }

  // in på en flodruta utifrån: inget extrasteg efteråt (Gustafs beslut 2026-12-04)
  for (const a of all) {
    if (cost(a) == null || hasRiver(base.map, a)) continue;
    const into = grid.neighbors(a).find(({ j }) => j !== undefined && hasRiver(base.map, j) && cost(j) != null && cost(j) >= 2);
    if (!into) continue;
    const there = into.j, mk = (i, mp, extra = {}) => ({ id: 8, owner: 0, type: "warrior", ...grid.coord(i), mp, ...extra });
    const w = mk(a, 2);
    const fromOut = reachableTiles({ ...state, units: [w] }, w);
    ok(fromOut.has(there) && !fromOut.get(there).bonus, "in på flodruta utifrån med alla poäng");
    // inga fler rutor via den: allt som nås går via rutor som figuren når utan att gå in på flodrutan först
    ok([...fromOut.values()].every(t => !t.path.slice(1, -1).includes(undefined) && (!t.path.slice(1).some(([q, r]) => grid.index(q, r) === there) || t.i === there)), "inte vidare efter flodrutan");
    const m = applyMove({ ...state, currentSeat: 0, units: [w] }, 0, 8, grid.coord(there).q, grid.coord(there).r).state.units[0];
    ok(m.mp === 0 && m.viaRiver === false && !m.riverStep, "står på flodrutan utan poäng");
    ok(reachableTiles({ ...state, units: [m] }, m).size === 0, "inget extrasteg efter inträde på flodruta");
    bonusChecks++;
    break;
  }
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
console.log(`rörelse: ${checks} kontroller (kostnad 3: ${dear3}, extrasteg längs flod: ${bonusChecks}), bad ${bad}`);
