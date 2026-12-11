// Gränsen växer: vid storlek 2, 4, 6 … (regelversion 2, 2026-12-10; version 1: 2, 3, 4 …) första gången får boningen välja en ruta intill gränsen
// som inte hör till någon boning; rutans mat och produktion går till boningen.
import { createGame, foundCity, endTurn, playerView, cityTerritory, cityYields, borderCandidates, expandBorder, BORDER_REACH,
  growsBorderAt, growthNeeded, tileYields } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let checks = 0, bad = 0, leaks = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
// version 1: varje ny storlek från 2; version 2: jämna storlekar (Gustafs önskemål 2026-12-10)
const v1 = { rulesVersion: 1 }, v2 = { rulesVersion: 2 };
ok([2, 3, 4, 5, 6].every(n => growsBorderAt(n, v1)) && !growsBorderAt(1, v1), "version 1: varje storlek");
ok([2, 4, 6, 8].every(n => growsBorderAt(n, v2)) && ![1, 3, 5, 7].some(n => growsBorderAt(n, v2)), "version 2: jämna storlekar");

let games = 0;
for (let g = 0; g < 30; g++) {
  // jämna g: regelversion 1 (pågående spel), udda: den nya
  const v = g % 2 ? 2 : 1;
  let st = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g }), rulesVersion: v };
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const grid = gridOf(st.map);
  const id = st.cities[0].id;
  const city = () => st.cities.find(c => c.id === id);
  // låt boningen nå nästa storlek genom att fylla på maten precis innan turslut
  const growTo = size => {
    for (let n = 0; (city().size ?? 1) < size; n++) {
      if (n > 20) throw new Error(`boningen växer inte till ${size} (v${v}, nu ${city().size})`);
      st = { ...st, cities: st.cities.map(c => (c.id === id ? { ...c, food: growthNeeded(c.size ?? 1) + 500 } : c)) };
      st = endTurn(endTurn(st, 0).state, 1).state;
    }
  };
  ok(!(city().expand > 0), "storlek 1: ingen ny ruta");
  growTo(2);
  ok(city().expand === 1, "storlek 2: en ruta att välja");
  growTo(3);
  ok(city().expand === (v === 1 ? 2 : 1), "storlek 3: en till i version 1, ingen i version 2");
  if (v === 2) { growTo(4); ok(city().expand === 2, "version 2, storlek 4: en till"); }
  // välj en ruta: inte för långt bort, inte en annans boning
  const cands = borderCandidates(st, city(), new Set(st.explored[0]));
  ok(cands.size > 0, "det finns rutor att välja");
  const before = cityYields(st.map, city());
  const pick = [...cands][0];
  for (const i of cands) ok(cityTerritory(st.map, city()).some(t => grid.neighbors(t).some(n => n.j === i)), "kandidaten ligger intill gränsen");
  const far = [...Array(grid.count).keys()].find(i => grid.dist(grid.coord(i), city()) >= 4 && st.map.terrain[i] != null);
  expectError(() => expandBorder({ ...st, currentSeat: 0 }, 0, id, grid.coord(far).q, grid.coord(far).r), "ruta långt bort");
  expectError(() => expandBorder({ ...st, currentSeat: 1 }, 1, id, grid.coord(pick).q, grid.coord(pick).r), "inte ens tur / inte ens boning");
  // en annan boning: dess område går inte att ta
  const other = { id: 999, owner: 1, name: "X", ...grid.coord(pick), size: 1, territory: [pick] };
  ok(!borderCandidates({ ...st, cities: [...st.cities, other] }, city(), new Set(st.explored[0])).has(pick), "inte en annan bonings ruta");
  st = expandBorder({ ...st, currentSeat: 0 }, 0, id, grid.coord(pick).q, grid.coord(pick).r).state;
  ok(cityTerritory(st.map, city()).includes(pick) && city().expand === 1, "rutan hör till boningen");
  const after = cityYields(st.map, city()), y = tileYields(st.map, pick);
  ok(after.food === before.food + y.food && Math.abs(after.production - (before.production + y.production)) < 1e-9, "rutans mat och produktion går till boningen");
  const second = [...borderCandidates(st, city(), new Set(st.explored[0]))][0];
  if (second !== undefined) {
    st = expandBorder({ ...st, currentSeat: 0 }, 0, id, grid.coord(second).q, grid.coord(second).r).state;
    ok(city().expand === 0, "andra rutan vald");
    const third = [...borderCandidates(st, city(), new Set(st.explored[0]))][0] ?? second;
    expectError(() => expandBorder({ ...st, currentSeat: 0 }, 0, id, grid.coord(third).q, grid.coord(third).r), "inget kvar att välja");
  }
  // andra ser den nya gränsen (om de ser boningen), men inte expand
  const seen = playerView({ ...st, explored: [st.explored[0], st.explored[0]] }, 1).cities.find(c => c.id === id);
  if (seen) { ok(seen.territory.includes(pick), "andra ser den nya gränsen"); if ("expand" in seen || "peak" in seen) leaks++; }
  // krymper och växer igen till 3: ingen ny ruta; 4: en ny
  st = { ...st, cities: st.cities.map(c => (c.id === id ? { ...c, size: 1, expand: 0 } : c)) };
  growTo(v === 1 ? 3 : 4);
  ok(!(city().expand > 0), "ingen ny ruta när den växer till en storlek den redan haft");
  if (v === 1) { growTo(4); ok(city().expand === 1, "storlek 4: en ny ruta"); }
  else {
    // större boningar svälter på testkartan; låtsas att den haft storlek 4 och växer från 1 igen
    st = { ...st, cities: st.cities.map(c => (c.id === id ? { ...c, size: 1, peak: 1, expand: 0 } : c)) };
    growTo(3);
    ok(city().expand === 1, "version 2: storlek 2 och 3 ger tillsammans en ruta");
  }
  games++;
}
// gränsen högst BORDER_REACH (3) rutor från boningen (regelversion 9, Gustafs önskemål 2026-12-11)
{
  const map = { width: 14, height: 9, wrapX: false, terrain: Array(126).fill("field"), rivers: {} };
  const grid = gridOf(map);
  const c0 = grid.coord(grid.index(7, 4));
  // ett område som redan når 3 rutor åt ett håll (en rad rutor österut)
  const line = [0, 1, 2, 3].map(k => grid.index(7 + k, 4));
  const city9 = { id: 1, owner: 0, ...c0, size: 1, territory: line };
  const far9 = borderCandidates({ map, cities: [city9], rulesVersion: 9 }, city9);
  const far8 = borderCandidates({ map, cities: [city9], rulesVersion: 8 }, city9);
  ok([...far9].every(j => grid.dist(c0, grid.coord(j)) <= BORDER_REACH) && BORDER_REACH === 3, "version 9: ruta längre bort än 3");
  ok([...far8].some(j => grid.dist(c0, grid.coord(j)) > BORDER_REACH), "version 8: gränsen spärrad");
}
console.log(`gränser: ${games} spel, ${checks} kontroller, bad ${bad}, leaks ${leaks}`);
process.exitCode = bad || leaks ? 1 : 0;
