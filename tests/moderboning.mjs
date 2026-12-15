// Moderboning (regelversion 28, Gustafs beslut 2026-12-15): en boning som anläggs av en bosättare med hemboning kostar
// hemboningen 2 mat per runda så länge båda har samma ägare, och en bosättare kan inte överlåtas. Version 27: som förut.
import { createGame, foundCity, endTurn, transferProblem, foundedUpkeep, FOUNDED_FOOD, cityTerritory } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0, games = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
for (let g = 0; g < 30 && games < 10; g++) {
  for (const rules of [27, 28, 35]) {
    let state = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g }), rulesVersion: rules };
    const grid = gridOf(state.map);
    const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
    state = foundCity(state, 0, settler.id).state;
    const mother = state.cities.find(c => c.owner === 0);
    ok(mother.founder == null, "startboningen ska inte ha moderboning");
    // en ny bosättare från moderboningen, fyra rutor bort på land
    const spot = [...Array(grid.count).keys()].find(i => ["field", "forest", "plains", "grass"].includes(state.map.terrain[i])
      && grid.dist(grid.coord(i), mother) === 4 && !state.cities.some(c => grid.dist(c, grid.coord(i)) < 4));
    if (spot === undefined) continue;
    const s2 = { id: 9000, owner: 0, type: "settler", ...grid.coord(spot), mp: 2, home: mother.id };
    // överlåta en bosättare som står inom moderboningens gräns till en annan egen boning
    const inside = cityTerritory(state.map, mother).find(i => i !== grid.index(mother.q, mother.r));
    const other = { ...mother, id: 9500, capital: false, name: "Annan", q: mother.q, r: mother.r, territory: [inside] };
    const tp = transferProblem({ ...state, cities: [...state.cities, other] }, { ...s2, ...grid.coord(inside) }, other.id);
    ok(rules >= 28 ? tp === "En bosättare kan inte överlåtas" : tp == null, `v${rules}: överlåtelse av bosättare (${tp})`);
    state = { ...state, units: [...state.units, s2] };
    state = foundCity(state, 0, s2.id).state;
    const daughter = state.cities.find(c => c.owner === 0 && c.id !== mother.id);
    const paid = rules >= 28 && rules < 35;   // version 35: kostnaden borttagen
    ok(paid ? daughter.founder === mother.id : daughter.founder == null, `v${rules}: founder ${daughter.founder}`);
    const cost = foundedUpkeep(state.cities, mother, rules);
    ok(cost === (paid ? FOUNDED_FOOD : 0), `v${rules}: moderboningen betalar ${cost}`);
    // ett spel som lyfts från 34 till 35 har founder kvar men betalar inte
    ok(foundedUpkeep(state.cities.map(c => (c.id === daughter.id ? { ...c, founder: mother.id } : c)), mother, 35) === 0, "lyft till 35 betalar ändå");
    ok(foundedUpkeep(state.cities, daughter) === 0, "dotterboningen ska inte betala");
    // annan ägare: kostnaden upphör
    const taken = state.cities.map(c => (c.id === daughter.id ? { ...c, owner: 1 } : c));
    ok(foundedUpkeep(taken, mother, rules) === 0, "övertagen dotterboning kostar fortfarande");
    // turen räknar med kostnaden: jämför moderboningens mat efter en runda med och utan dotterboningens founder
    const round = st => endTurn(endTurn(st, 0).state, 1).state;
    const fill = c => (c.id === mother.id ? { ...c, size: 2, store: 0, food: 0 } : c);
    const withCost = round({ ...state, cities: state.cities.map(fill) });
    const without = round({ ...state, cities: state.cities.map(fill).map(c => { const { founder: _f, ...rest } = c; return rest; }) });
    const total = st => { const c = st.cities.find(x => x.id === mother.id); return (c.store ?? 0) + (c.food ?? 0) + c.size * 100; };
    const diff = Math.round((total(without) - total(withCost)) * 10) / 10;
    ok(paid ? diff > 0 : diff === 0, `v${rules}: matskillnad efter en runda ${diff}`);
  }
  games++;
}
console.log(`moderboning: ${games} spel, ${checks} kontroller, bad: ${bad}`);
