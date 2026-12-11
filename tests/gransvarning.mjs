// Varning för krig när man går in på en annans gräns, även där den andras boning inte är utforskad (Claudes rättelse
// 2026-12-10): vyn skickar då gränsrutorna (foreignBorders) så att varningen i webbläsaren stämmer med servern.
import { createGame, foundCity, playerView, moveRelationRisks, attackRelationRisks, borderOwners, cityTerritory, applyDiplomacy, respondProposal,
  hasPassage, diplomacyChoices, relationBetween, worsenRelation, applyMove } from "../src/shared/game.js";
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

// Fri passage (Gustafs önskemål 2026-12-11): begärs vid Neutral eller Vänlig, den andra accepterar; då blir det inte krig när
// den som begärt går in i den andras gräns. Inte ömsesidigt. Försvinner om relationen blir fientlig eller krig.
{
  let passCases = 0;
  for (let g = 0; g < 20 && passCases < 3; g++) {
    let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 8900 + g });
    const grid = gridOf(st.map);
    const settler = st.units.find(u => u.owner === 1 && u.type === "settler");
    st = foundCity({ ...st, currentSeat: 1 }, 1, settler.id).state;
    const city = st.cities.find(c => c.owner === 1);
    const land = ["field", "tundra", "desert", "forest"];
    const edge = cityTerritory(st.map, city).find(i => grid.index(city.q, city.r) !== i && land.includes(st.map.terrain[i])
      && grid.neighbors(i).some(n => n.j !== undefined && borderOwners(st).get(n.j) == null && ["field", "tundra", "desert", "forest"].includes(st.map.terrain[n.j])));
    if (edge === undefined) continue;
    const from = grid.neighbors(edge).map(n => n.j).find(j => j !== undefined && borderOwners(st).get(j) == null && ["field", "tundra", "desert", "forest"].includes(st.map.terrain[j]));
    if (from === undefined || st.units.some(u => [from, edge].includes(grid.index(u.q, u.r)))) continue;
    passCases++;
    st = { ...st, currentSeat: 0, met: [[1], [0]], units: [...st.units, { id: 900, owner: 0, type: "warrior", ...grid.coord(from), mp: 3 }] };
    ok(diplomacyChoices("neutral").some(c => c.id === "requestPassage") && diplomacyChoices("friendly").some(c => c.id === "requestPassage"), "valet saknas vid neutral/vänlig");
    let r = applyDiplomacy(st, 0, 1, "requestPassage");
    const pid = r.state.proposals.at(-1).id;
    r = respondProposal({ ...r.state, currentSeat: 1 }, 1, pid, true);
    let s2 = { ...r.state, currentSeat: 0 };
    ok(hasPassage(s2, 0, 1) && !hasPassage(s2, 1, 0), "fri passage ska gälla bara åt ett håll");
    ok(relationBetween(s2, 0, 1) === "friendly", "accepterad fri passage vid neutral ger inte vänlig");
    ok(!diplomacyChoices("friendly", s2, 0, 1).some(c => c.id === "requestPassage"), "kan begära fri passage igen");
    const { q, r: rr } = grid.coord(edge), path = [from, edge].map(i => { const c = grid.coord(i); return [c.q, c.r]; });
    ok(moveRelationRisks(playerView(s2, 0), 0, path, () => "friendly").length === 0, "varning trots fri passage");
    ok(relationBetween(applyMove(s2, 0, 900, q, rr).state, 0, 1) === "friendly", "krig trots fri passage");
    // vid Vänlig ändras relationen inte av fri passage
    const f0 = { ...st, relations: { "0-1": "friendly" } };
    const fr = applyDiplomacy(f0, 0, 1, "requestPassage");
    ok(relationBetween(respondProposal({ ...fr.state, currentSeat: 1 }, 1, fr.state.proposals.at(-1).id, true).state, 0, 1) === "friendly", "vänlig ändrades");
    ok(relationBetween(applyMove(st, 0, 900, q, rr).state, 0, 1) === "war", "inget krig utan fri passage");
    ok(!hasPassage(worsenRelation(s2, 1, 0, "hostile"), 0, 1), "fri passage kvar fast relationen blev fientlig");
  }
  ok(passCases > 0, "inget fall för fri passage");
}
console.log(`gransvarning: ${cases} fall, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
