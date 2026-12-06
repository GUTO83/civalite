// Att ta in en annan spelares förädling inom sin gräns – anlägga en boning eller utöka gränsen – gör relationen
// fientlig (Gustafs beslut 2026-12-06)
import { createGame, foundCity, expandBorder, relationBetween, foundRelationRisks, expandRelationRisks, borderCandidates, cityTerritory } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0, games = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
for (let g = 0; g < 20 && games < 10; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 4400 + g });
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  const grid = gridOf(state.map);
  const around = cityTerritory(state.map, { q: settler.q, r: settler.r }).filter(i => i !== grid.index(settler.q, settler.r));
  if (!around.length) continue;
  games++;
  const t = around[0];
  // spelare 1:s förädling utanför alla gränser, för en boning (77) som spelare 1 har långt bort
  const far = { id: 77, owner: 1, name: "Bort", q: 0, r: 0, size: 1, territory: [] };
  const base = { ...state, cities: [far], improvements: { [t]: "wood" }, improvedFor: { [t]: 77 } };
  ok(foundRelationRisks(base, settler, o => relationBetween(base, 0, o)).some(r => r.other === 1 && r.to === "hostile"), "varning vid anläggning");
  const after = foundCity(base, 0, settler.id).state;
  ok(relationBetween(after, 0, 1) === "hostile", "anläggning blev inte fientlig");
  ok(relationBetween(foundCity({ ...state, cities: [far] }, 0, settler.id).state, 0, 1) === "neutral", "utan förädling: neutral");
  // utöka gränsen över förädlingen
  let s2 = foundCity({ ...state, cities: [far] }, 0, settler.id).state;
  const city = s2.cities.find(c => c.owner === 0);
  const cand = [...borderCandidates(s2, city, new Set(s2.explored[0]))].find(i => !cityTerritory(s2.map, city).includes(i));
  if (cand === undefined) continue;
  s2 = { ...s2, cities: s2.cities.map(c => (c.id === city.id ? { ...c, expand: 1 } : c)), improvements: { [cand]: "wood" }, improvedFor: { [cand]: 77 } };
  ok(expandRelationRisks(s2, 0, cand, o => relationBetween(s2, 0, o)).length === 1, "varning vid utökning");
  ok(relationBetween(expandBorder(s2, 0, city.id, grid.coord(cand).q, grid.coord(cand).r).state, 0, 1) === "hostile", "utökning blev inte fientlig");
}
console.log(`anspråksgräns: ${games} spel, ${checks} kontroller, bad ${bad}`);
