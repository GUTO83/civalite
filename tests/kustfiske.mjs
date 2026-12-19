// Fiske på kustvatten (Gustafs önskemål 2026-12-09): arbetare med Fiske går på kustvatten och, från regelversion 6, sjöar (inte hav), och
// fisk kan utvinnas där som vilt: arbetaren förbrukas och boningen får 1 fisk (1 mat per runda).
import { isSea } from "../src/shared/terrain.js";
import { createGame, foundCity, endTurn, startImprove, reachableTiles, unitMoveCost, cityResources, cityTerritory,
  IMPROVE_ROUNDS } from "../src/shared/game.js";
import { RESOURCES } from "../src/shared/resources.js";
import { START_TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0, furtherCases = 0;
const ok = (c, why) => { if (!c) { bad++; console.log("FEL:", why); } };
ok(RESOURCES.fish.cityFood === 1 && RESOURCES.fish.improvement === "boat", "fisk ger mat som vilt");
for (let g = 0; g < 40 && cases < 8; g++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7700 + g });
  const grid = gridOf(st.map);
  const settler = st.units.find(u => u.owner === 0 && u.type === "settler");
  st = foundCity(st, 0, settler.id).state;
  const city = st.cities[0];
  const coast = cityTerritory(st.map, city).find(i => st.map.terrain[i] === "coast");
  if (coast === undefined) continue;
  const land = grid.neighbors(coast).map(n => n.j).find(j => j !== undefined && ["field", "desert", "tundra"].includes(st.map.terrain[j])
    && !st.units.some(u => grid.index(u.q, u.r) === j) && j !== grid.index(city.q, city.r));
  if (land === undefined) continue;
  cases++;
  const worker = { id: st.nextId, owner: 0, type: "worker", ...grid.coord(land), mp: 2, home: city.id };
  const warrior = { ...worker, id: st.nextId + 1, type: "warrior", hp: 10 };
  const fishers = { ...st, nextId: st.nextId + 2, techs: [[...START_TECHS, "fishing"], [...START_TECHS]] };
  const at = (s, u) => reachableTiles(s, u).has(coast);
  ok(!at({ ...fishers, techs: [[...START_TECHS], [...START_TECHS]], units: [...st.units, worker] }, worker), "utan Fiske: inte ut på vattnet");
  ok(at({ ...fishers, units: [...st.units, worker] }, worker), "med Fiske: arbetaren går ut på kustvattnet");
  ok(!at({ ...fishers, units: [...st.units, warrior] }, warrior), "krigaren går inte på vattnet");
  // ut på vattnet kostar som in på en flodruta (regelversion 3): med 2 poäng når arbetaren bara första vattenrutan;
  // i version 2 kostade det 1, så att den nådde en kustruta till
  const further = grid.neighbors(coast).map(n => n.j).find(j => j !== undefined && st.map.terrain[j] === "coast"
    && !grid.neighbors(land).some(n => n.j === j)
    // inte heller nåbar över land: ett steg på land och sedan ut
    && !grid.neighbors(land).some(n => n.j !== undefined && !isSea(st.map.terrain[n.j]) && grid.neighbors(n.j).some(m => m.j === j)));
  const w = { ...fishers, units: [...st.units, worker] };
  // bara fall där steget ut på vattnet kostar som vanligt (en väg på landrutan kan göra det billigare)
  if (further !== undefined && reachableTiles({ ...w, rulesVersion: 3 }, worker).get(coast)?.left === 0) { furtherCases++;
    ok(reachableTiles({ ...w, rulesVersion: 2 }, worker).has(further), "version 2: två steg på vattnet");
    ok(!reachableTiles({ ...w, rulesVersion: 3 }, worker).has(further) && at({ ...w, rulesVersion: 3 }, worker), "version 3: bara första vattenrutan");
  }
  const ocean = st.map.terrain.findIndex(t => t === "water"), lake = st.map.terrain.findIndex(t => t === "lake");
  ok(unitMoveCost(fishers, worker, ocean) == null, "inte på havet");
  // sjön: bara från regelversion 6
  ok(lake < 0 || (unitMoveCost({ ...fishers, rulesVersion: 5 }, worker, lake) == null && unitMoveCost({ ...fishers, rulesVersion: 6 }, worker, lake) === 1), "sjön i fel version");
  ok(unitMoveCost({ map: st.map, techs: [...START_TECHS, "fishing"] }, worker, coast) === 1, "vyn (egna teknologier) fungerar också");
  // utvinna fisk på kustrutan
  const fishMap = { ...st.map, resources: { ...(st.map.resources ?? {}), [coast]: "fish" } };
  const boat = { ...worker, ...grid.coord(coast) };
  let s = { ...fishers, map: fishMap, units: [...st.units, boat], currentSeat: 0 };
  s = startImprove(s, 0, boat.id, "fish").state;
  for (let k = 0; k < IMPROVE_ROUNDS; k++) s = endTurn(endTurn(s, 0).state, 1).state;
  ok(s.improvements?.[coast] === "fish" && !s.units.some(u => u.id === boat.id), "fisken utvunnen, arbetaren förbrukad");
  ok(cityResources(s, s.cities[0], s.techs[0]).fish === 1, "boningen har 1 fisk");
}
// sjöar (regelversion 6, Gustafs önskemål 2026-12-10): arbetare med Fiske går ut på en sjö på flotte, och det kostar som in på en
// flodruta; i äldre spel går det inte
let lakeCases = 0;
for (let g = 0; g < 60 && lakeCases < 5; g++) {
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9100 + g });
  const grid = gridOf(st.map);
  const lake = st.map.terrain.findIndex(t => t === "lake");
  if (lake < 0) continue;
  const land = grid.neighbors(lake).map(n => n.j).find(j => j !== undefined && ["field", "desert", "tundra", "forest"].includes(st.map.terrain[j])
    && !(st.map.rivers?.[j]) && !st.units.some(u => grid.index(u.q, u.r) === j));
  if (land === undefined) continue;
  lakeCases++;
  const worker = { id: 9999, owner: 0, type: "worker", ...grid.coord(land), mp: 2 };
  const w = { ...st, units: [...st.units, worker], techs: [[...START_TECHS, "fishing"], [...START_TECHS]] };
  const r6 = reachableTiles({ ...w, rulesVersion: 6 }, worker).get(lake);
  ok(r6 && r6.left === 0, `version 6: ut på sjön för 2 poäng (${JSON.stringify(r6 && { left: r6.left })})`);
  ok(!reachableTiles({ ...w, rulesVersion: 5 }, worker).has(lake), "version 5: inte ut på sjön");
  ok(!reachableTiles({ ...w, rulesVersion: 6, techs: [[...START_TECHS], [...START_TECHS]] }, worker).has(lake), "sjö utan Fiske");
}
ok(lakeCases > 0, "ingen sjö att prova");
console.log(`kustfiske: ${cases} fall (${furtherCases} med vatten längre ut), bad ${bad}`);
if (cases < 3) { bad++; console.log("för få fall"); }
process.exitCode = bad ? 1 : 0;
