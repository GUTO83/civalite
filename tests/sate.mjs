// Säte (Gustafs beslut 2026-12-06): första boningen blir säte; med fler boningar kan sätet flyttas, det tar en tur
import { createGame, foundCity, endTurn, setCapital, capitalProblem, isCapital, playerView, captureCity, foundCityProblem } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0, games = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
const expectError = (f, m) => { try { f(); ok(false, "inget fel: " + m); } catch { ok(true); } };
for (let g = 0; g < 20 && games < 10; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9900 + g });
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  state = foundCity(state, 0, settler.id).state;
  const a = state.cities[0];
  ok(a.capital === true && isCapital(state.cities, a), "första boningen är inte säte");
  expectError(() => setCapital(state, 0, a.id), "redan säte");
  // en andra boning: en nybyggare en bit bort
  const grid = gridOf(state.map);
  let spot = null;
  for (let i = 0; i < grid.count && !spot; i++) {
    const { q, r } = grid.coord(i);
    const u = { id: state.nextId, owner: 0, type: "settler", q, r, mp: 2 };
    if (!foundCityProblem({ ...state, units: [...state.units, u] }, u)) spot = u;
  }
  if (!spot) continue;
  games++;
  state = foundCity({ ...state, nextId: state.nextId + 1, units: [...state.units, spot] }, 0, spot.id).state;
  const b = state.cities.find(c => c.id !== a.id && c.owner === 0);
  ok(!b.capital && !isCapital(state.cities, b), "andra boningen blev säte");
  ok(!capitalProblem(state, 0, b.id), "kan inte flytta sätet");
  expectError(() => setCapital(state, 1, b.id), "inte din tur");
  state = setCapital(state, 0, b.id).state;
  ok(isCapital(state.cities, state.cities.find(c => c.id === a.id)), "sätet flyttade direkt");
  state = endTurn(state, 0).state;
  ok(isCapital(state.cities, state.cities.find(c => c.id === a.id)), "sätet flyttade vid turslut (ska vid nästa tur)");
  state = endTurn(state, 1).state;
  const b2 = state.cities.find(c => c.id === b.id), a2 = state.cities.find(c => c.id === a.id);
  ok(isCapital(state.cities, b2) && !isCapital(state.cities, a2) && !b2.capitalPending, "sätet flyttade inte");
  // andra spelare ser sätet
  ok(playerView(state, 1).cities.filter(c => c.owner === 0).every(c => !!c.capital === (c.id === b.id) || !c.capital), "vyn");
  // tas sätet räknas den äldsta kvarvarande som säte
  const ti = grid.index(b2.q, b2.r);
  const homed = { ...state, units: [...state.units, { id: 7777, owner: 0, type: "warrior", q: a2.q, r: a2.r, home: b.id }] };
  const after = captureCity({ ...homed, currentSeat: 1 }, 1, ti, "take").state;
  ok(after.units.find(u => u.id === 7777)?.home === a.id, "enheten fick inte sätet som hemboning");
  const razed = captureCity({ ...homed, currentSeat: 1 }, 1, ti, "raze").state;
  ok(razed.units.find(u => u.id === 7777)?.home === a.id, "enheten fick inte sätet som hemboning (raserad)");
  const taken = after.cities.find(c => c.id === b.id);
  ok(!taken.capital, "intaget säte behåller stjärnan");
  ok(isCapital(after.cities, after.cities.find(c => c.id === a.id)), "äldsta boningen blir inte säte");
}
console.log(`säte: ${games} spel, ${checks} kontroller, bad ${bad}`);
