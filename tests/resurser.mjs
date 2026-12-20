// Resurser: hamnar bara på rätt terräng (och vid kusten där det krävs), finns på kartorna,
// är samma för samma seed och syns bara på rutor spelaren har utforskat.
import { generateMap } from "../src/shared/mapgen.js";
import { createGame, playerView, resourceEffects, RULES_VERSION, cityYields } from "../src/shared/game.js";
import { RESOURCES, tileResources } from "../src/shared/resources.js";
import { START_TECHS, startTechs, TECHS } from "../src/shared/techs.js";
const ALL_TECHS = Object.keys(TECHS);
import { gridOf } from "../src/shared/grid.js";
import { isSea } from "../src/shared/terrain.js";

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
    const has = tileResources(map, i, START_TECHS).includes("wood");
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
  if (JSON.stringify(state.techs) !== JSON.stringify([startTechs(RULES_VERSION), startTechs(RULES_VERSION)])) { bad++; console.log("fel startteknologier"); }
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
// sten: stenmur från regelversion 50 (Gustafs beslut 2026-12-18), innan ingenting
if (resourceEffects("stone", { rulesVersion: 49 }).join() !== "Ger inget än") { bad++; console.log("v49: sten ska inte ge något", resourceEffects("stone", { rulesVersion: 49 })); }
if (!resourceEffects("stone", { rulesVersion: 50 }).some(t => t.toLowerCase().includes("ringmur"))) { bad++; console.log("v50: sten ska ge stenmur", resourceEffects("stone", { rulesVersion: 50 })); }
// regelversion 33 (Gustafs beslut 2026-12-15): trä och flinta ger +1 produktion var om boningen har minst en
{
  const g0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 77 });
  const grid = gridOf(g0.map), at = g0.map.terrain.findIndex(t => t === "field");
  const city = { id: 1, owner: 0, ...grid.coord(at), size: 1 };
  const p = (res, rules) => cityYields(g0.map, city, 1, res, null, rules).production;
  if (p({ wood: 3, flint: 2 }, 33) - p({}, 33) !== 2) { bad++; console.log("v33: trä och flinta ska ge +2"); }
  if (p({ copper: 2 }, 33) - p({}, 33) !== 1) { bad++; console.log("koppar ska ge +1 oavsett mängd"); }
  if (p({ wood: 1 }, 33) - p({}, 33) !== 1) { bad++; console.log("v33: ett trä ska ge +1"); }
  if (p({ wood: 3, flint: 2 }, 32) !== p({}, 32)) { bad++; console.log("v32: ingen produktion från resurser"); }
  if (!resourceEffects("flint", { rulesVersion: 33 }).some(t => t.includes("produktion"))) { bad++; console.log("flinta: förklaringen saknar produktion"); }
  // sten: +1 produktion som trä från regelversion 67 (Gustafs beslut 2026-12-20)
  if (p({ stone: 2 }, 67) - p({}, 67) !== 1 || p({ stone: 1, wood: 1 }, 67) - p({}, 67) !== 2) { bad++; console.log("v67: sten ska ge +1 oavsett antal"); }
  if (p({ stone: 2 }, 66) !== p({}, 66)) { bad++; console.log("v66: sten ger ingen produktion"); }
  if ([66, 67].map(rulesVersion => resourceEffects("stone", { rulesVersion }).some(t => t.includes("produktion"))).join() !== "false,true") { bad++; console.log("stenens förklaring"); }
  // hästar: +1 produktion som trä från regelversion 45 (Gustafs beslut 2026-12-17)
  if (p({ horse: 2 }, 45) - p({}, 45) !== 1) { bad++; console.log("v45: hästar ska ge +1 oavsett antal"); }
  if (p({ horse: 2 }, 44) !== p({}, 44)) { bad++; console.log("v44: hästar ger ingen produktion"); }
  if (resourceEffects("horse", { rulesVersion: 44 }).some(t => t.includes("produktion"))) { bad++; console.log("v44: hästarnas förklaring nämner produktion"); }
}
console.log({ maps, ...counts, woods, hidden, bad, leaks });
