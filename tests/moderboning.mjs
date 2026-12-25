// En bosättare kan inte överlåtas till en annan boning (Gustafs beslut 2026-12-15)
import { createGame, foundCity, transferProblem, cityTerritory } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
for (let g = 0; g < 10; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g });
  const grid = gridOf(state.map);
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const mother = state.cities.find(c => c.owner === 0), inside = cityTerritory(state.map, mother).find(i => i !== grid.index(mother.q, mother.r));
  const other = { ...mother, id: 9500, capital: false, name: "Annan", territory: [inside] }, world = { ...state, cities: [...state.cities, other] };
  const unit = type => ({ id: 9000, owner: 0, type, ...grid.coord(inside), mp: 2, home: mother.id });
  ok(transferProblem(world, unit("settler"), other.id) === "En bosättare kan inte överlåtas", "bosättaren");
  ok(transferProblem(world, unit("worker"), other.id) == null, "arbetaren går att överlåta");
}
console.log(`moderboning: ${checks} kontroller, bad: ${bad}`);
