// Förråd: bara förädlade rutor inom boningens gräns ger resurser, 1 enhet per ruta och runda,
// och bara av resursen rutan förädlats för. Andra spelare ser inte förrådet.
import { createGame, foundCity, endTurn, playerView, cityStorageIncome, cityTerritory } from "../src/shared/game.js";
import { tileResources as anyTileResources } from "../src/shared/resources.js";
import { START_TECHS } from "../src/shared/techs.js";
// resurser som en spelare med startteknologierna ser
const tileResources = (map, i) => anyTileResources(map, i, START_TECHS);
import { gridOf } from "../src/shared/grid.js";

let games = 0, checked = 0, bad = 0, leaks = 0;
for (let g = 0; g < 60; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 4000 + g });
  games++;
  if (JSON.stringify(state.improvements) !== "{}") bad++;
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = state.cities[0];
  const grid = gridOf(state.map);
  // utan förädling: inget
  state = endTurn(endTurn(state, 0).state, 1).state;
  if (state.cities[0].storage) { bad++; console.log("förråd utan förädling"); }

  // förädla alla rutor med resurser inom gränsen, plus en ruta utanför och en med fel resurs
  const improvements = {}, want = {};
  for (const i of cityTerritory(state.map, city)) {
    const res = tileResources(state.map, i);
    if (!res.length) continue;
    improvements[i] = res[0];
    want[res[0]] = (want[res[0]] ?? 0) + 1;
  }
  const outside = [...Array(grid.count).keys()].find(i => grid.dist(grid.coord(i), city) > 2 && tileResources(state.map, i).length);
  if (outside !== undefined) improvements[outside] = tileResources(state.map, outside)[0];
  const plain = cityTerritory(state.map, city).find(i => !tileResources(state.map, i).length);
  if (plain !== undefined) improvements[plain] = "wheat";   // rutan har inget vete: ger inget
  state = { ...state, improvements };
  if (JSON.stringify(cityStorageIncome(state.map, state.cities[0], improvements, START_TECHS)) !== JSON.stringify(want)) { bad++; console.log("fel inkomst", want); }
  for (let r = 0; r < 3; r++) state = endTurn(endTurn(state, 0).state, 1).state;
  const storage = state.cities[0].storage ?? {};
  for (const [r, n] of Object.entries(want)) if (storage[r] !== 3 * n) { bad++; console.log("fel förråd", r, storage[r], n); }
  if (Object.keys(storage).length !== Object.keys(want).length) bad++;
  if (Object.keys(want).length) checked++;

  // andra ser inte förrådet; förädlade rutor syns bara om de är utforskade
  const other = playerView(state, 1);
  for (const c of other.cities) if ("storage" in c) leaks++;
  for (const i of Object.keys(other.map.improvements)) if (other.map.terrain[i] == null) leaks++;
  if (!("storage" in playerView(state, 0).cities[0]) && Object.keys(want).length) bad++;
}
console.log({ games, checked, bad, leaks });
