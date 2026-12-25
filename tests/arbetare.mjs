// Arbetare: förädlar en ruta för en resurs på rutan på IMPROVE_ROUNDS rundor (även utanför gränserna,
// inte inom en annan spelares); sedan har hemboningen resursen. Går arbetaren iväg avbryts arbetet.
import { createGame } from "./hjalp-tra.mjs";   // med Träarbete från start
import { foundCity, endTurn, applyMove, startImprove, improveProblem, reachableTiles, cityTerritory,
  IMPROVE_ROUNDS, UNIT_TYPES, BUILDABLE, cityResources, resourcesOnTile } from "../src/shared/game.js";
import { tileResources as anyTileResources } from "../src/shared/resources.js";
// resurser som en spelare med startteknologierna ser
const tileResources = (map, i) => anyTileResources(map, i, KNOWN);
import { gridOf } from "../src/shared/grid.js";
const KNOWN = ["earlytools", "woodworking"];   // teknologierna i proven: med Träarbete syns trä

let games = 0, improved = 0, cancelled = 0, outsideDone = 0, bad = 0;
const expectError = (fn, why) => { try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
if (!BUILDABLE.includes("worker") || UNIT_TYPES.worker.name !== "Arbetare" || !UNIT_TYPES.worker.civilian) bad++;

for (let g = 0; g < 60; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 6100 + g });
  games++;
  const grid = gridOf(state.map);
  // en resurs under bosättaren försvinner när boningen anläggs, och boningsrutan har inga resurser (Gustafs beslut 2026-12-03)
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  const under = grid.index(settler.q, settler.r);
  state = { ...state, map: { ...state.map, resources: { ...(state.map.resources ?? {}), [under]: "flint" } } };
  state = foundCity(state, 0, settler.id).state;
  const city = state.cities[0];
  if (state.map.resources?.[under] || resourcesOnTile(state, under, ["flintknapping"]).length) { bad++; console.log("resurs kvar på boningsrutan"); }
  if (!improveProblem(state, { id: 999, owner: 0, type: "worker", q: settler.q, r: settler.r, mp: 2, home: city.id }, "flint", ["flintknapping"])) { bad++; console.log("förädling på boningsrutan gick"); }
  // en ruta med resurs inom gränsen
  const tile = cityTerritory(state.map, city).find(i => tileResources(state.map, i).length);
  if (tile === undefined) continue;
  const res = tileResources(state.map, tile)[0];
  const { q, r } = grid.coord(tile);
  // ställ en arbetare direkt på rutan
  const worker = { id: state.nextId, owner: 0, type: "worker", q, r, mp: 2 };
  state = { ...state, nextId: state.nextId + 1, units: [...state.units, worker] };

  expectError(() => startImprove(state, 0, worker.id, "inget"), "resurs som inte finns");
  expectError(() => startImprove(state, 1, worker.id, res), "inte din tur");
  const warrior = state.units.find(u => u.owner === 0 && u.type === "warrior");
  if (!improveProblem(state, warrior, res)) bad++;

  // en arbetare som vilar slutar vila när den börjar arbeta
  if ("fortify" in startImprove({ ...state, units: state.units.map(u => (u.id === worker.id ? { ...u, fortify: "done" } : u)) }, 0, worker.id, res).state.units.find(u => u.id === worker.id)) { bad++; console.log("vilar under arbetet"); }
  state = startImprove(state, 0, worker.id, res).state;
  const w = state.units.find(u => u.id === worker.id);
  if (w.mp !== 0 || w.work?.left !== IMPROVE_ROUNDS || w.work.tile !== tile) { bad++; console.log("fel start", w); }
  for (let k = 0; k < IMPROVE_ROUNDS; k++) {
    if (state.improvements[tile]) { bad++; console.log("för tidigt"); }
    state = endTurn(endTurn(state, 0).state, 1).state;
  }
  if (state.improvements[tile] !== res) { bad++; console.log("inte förädlad", state.improvements); continue; }
  if (state.units.some(u => u.id === worker.id)) { bad++; console.log("arbetaren ska vara förbrukad"); }   // Gustafs beslut 2026-12-03
  expectError(() => startImprove(state, 0, worker.id, res), "redan förädlad");
  state = endTurn(endTurn(state, 0).state, 1).state;
  if ((cityResources(state, state.cities[0], KNOWN)[res] ?? 0) < 1) { bad++; console.log("boningen får inte resursen"); }
  improved++;

  // utanför gränsen går det (Gustafs beslut 2026-12-03) för en arbetare med hemboning, och resursen går dit;
  // inte inom en annan spelares gräns, och inte för en arbetare utan hemboning
  const outside = [...Array(grid.count).keys()].find(i => !cityTerritory(state.map, city).includes(i) && tileResources(state.map, i).length);
  if (outside !== undefined) {
    const c = grid.coord(outside), r0 = tileResources(state.map, outside)[0];
    const away = { ...worker, id: 900, q: c.q, r: c.r, mp: 2, home: city.id };
    const p = improveProblem(state, away, r0, KNOWN);
    if (p) { bad++; console.log("utanför gränsen gick inte:", p); }
    else {
      let st = startImprove({ ...state, units: [...state.units, away] }, 0, 900, r0).state;
      for (let k = 0; k < IMPROVE_ROUNDS; k++) st = endTurn(endTurn(st, 0).state, 1).state;
      if ((cityResources(st, city, KNOWN)[r0] ?? 0) < 1 || st.units.some(u => u.id === 900)) { bad++; console.log("utanför gränsen: hemboningen får inte resursen"); }
      outsideDone++;
    }
    if (!improveProblem(state, { ...away, home: undefined }, r0, KNOWN)) { bad++; console.log("utan hemboning gick"); }
    const foreign = { id: 901, owner: 1, name: "Främling", q: c.q, r: c.r, size: 1, territory: [outside] };
    if (improveProblem({ ...state, cities: [...state.cities, foreign] }, away, r0, KNOWN) !== "Rutan ligger inom en annan spelares gräns") { bad++; console.log("inom annans gräns gick"); }
  }

  // avbryt: börja på en annan ruta och gå iväg
  const other = cityTerritory(state.map, city).find(i => i !== tile && tileResources(state.map, i).length);
  if (other !== undefined) {
    const c = grid.coord(other);
    // arbetaren förbrukades av förädlingen: en ny med samma id
    state = { ...state, units: [...state.units, { ...worker, q: c.q, r: c.r, mp: 2 }] };
    state = startImprove(state, 0, worker.id, tileResources(state.map, other)[0]).state;
    state = endTurn(endTurn(state, 0).state, 1).state;
    const step = [...reachableTiles(state, state.units.find(u => u.id === worker.id)).values()][0];
    if (step) {
      state = applyMove(state, 0, worker.id, step.q, step.r).state;
      if (state.units.find(u => u.id === worker.id).work) bad++;
      for (let k = 0; k < IMPROVE_ROUNDS; k++) state = endTurn(endTurn(state, 0).state, 1).state;
      if (state.improvements[other]) { bad++; console.log("avbrutet arbete blev klart"); }
      cancelled++;
    }
  }
}
// En resurs som kräver en teknologi kan bara förädlas av den som har teknologin
{
  const { RESOURCES } = await import("../src/shared/resources.js");
  RESOURCES.testmalm = { name: "Testmalm", place: { terrains: ["field"], chance: 0 }, revealedBy: "testteknik", look: {} };
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 6900 });
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const grid = gridOf(state.map), city = state.cities[0];
  const tile = cityTerritory(state.map, city).find(i => i !== grid.index(city.q, city.r) && !tileResources(state.map, i).length && state.map.terrain[i] !== "water" && state.map.terrain[i] !== "lake");
  if (tile !== undefined) {
    state = { ...state, map: { ...state.map, resources: { ...state.map.resources, [tile]: "testmalm" } } };
    const { q, r } = grid.coord(tile);
    const worker = { id: state.nextId, owner: 0, type: "worker", q, r, mp: 2 };
    state = { ...state, nextId: state.nextId + 1, units: [...state.units, worker] };
    expectError(() => startImprove(state, 0, worker.id, "testmalm"), "utan teknologin");
    state = { ...state, techs: [["woodworking", "testteknik"], ["woodworking"]] };
    try { startImprove(state, 0, worker.id, "testmalm"); } catch (e) { bad++; console.log("med teknologin gick inte", e.message); }
  } else bad++;
  delete RESOURCES.testmalm;
}
console.log({ games, improved, cancelled, outsideDone, bad });
if (outsideDone < 10) { console.log("för få fall utanför gränsen"); bad++; }

