// Boningens resurser: varje förädlad ruta inom gränsen ger boningen 1 av resursen (inget samlas per
// runda), bara av resursen rutan förädlats för. En enhet som kräver en resurs kan bara väljas när
// boningen har en ledig; när den är klar tas 1 i anspråk, och dör den blir resursen ledig igen.
// Andra spelare ser inte vem som använder vad.
import { createGame } from "./hjalp-tra.mjs";   // med Träarbete från start
import { foundCity, endTurn, playerView, cityResources, improvementCity, cityResourceBalance, cityTerritory,
  setCityBuild, startImprove, UNIT_TYPES, BUILDABLE, cityYields } from "../src/shared/game.js";
import { tileResources as anyTileResources } from "../src/shared/resources.js";
import { START_TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";
// resurser som en spelare med startteknologierna ser
const tileResources = (map, i) => anyTileResources(map, i, START_TECHS);

// en provenhet som kräver trä (ingen riktig enhet kräver någon resurs än)
UNIT_TYPES.testare = { name: "Testare", moves: 1, civilian: false, cost: 1, maxHp: 10, strength: 1, needs: "wood" };
BUILDABLE.push("testare");

let games = 0, checked = 0, needsChecked = 0, bad = 0, leaks = 0;
const ok = (c, why) => { if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const rounds = (st, n) => { for (let r = 0; r < n; r++) st = endTurn(endTurn(st, 0).state, 1).state; return st; };
for (let g = 0; g < 60; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 4000 + g });
  delete state.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  games++;
  ok(JSON.stringify(state.improvements) === "{}", "inga förädlade rutor från början");
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = state.cities[0];
  const grid = gridOf(state.map);
  ok(Object.keys(cityResources(state, city, START_TECHS)).length === 0, "inga resurser utan förädling");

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
  ok(JSON.stringify(cityResources(state, state.cities[0], START_TECHS)) === JSON.stringify(want), "en per förädlad ruta");
  // inget samlas per runda
  state = rounds(state, 3);
  ok(JSON.stringify(cityResources(state, state.cities[0], START_TECHS)) === JSON.stringify(want), "samma antal efter tre rundor");
  ok(!state.cities[0].storage, "inget förråd samlas");
  if (Object.keys(want).length) checked++;

  // en enhet som kräver trä
  const wood = want.wood ?? 0;
  const st0 = { ...state, currentSeat: 0 };
  if (!wood) {
    expectError(() => setCityBuild(st0, 0, city.id, "testare"), "kräver trä men boningen har inget");
    continue;
  }
  needsChecked++;
  let st = setCityBuild(st0, 0, city.id, "testare").state;
  st = { ...st, cities: st.cities.map(c => (c.id === city.id ? { ...c, production: 5 } : c)) };
  st = endTurn(endTurn(st, 0).state, 1).state;   // bygget blir klart när ägarens nästa tur börjar
  const made = st.units.filter(u => u.type === "testare");
  ok(made.length === 1 && made[0].uses?.city === city.id && made[0].uses.resource === "wood", "enheten tar trä i anspråk");
  const bal = cityResourceBalance(st, st.cities[0], START_TECHS);
  ok(bal.wood.total === wood && bal.wood.used === 1 && bal.wood.free === wood - 1, "en i anspråk");
  // andra ser inte vad enheten använder
  for (const u of playerView(st, 1).units) if ("uses" in u) leaks++;
  // allt trä i anspråk: kan inte väljas
  const all = { ...st, rulesVersion: 92, currentSeat: 0, units: [...st.units, ...Array.from({ length: wood - 1 }, (_, k) => ({ ...made[0], id: 900 + k }))] };
  ok(cityResourceBalance(all, all.cities[0], START_TECHS).wood.free === 0, "inget trä ledigt");
  expectError(() => setCityBuild(all, 0, city.id, "testare"), "inget ledigt trä");
  // enheten dör: trät blir ledigt igen
  const after = { ...all, units: all.units.filter(u => u.id !== made[0].id) };
  ok(cityResourceBalance(after, after.cities[0], START_TECHS).wood.free === 1, "ledigt igen när enheten dör");
  ok(setCityBuild(after, 0, city.id, "testare").state.cities[0].build === "testare", "kan väljas igen");
}
// Resursen går till arbetarens hemboning, även när rutan ligger inom en annan egen boningsgräns
let homeChecked = 0;
for (let g = 0; g < 40 && homeChecked < 8; g++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 6000 + g });
  delete st.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(st.map);
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const A = st.cities[0];
  // en andra egen boning B på 3 rutors avstånd, med en resursruta inom B:s gräns som inte ligger inom A:s
  const spot = [...Array(grid.count).keys()].find(i => grid.dist(grid.coord(i), A) === 3 && st.map.terrain[i] === "field"
    && cityTerritory(st.map, { q: grid.coord(i).q, r: grid.coord(i).r }).some(j => tileResources(st.map, j).length && !cityTerritory(st.map, A).includes(j)));
  if (spot === undefined) continue;
  const B = { id: 77, owner: 0, name: "B", ...grid.coord(spot), size: 1 };
  st = { ...st, cities: [...st.cities, B], currentSeat: 0 };
  const tile = cityTerritory(st.map, B).find(j => tileResources(st.map, j).length && !cityTerritory(st.map, A).includes(j));
  const res = tileResources(st.map, tile)[0];
  // arbetare byggd i A (hemboning A) ställs på rutan inom B:s gräns och förädlar
  const worker = { id: 500, owner: 0, type: "worker", ...grid.coord(tile), mp: 2, home: A.id };
  st = { ...st, units: [...st.units, worker] };
  st = startImprove(st, 0, 500, res).state;
  for (let r = 0; r < 3; r++) st = endTurn(endTurn(st, 0).state, 1).state;
  ok(st.improvedFor[tile] === A.id, "rutan förädlad för hemboningen");
  // inom en annan boningsgräns går resursen till den boningen (Gustafs beslut 2026-12-05)
  ok(improvementCity(st, tile) === B.id && (cityResources(st, st.cities.find(c => c.id === B.id), START_TECHS)[res] ?? 0) >= 1, "resursen går till B, vars gräns rutan ligger inom");
  // utanför alla gränser: till boningen som förädlade den (A); hamnar den sedan inom B:s gräns går den till B
  const noB = { ...st, cities: st.cities.filter(c => c.id !== B.id) };
  ok(improvementCity(noB, tile) === A.id, "utanför gränserna: till hemboningen A");
  ok(improvementCity(st, tile) === B.id, "när B:s gräns täcker rutan: till B");
  // andra spelare ser inte vem rutan förädlats för
  ok(Object.keys(playerView(st, 1).map.improvedFor).length === 0, "andra ser inte hemboningen");
  ok(playerView(st, 0).map.improvedFor[tile] === A.id, "ägaren ser det");
  homeChecked++;
}
// byggda enheter får sin boning som hemboning
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 31 });
  delete st.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const c = st.cities[0];
  st = setCityBuild({ ...st, currentSeat: 0 }, 0, c.id, "worker").state;
  st = { ...st, cities: st.cities.map(x => ({ ...x, production: 50 })) };
  st = endTurn(endTurn(st, 0).state, 1).state;
  ok(st.units.some(u => u.type === "worker" && u.home === c.id), "ny arbetare har boningen som hemboning");
}
// vilt och vete ger +1 mat per resurs boningen har (Gustafs beslut 2026-12-04)
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 77 });
  delete st.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const c = st.cities[0], before = cityYields(st.map, c, 1, cityResources(st, c, ["agriculture", "hunting"])).food;
  const tiles = cityTerritory(st.map, c).filter(i => i !== gridOf(st.map).index(c.q, c.r)).slice(0, 2);
  st = { ...st, map: { ...st.map, resources: { ...st.map.resources, [tiles[0]]: "wheat", [tiles[1]]: "deer" } },
    improvements: { [tiles[0]]: "wheat", [tiles[1]]: "deer" }, improvedFor: { [tiles[0]]: c.id, [tiles[1]]: c.id } };
  const after = cityYields(st.map, c, 1, cityResources(st, c, ["agriculture", "hunting"])).food;
  ok(after === before + 2, `vete och vilt ger +2 mat (${before} -> ${after})`);
  ok(cityYields(st.map, c, 1, cityResources(st, c, [])).food === before, "utan teknologierna ingen extra mat");
}
console.log({ games, checked, needsChecked, homeChecked, bad, leaks });
if (homeChecked < 5) { console.log("för få fall med hemboning"); bad++; }
if (needsChecked < 5) { console.log("för få fall med trä"); bad++; }
process.exitCode = bad || leaks ? 1 : 0;
