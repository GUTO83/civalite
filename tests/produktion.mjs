// Produktion: välja bygge, att enheten blir klar när förrådet räcker, att överskottet sparas,
// var enheten ställs när boningens ruta är upptagen och att andra inte ser vad som byggs.
import { createGame, foundCity, endTurn, setCityBuild, buildTurnsLeft, cityYields, playerView, UNIT_TYPES } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let games = 0, built = 0, bad = 0, fails = 0, leaks = 0;
const expectError = (fn, why) => { try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };

for (let g = 0; g < 40; g++) {
  games++;
  // varannat spel regelversion 6 (överskottet sparas), annars den nya (ingen överproduktion, Gustafs önskemål 2026-12-11)
  const v = g % 2 ? 7 : 6;
  let state = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9000 + g, civs: ["england", "france"] }), rulesVersion: v };
  const grid = gridOf(state.map);
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  state = foundCity(state, 0, settler.id).state;
  const cityId = state.cities[0].id;
  const per = cityYields(state.map, state.cities[0]).production;
  if (per <= 0) { fails++; continue; }

  expectError(() => setCityBuild(state, 0, cityId, "archer"), "okänd enhet");
  expectError(() => setCityBuild(state, 1, cityId, "warrior"), "inte din tur");
  state = setCityBuild(state, 0, cityId, "warrior").state;
  if (state.cities[0].build !== "warrior") bad++;
  for (const c of playerView(state, 1).cities) if ("build" in c) leaks++;

  // avsluta turer tills krigaren är klar; jämför med buildTurnsLeft
  const expected = buildTurnsLeft(state.map, state.cities[0]);
  let rounds = 0;
  const before = state.units.filter(u => u.owner === 0).length;
  while (state.units.filter(u => u.owner === 0).length === before && rounds < 30) {
    rounds++;
    state = endTurn(state, 0).state;
    state = endTurn(state, 1).state;
  }
  const city = state.cities[0];
  const fresh = state.units.filter(u => u.owner === 0).at(-1);
  if (rounds !== expected) { bad++; console.log("fel antal rundor", rounds, expected); }
  if (fresh.type !== "warrior" || city.build !== null) { bad++; console.log("fel efter bygge", fresh, city.build); }
  if (city.production !== (v >= 7 ? 0 : rounds * per - UNIT_TYPES.warrior.cost)) { bad++; console.log(`fel överskott (version ${v})`, city.production); }
  // boningens ruta hade redan en krigare? då står den nya på en annan ruta inom området
  const onTile = state.units.filter(u => u.owner === 0 && !UNIT_TYPES[u.type].civilian && u.q === city.q && u.r === city.r);
  if (onTile.length > 1) { bad++; console.log("två militära på samma ruta"); }
  if (!city.territory.includes(grid.index(fresh.q, fresh.r))) { bad++; console.log("utanför området"); }
  built++;

  // bygg krigare tills området är fullt: då väntar bygget, och förrådet växer
  for (let k = 0; k < 12; k++) {
    state = setCityBuild(state, 0, cityId, "warrior").state;
    for (let r = 0; r < 4; r++) { state = endTurn(state, 0).state; state = endTurn(state, 1).state; }
  }
  const tiles = new Map();
  for (const u of state.units.filter(u => u.owner === 0 && !UNIT_TYPES[u.type].civilian)) {
    const i = grid.index(u.q, u.r);
    if (tiles.has(i)) { bad++; console.log("två militära på samma ruta"); }
    tiles.set(i, true);
  }
  // bosättare: civil, får stå på boningens ruta tillsammans med en krigare
  state = setCityBuild(state, 0, cityId, "settler").state;
  for (let r = 0; r < 60 && state.cities[0].build; r++) { state = endTurn(state, 0).state; state = endTurn(state, 1).state; }
  const s = state.units.filter(u => u.owner === 0 && u.type === "settler");
  if (s.length !== 1) { bad++; console.log("ingen bosättare", s.length); }
}
// Hastighet: bara medel går att välja än; faktorn multipliceras med produktionen
let speedChecks = 0;
expectError(() => createGame({ settings: { shape: "pangea", size: "small", players: 2, speed: "fast" }, seed: 1 }), "snabb går inte än");
expectError(() => createGame({ settings: { shape: "pangea", size: "small", players: 2, speed: "turbo" }, seed: 1 }), "okänd hastighet");
for (let g = 0; g < 20; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7000 + g });
  if (state.settings.speed !== "medium") bad++;
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const at = factor => cityYields(state.map, state.cities[0], factor, null, null, state.rulesVersion).production;
  for (const [speed, factor] of Object.entries({ slow: 0.6, medium: 1, fast: 1.4 })) {
    // (långsam och snabb går inte att välja än, men reglerna ska klara dem)
    let s = { ...state, settings: { ...state.settings, speed } };
    for (let r = 0; r < 3; r++) { s = endTurn(s, 0).state; s = endTurn(s, 1).state; }
    const want = Math.round(at(factor) * 3 * 10) / 10;
    if (Math.abs(s.cities[0].production - want) > 1e-9 || Math.round(s.cities[0].production * 10) !== s.cities[0].production * 10) {
      bad++; console.log("fel hastighet", speed, s.cities[0].production, want);
    }
    speedChecks++;
  }
}
console.log({ games, built, speedChecks, bad, fails, leaks });

// Hälsa: krigare har 10 från början och när de byggs; civila har ingen; andra ser hälsan
{
  const { createGame, foundCity, setCityBuild, endTurn, playerView, unitHp } = await import("../src/shared/game.js");
  let hpBad = 0;
  let s = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 8800 });
  for (const u of s.units) {
    if (u.type === "warrior" && u.hp !== 10) hpBad++;
    if (u.type === "settler" && ("hp" in u || unitHp(u) !== null)) hpBad++;
  }
  if (unitHp({ type: "warrior" }) !== 10) hpBad++;   // äldre enheter utan hp räknas som fulla
  const enemy = playerView(s, 1).units.filter(u => u.owner === 0);
  for (const u of enemy) if ("hp" in u) hpBad++;   // andra ser inte hälsan
  s = foundCity(s, 0, s.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  s = setCityBuild(s, 0, s.cities[0].id, "worker").state;
  for (let r = 0; r < 60 && s.cities[0].build; r++) s = endTurn(endTurn(s, 0).state, 1).state;   // startplatsen kan ge lite produktion
  const w = s.units.find(u => u.type === "worker");
  if (!w || "hp" in w) hpBad++;
  console.log({ health: "klar", bad: hpBad });
}
