// Varning för krig när man går in på en annans gräns, även där den andras boning inte är utforskad (Claudes rättelse
// 2026-12-10): vyn skickar då gränsrutorna (foreignBorders) så att varningen i webbläsaren stämmer med servern.
import { createGame, foundCity, playerView, moveRelationRisks, attackRelationRisks, borderOwners, cityTerritory } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0;
const ok = (c, why) => { if (!c) { bad++; console.log("FEL:", why); } };
for (let g = 0; g < 10; g++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 8800 + g });
  const grid = gridOf(st.map);
  const settler = st.units.find(u => u.owner === 1 && u.type === "settler");
  st = foundCity({ ...st, currentSeat: 1 }, 1, settler.id).state;
  const city = st.cities.find(c => c.owner === 1), center = grid.index(city.q, city.r);
  const edge = cityTerritory(st.map, city).find(i => i !== center);
  // spelare 0 har bara utforskat en gränsruta, inte boningens ruta
  st = { ...st, explored: st.explored.map((e, s) => (s === 0 ? [...new Set([...e.filter(i => i !== center), edge])].sort((a, b) => a - b) : e)) };
  const view = playerView(st, 0);
  if (view.cities.some(c => c.owner === 1)) continue;   // boningen syntes ändå (spelare 0 ser den)
  cases++;
  ok(view.foreignBorders.some(b => b.owner === 1 && b.tiles.includes(edge) && !b.tiles.includes(center)), "gränsrutan saknas i vyn");
  ok(borderOwners(view).get(edge) === 1 && borderOwners(st).get(edge) === 1, "vyn och servern är oense om gränsen");
  // anfall mot en figur på gränsrutan: krig (inte bara fientlighet), och varning även om relationen redan är fientlig
  const { q: eq, r: er } = grid.coord(edge);
  const withFoe = { ...view, units: [...view.units, { id: 777, owner: 1, type: "warrior", q: eq, r: er }] };
  ok(attackRelationRisks(withFoe, 0, eq, er, () => "hostile").some(r => r.other === 1 && r.to === "war"), "anfall inom gränsen: ingen varning om krig");
  const from = grid.neighbors(edge).map(n => n.j).find(j => j !== undefined && borderOwners(st).get(j) == null);
  if (from === undefined) continue;
  const path = [from, edge].map(i => { const c = grid.coord(i); return [c.q, c.r]; });
  ok(moveRelationRisks(view, 0, path, () => "neutral").some(r => r.other === 1 && r.to === "war"), "ingen varning om krig");
}
ok(cases > 0, "inget fall att prova");
console.log(`gransvarning: ${cases} fall, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
