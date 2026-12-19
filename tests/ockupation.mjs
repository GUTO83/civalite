// En fiendes stridande figur (krig) på en av boningens rutor: rutan ger varken mat eller produktion (Gustafs önskemål 2026-12-06)
import { createGame, foundCity, endTurn, cityYields, cityTiles, tileYields, enemyOccupied } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0, games = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
for (let g = 0; g < 30 && games < 12; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 8800 + g });
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  state = foundCity(state, 0, settler.id).state;
  const city = state.cities[0], grid = gridOf(state.map), center = grid.index(city.q, city.r);
  const tile = cityTiles(state.map, city).find(i => i !== center && (tileYields(state.map, i).food + tileYields(state.map, i).production) > 0);
  if (tile === undefined) continue;
  games++;
  const { q, r } = grid.coord(tile), y = tileYields(state.map, tile);
  const enemy = { id: 9000, owner: 1, type: "warrior", q, r };
  const base = cityYields(state.map, city);
  for (const [rel, worker, hit] of [["war", false, true], ["hostile", false, false], ["neutral", false, false], ["war", true, false]]) {
    const s = { ...state, units: [...state.units, { ...enemy, type: worker ? "worker" : "warrior" }], relations: { "0-1": rel } };
    const blocked = enemyOccupied(s, 0), yy = cityYields(s.map, city, 1, null, blocked);
    ok(blocked.has(tile) === hit, `ockuperad ${rel} arbetare=${worker}`);
    ok(hit ? yy.food === base.food - y.food && yy.production === base.production - y.production : yy.food === base.food, `avkastning ${rel}`);
  }
  // vid turens början får boningen mindre mat (spelare 0 avslutar, 1 avslutar, 0 börjar)
  const full = { ...state, cities: state.cities.map(c => ({ ...c, store: 5 })) };   // mat i förrådet: skillnaden syns även på en mager plats
  const s = { ...full, units: [...state.units, enemy], relations: { "0-1": "war" } };
  const a = endTurn(endTurn(s, 0).state, 1).state.cities[0], b = endTurn(endTurn(full, 0).state, 1).state.cities[0];
  if (y.food > 0) ok((a.food ?? 0) + (a.store ?? 0) < (b.food ?? 0) + (b.store ?? 0) || a.size < b.size, "turen räknar inte ockupationen");
  // vyn: relationTo
  ok(enemyOccupied({ map: state.map, units: [enemy], relationTo: () => "war" }, 0).has(tile), "relationTo");
}
console.log(`ockupation: ${games} spel, ${checks} kontroller, bad ${bad}`);
