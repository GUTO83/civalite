// Matbrist (Gustafs beslut 2026-12-06): består bristen när ägarens tur börjar försvinner en enhet med boningen som
// hemboning (en per tur); finns ingen krymper boningen. Ägaren får veta det i uppspelningen.
import { createGame, foundCity, endTurn, cityFood, cityResources, unitUpkeep, citySize, replayFor, growthOutlook, disbandUnit } from "../src/shared/game.js";
let checks = 0, bad = 0, games = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
for (let g = 0; g < 20 && games < 10; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3300 + g });
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  state = foundCity(state, 0, settler.id).state;
  const c0 = state.cities[0];
  const food = cityFood(state.map, c0, 1, cityResources(state, c0, []), null, 0).produced;
  // så många enheter att det blir brist: storlek 1 äter 2
  const need = Math.max(0, Math.ceil(food - 2)) + 3;
  const extra = Array.from({ length: need }, (_, k) => ({ id: 5000 + k, owner: 0, type: "warrior", q: c0.q, r: c0.r, home: c0.id }));
  state = { ...state, units: [...state.units.filter(u => u.home !== c0.id), ...extra] };
  games++;
  const before = state.units.filter(u => u.home === c0.id).length;
  ok(growthOutlook(state.map, c0, 1, cityResources(state, c0, []), null, unitUpkeep(state.units, c0)).kind === "starve", "utsikten säger inte brist");
  const events = [];
  let r = endTurn(state, 0); events.push({ id: 1, ...r.event }); state = r.state;
  r = endTurn(state, 1); events.push({ id: 2, ...r.event }); state = r.state;
  const after = state.units.filter(u => u.home === c0.id).length;
  ok(after === before - 1, `en enhet ska försvinna (${before} → ${after})`);
  ok(citySize(state.cities[0]) === citySize(c0), "boningen krympte trots enheter");
  ok(replayFor(events, 0).some(e => e.type === "starved" && e.unitType === "warrior"), "ägaren får inte veta");
  // utan enheter: krymper (från storlek 3)
  let s2 = { ...state, units: state.units.filter(u => u.home !== c0.id), cities: state.cities.map(c => ({ ...c, size: 3, food: 5 })) };
  const f2 = cityFood(s2.map, s2.cities[0], 1, cityResources(s2, s2.cities[0], []), null, 0);
  if (f2.surplus < 0) {
    s2 = endTurn(endTurn(s2, 0).state, 1).state;
    ok(citySize(s2.cities[0]) === 2, "boningen krympte inte");
  }
}
// upplösa en enhet (Gustafs önskemål 2026-12-06)
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3399 });
  const w = st.units.find(u => u.owner === 0 && u.type === "warrior");
  ok(!disbandUnit(st, 0, w.id).state.units.some(u => u.id === w.id), "enheten finns kvar");
  let threw = false; try { disbandUnit(st, 1, w.id); } catch { threw = true; }
  ok(threw, "annans tur/enhet");
}
console.log(`matbrist: ${games} spel, ${checks} kontroller, bad ${bad}`);
