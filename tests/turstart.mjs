// Resultat när en tur börjar (Gustafs beslut 2026-12-04): klar produktion, forskning, tillväxt och
// arbetares arbete syns först när ägarens nästa tur börjar, inte direkt när hen avslutar sin tur.
import { createGame, foundCity, endTurn, setCityBuild, startRoad, cityTerritory } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
for (let g = 0; g < 20; g++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 1200 + g });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = st.cities[0];
  st = setCityBuild(st, 0, city.id, "worker").state;
  st = { ...st, cities: st.cities.map(c => ({ ...c, production: 50 })) };
  const before = st.units.length, prod = st.cities[0].production;
  const r1 = endTurn(st, 0).state;                       // spelare 1 avslutar: ingenting för spelare 1 än
  ok(r1.units.length === before && r1.cities[0].production === prod && r1.cities[0].build === "worker", "ingen produktion förrän turen börjar");
  const r2 = endTurn(r1, 1).state;                       // spelare 2 avslutar: spelare 1:s tur börjar
  ok(r2.units.length === before + 1 && r2.cities[0].build == null, "klar produktion när turen börjar");
  // arbetet: en arbetare som bygger väg räknar ned först när turen börjar
  const grid = gridOf(st.map);
  const spot = cityTerritory(st.map, city).find(i => i !== grid.index(city.q, city.r) && !st.map.rivers?.[i]?.length && ["field", "forest", "hill"].includes(st.map.terrain[i]));
  if (spot !== undefined) {
    const w = { id: 900, owner: 0, type: "worker", ...grid.coord(spot), mp: 2 };
    let s = { ...st, techs: st.techs.map((t, i) => (i === 0 ? [...t, "roadbuilding"] : t)), units: [...st.units, w], currentSeat: 0 };
    try { s = startRoad(s, 0, 900).state; } catch { continue; }
    const a = endTurn(s, 0).state.units.find(u => u.id === 900);
    ok(a.work?.left === s.units.find(u => u.id === 900).work.left, "arbetet räknas inte ned direkt");
    const b = endTurn(endTurn(s, 0).state, 1).state.units.find(u => u.id === 900);
    ok(!b.work || b.work.left < s.units.find(u => u.id === 900).work.left, "arbetet räknas ned när turen börjar");
  }
}
console.log(`turstart: ${checks} kontroller, bad ${bad}`);
