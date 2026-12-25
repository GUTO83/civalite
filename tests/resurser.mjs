// Resurser: hamnar bara på rätt terräng (och vid kusten där det krävs), finns på kartorna,
// är samma för samma seed och syns bara på rutor spelaren har utforskat.
import { generateMap } from "../src/shared/mapgen.js";
import { createGame, playerView, resourceEffects, RULES_VERSION, cityYields } from "../src/shared/game.js";
import { RESOURCES, tileResources } from "../src/shared/resources.js";
import { TECHS } from "../src/shared/techs.js";
const ALL_TECHS = Object.keys(TECHS);
import { gridOf } from "../src/shared/grid.js";
import { isSea } from "../src/shared/terrain.js";
const KNOWN = ["earlytools", "woodworking"];   // teknologierna i proven: med Träarbete syns trä

let maps = 0, bad = 0, leaks = 0;
// utströdda resurser (de som följer terrängen, place.always, prövas längre ned)
const counts = Object.fromEntries(Object.keys(RESOURCES).filter(r => !RESOURCES[r].place?.always).map(r => [r, 0]));
for (let g = 0; g < 60; g++) {
  const size = ["small", "medium", "large"][g % 3];
  const map = generateMap({ seed: 300 + g, size });
  maps++;
  const grid = gridOf(map);
  for (const [i, r] of Object.entries(map.resources)) {
    const def = RESOURCES[r];
    if (!def || !def.place.terrains.includes(map.terrain[i])) { bad++; console.log("fel terräng", r, map.terrain[i]); }
    if (def?.place.coast && !grid.neighbors(Number(i)).some(({ j }) => j !== undefined && !isSea(map.terrain[j]))) { bad++; console.log("inte vid kusten", r); }
    counts[r]++;
  }
  if (JSON.stringify(generateMap({ seed: 300 + g, size }).resources) !== JSON.stringify(map.resources)) { bad++; console.log("inte samma"); }
}
for (const [r, n] of Object.entries(counts)) if (n === 0) { bad++; console.log("finns aldrig:", r); }

for (let g = 0; g < 20; g++) {
  const state = createGame({ settings: { shape: "pangea", size: "medium", players: 2 }, seed: 500 + g });
  for (const seat of [0, 1]) {
    const view = playerView(state, seat);
    for (const i of Object.keys(view.map.resources)) if (view.map.terrain[i] == null) leaks++;
    // utforskade rutor visar resursen om spelaren har teknologin för den, annars inte
    for (const [i, r] of Object.entries(state.map.resources)) {
      const known = !RESOURCES[r].revealedBy || state.techs[seat].includes(RESOURCES[r].revealedBy);
      if (view.map.terrain[i] != null && known && view.map.resources[i] !== r) bad++;
      if (!known && view.map.resources[i]) leaks++;
    }
  }
}
// Trä följer skogen: varje skogsruta har trä (även med vilt), ingen annan ruta har det, och det
// sparas inte i kartan
let woods = 0;
for (let g = 0; g < 20; g++) {
  const map = generateMap({ seed: 1200 + g, size: "medium" });
  for (let i = 0; i < map.terrain.length; i++) {
    const has = tileResources(map, i, KNOWN).includes("wood");
    if (tileResources(map, i).includes("wood")) { bad++; console.log("trä syns utan Träarbete"); }
    if (has !== (map.terrain[i] === "forest")) { bad++; console.log("fel trä", map.terrain[i]); }
    if (has) woods++;
    if (map.resources[i] === "wood") bad++;
    // utströdda resurser syns med teknologierna (flinta utan Bronssmide, koppar med den)
    const techs = map.resources[i] === "copper" ? ALL_TECHS : ALL_TECHS.filter(t => t !== "bronzeworking");
    if (map.resources[i] && !tileResources(map, i, techs).includes(map.resources[i])) bad++;
    if (map.resources[i] === "copper" && tileResources(map, i, ALL_TECHS.filter(t => t !== "bronzeworking")).includes("copper")) { bad++; console.log("koppar syns utan Bronssmide"); }
  }
}

// Resurser som kräver en teknologi syns bara för den som har den
let hidden = 0;
RESOURCES.testmalm = { name: "Testmalm", place: { terrains: ["field"], chance: 0.5 }, revealedBy: "testteknik", look: {} };
for (let g = 0; g < 10; g++) {
  const state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 800 + g });
  state.techs = [[], ["testteknik"]];
  const ore = Object.entries(state.map.resources).filter(([, r]) => r === "testmalm").map(([i]) => i);
  if (!ore.length) { bad++; continue; }
  const v0 = playerView(state, 0), v1 = playerView(state, 1);
  for (const i of ore) {
    if (v0.map.resources[i]) leaks++;
    if (v1.map.terrain[i] != null && v1.map.resources[i] !== "testmalm") bad++;
    if (v0.map.terrain[i] != null) hidden++;
  }
}
delete RESOURCES.testmalm;
// vad en resurs ger (klick i boningsfönstret, Gustafs beslut 2026-12-05)
for (const [r, want] of [["wheat", "+1 mat per runda"], ["deer", "+1 mat per runda"], ["cattle", "+1 mat per runda"], ["flint", "Flintyxa"], ["horse", "Häst"], ["wood", "pallisad"]])
  if (!resourceEffects(r).some(t => t.includes(want))) { bad++; console.log("fel förklaring", r, resourceEffects(r)); }
// sten: stenmur (Gustafs beslut 2026-12-18)
if (!resourceEffects("stone").some(t => t.toLowerCase().includes("ringmur"))) { bad++; console.log("sten ska ge stenmur", resourceEffects("stone")); }
// trä, flinta, sten och hästar ger +1 produktion var om boningen har minst en
{
  const g0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 77 });
  const grid = gridOf(g0.map), at = g0.map.terrain.findIndex(t => t === "field");
  const city = { id: 1, owner: 0, ...grid.coord(at), size: 1 };
  const p = res => cityYields(g0.map, city, 1, res, null).production;
  if (p({ wood: 3, flint: 2 }) - p({}) !== 2) { bad++; console.log("trä och flinta ska ge +2"); }
  if (p({ copper: 2 }) - p({}) !== 1) { bad++; console.log("koppar ska ge +1 oavsett mängd"); }
  if (p({ wood: 1 }) - p({}) !== 1) { bad++; console.log("ett trä ska ge +1"); }
  if (!resourceEffects("flint").some(t => t.includes("produktion"))) { bad++; console.log("flinta: förklaringen saknar produktion"); }
  // sten: +1 produktion som trä (Gustafs beslut 2026-12-20)
  if (p({ stone: 2 }) - p({}) !== 1 || p({ stone: 1, wood: 1 }) - p({}) !== 2) { bad++; console.log("sten ska ge +1 oavsett antal"); }
  if (!resourceEffects("stone").some(t => t.includes("produktion"))) { bad++; console.log("stenens förklaring"); }
  // hästar: +1 produktion som trä (Gustafs beslut 2026-12-17)
  if (p({ horse: 2 }) - p({}) !== 1) { bad++; console.log("hästar ska ge +1 oavsett antal"); }
}
console.log({ maps, ...counts, woods, hidden, bad, leaks });
