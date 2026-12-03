// Boning: nybyggaren anlägger en boning, avståndsregeln, insamling vid turslut,
// vad andra får se och att uppspelningen inte avslöjar något utanför synhåll.
import { createGame, foundCity, foundCityProblem, endTurn, applyMove, reachableTiles, playerView, replayFor,
  visibleTiles, cityYields, renameCity, CITY_MIN_DIST } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let games = 0, bad = 0, fails = 0, leaks = 0, second = 0;
const expectError = (fn, why) => { try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };

for (let g = 0; g < 40; g++) {
  games++;
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5000 + g, civs: ["sweden", "rome"] });
  const grid = gridOf(state.map);
  const settler = seat => state.units.find(u => u.owner === seat && u.type === "settler");
  const events = []; let id = 1;

  // fel spelare, fel enhet
  expectError(() => foundCity(state, 1, settler(1).id), "inte din tur");
  const warrior = state.units.find(u => u.owner === 0 && u.type === "warrior");
  expectError(() => foundCity(state, 0, warrior.id), "krigare");

  // spelare 1 anlägger på startrutan
  const s0 = settler(0);
  let res = foundCity(state, 0, s0.id);
  events.push({ id: id++, ...res.event });
  state = res.state;
  const city = state.cities[0];
  if (!city || city.name !== "Uppsala" || city.q !== s0.q || city.r !== s0.r) { bad++; console.log("fel boning", city); }
  if (state.units.some(u => u.id === s0.id)) { bad++; console.log("nybyggaren finns kvar"); }
  if (!visibleTiles(state, 0).has(grid.index(city.q, city.r))) bad++;
  if (city.size !== 1 || city.territory[0] !== grid.index(city.q, city.r) || city.territory.length < 3 || city.territory.length > 7
    || city.territory.some(i => grid.dist(city, grid.coord(i)) > 1)) { bad++; console.log("fel område", city.territory); }

  // namnbyte: rensas, får inte krocka, bara ägaren på sin tur
  const renamed = renameCity(state, 0, city.id, "  Nya  Uppsala ").state;
  if (renamed.cities[0].name !== "Nya Uppsala") { bad++; console.log("fel namn", renamed.cities[0].name); }
  expectError(() => renameCity(state, 0, city.id, "   "), "tomt namn");
  expectError(() => renameCity(state, 1, city.id, "Roma"), "inte din tur");
  state = renamed;

  // insamling när turen avslutas
  const y = cityYields(state.map, city);
  if (y.food <= 0) { fails++; console.log("boningen ger ingen mat", g); }
  res = endTurn(state, 0); events.push({ id: id++, ...res.event }); state = res.state;
  const surplus1 = y.food - 2;   // invånarna äter 2 mat per storlek; storlek 1 behöver 15 för att växa
  const want = surplus1 >= 15 ? surplus1 - 15 : Math.max(0, surplus1);
  if (state.cities[0].food !== want || state.cities[0].production !== y.production) { bad++; console.log("fel insamling"); }

  // spelare 2 ser inte förrådet, och fiendens enheter kan inte gå in i boningen
  for (const c of playerView(state, 1).cities) {
    if ("food" in c || "production" in c) leaks++;
    if (c.size !== 1 || c.territory?.length !== city.territory.length) { bad++; console.log("andra ser inte område/storlek"); }
  }
  const ownView = playerView(state, 0).cities[0];
  if (ownView?.food !== want) bad++;
  for (const u of state.units.filter(u => u.owner === 1))
    if (reachableTiles(state, u).has(grid.index(city.q, city.r))) { bad++; console.log("fiende kan gå in i boningen"); }

  // spelare 2 för sin nybyggare mot boningen och prövar avståndsregeln
  const s1 = settler(1);
  for (const t of reachableTiles(state, s1).values()) {
    const moved = { ...s1, q: t.q, r: t.r, mp: 1 };
    const tooClose = grid.dist(moved, city) < CITY_MIN_DIST;
    if (!!foundCityProblem(state, moved) !== tooClose) { bad++; console.log("fel avståndsregel"); }
  }
  // gå ett steg och anlägg om det går; nybyggaren utan förflyttning får inte anlägga
  const step = [...reachableTiles(state, s1).values()][0];
  if (step) {
    res = applyMove(state, 1, s1.id, step.q, step.r); events.push({ id: id++, ...res.event }); state = res.state;
    const after = state.units.find(u => u.id === s1.id);
    if (movesLeft0(after)) expectError(() => foundCity(state, 1, s1.id), "inga förflyttningspoäng");
    else if (!foundCityProblem(state, after)) {
      const vis0 = visibleTiles(state, 0).has(grid.index(after.q, after.r));
      res = foundCity(state, 1, s1.id); events.push({ id: id++, ...res.event }); state = res.state;
      second++;
      if (state.cities.at(-1).name !== "Roma") bad++;
      expectError(() => renameCity(state, 1, state.cities.at(-1).id, "nya uppsala"), "upptaget namn");
      const rep = replayFor(events, 0).filter(e => e.type === "found_city");
      if (rep.length !== (vis0 ? 1 : 0)) { leaks++; console.log("uppspelning fel", vis0, rep.length); }
    }
  }
  if (replayFor(events, 0).some(e => e.seat === 0)) bad++;
}

function movesLeft0(u) { return (u.mp ?? 2) <= 0; }
console.log({ games, second, bad, fails, leaks });

// Tillväxt: överskottet samlas tills det når gränsen; underskott får boningen att krympa tills
// maten räcker
{
  const { growCity, growthNeeded, cityFood } = await import("../src/shared/game.js");
  let b2 = 0;
  let c = { size: 1, food: 0 };
  let rounds = 0;
  while (c.size < 3 && rounds < 100) { c = { ...c, ...growCity(c, 9) }; rounds++; }
  if (rounds !== Math.ceil((growthNeeded(1) + growthNeeded(2)) / 9)) { b2++; console.log("fel tillväxt", rounds); }
  c = { size: 6, food: 5 };
  for (let r = 0; r < 20; r++) c = { ...c, ...growCity(c, 6 - 2 * c.size) };   // 6 mat räcker till storlek 3
  if (c.size !== 3) { b2++; console.log("krymper fel", c); }
  c = { size: 1, food: 0 };
  c = { ...c, ...growCity(c, -1) };
  if (c.size !== 1 || c.food !== 0) b2++;
  // varje enhet som boningen byggt äter 1 mat per runda; andras och hemlösa enheter äter inget
  const map = { width: 3, height: 1, wrapX: false, terrain: [0, 0, 0], rivers: {} };
  const city = { id: 7, owner: 0, q: 1, r: 0, size: 1, territory: [] };
  const base = cityFood(map, city);
  const units = [{ owner: 0, home: 7 }, { owner: 0, home: 7 }, { owner: 0 }, { owner: 1, home: 7 }, { owner: 0, home: 8 }];
  const fed = cityFood(map, city, 1, units);
  if (fed.units !== 2 || fed.eaten !== base.eaten + 2 || fed.surplus !== base.surplus - 2) { b2++; console.log("enheternas mat fel", base, fed); }
  console.log({ growth: "klar", bad: b2 });
}