// Rutorna där en vald arbetare kan utvinna något, inom tre rutor (Gustafs önskemål 2026-12-23)
{
  const assert = (await import("node:assert/strict")).default, { extractableTiles, createGame, foundCity } = await import("../src/shared/game.js"), { gridOf } = await import("../src/shared/grid.js");
  let st = createGame({ settings: { shape: "pangea", size: "medium", players: 2 }, seed: 4711 });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const c = st.cities[0], g = gridOf(st.map), at = d => [...Array(g.count).keys()].filter(i => g.dist(g.coord(i), c) === d);
  const [two, near] = at(2), [three] = at(3), [four] = at(4), terrain = st.map.terrain.map(() => "field");
  const map = { ...st.map, terrain, rivers: {}, resources: { [two]: "wheat", [near]: "wheat", [three]: "wheat", [four]: "wheat" } };
  const w = { ...st.units[0], id: 77, owner: 0, type: "worker", q: c.q, r: c.r, home: c.id, mp: 0 }, world = { ...st, map, units: [w], improvements: {} };
  const tiles = (over = {}, unit = w, techs = ["agriculture"]) => [...extractableTiles({ ...world, ...over }, unit, techs).keys()].sort((a, b) => a - b);
  const sorted = l => [...l].sort((a, b) => a - b);
  assert.deepEqual(tiles(), sorted([two, near, three]));                                       // inte fyra rutor bort; även utan poäng kvar
  assert.deepEqual(tiles({}, w, []), []);                                                       // inte framforskat
  assert.deepEqual(tiles({ improvements: { [two]: "wheat" } }), sorted([near, three]));         // utvinns redan
  assert.deepEqual(tiles({ improvements: {}, pillaged: { [two]: "wheat" }, map: { ...map, pillaged: { [two]: "wheat" } } }), sorted([two, near, three]));   // förstörd: symbolen tillbaka fast ruinerna ligger kvar
  assert.deepEqual(tiles({ foreignBorders: [{ owner: 1, tiles: [near] }] }), sorted([two, three]));   // annan spelares gräns
  assert.deepEqual(tiles({ units: [w, { ...w, id: 78, work: { tile: three, resource: "wheat", left: 2 } }] }), sorted([two, near]));   // en annan arbetare är där
  assert.deepEqual(tiles({}, { ...w, ...g.coord(two) }).includes(two), false);                  // inte rutan den står på
  assert.deepEqual(tiles({}, { ...w, type: "warrior" }), []);
}
