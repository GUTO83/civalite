// Boningens resurser: varje förädlad ruta inom gränsen ger boningen 1 av resursen (inget samlas per
// runda), bara av resursen rutan förädlats för. En enhet som kräver en resurs kan bara väljas när
// boningen har en ledig; när den är klar tas 1 i anspråk, och dör den blir resursen ledig igen.
// Andra spelare ser inte vem som använder vad.
import { createGame, foundCity, endTurn, playerView, cityResources, cityResourceBalance, cityTerritory,
  setCityBuild, UNIT_TYPES, BUILDABLE } from "../src/shared/game.js";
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
  games++;
  ok(JSON.stringify(state.improvements) === "{}", "inga förädlade rutor från början");
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = state.cities[0];
  const grid = gridOf(state.map);
  ok(Object.keys(cityResources(state.map, city, state.improvements, START_TECHS)).length === 0, "inga resurser utan förädling");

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
  ok(JSON.stringify(cityResources(state.map, state.cities[0], improvements, START_TECHS)) === JSON.stringify(want), "en per förädlad ruta");
  // inget samlas per runda
  state = rounds(state, 3);
  ok(JSON.stringify(cityResources(state.map, state.cities[0], state.improvements, START_TECHS)) === JSON.stringify(want), "samma antal efter tre rundor");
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
  st = endTurn(st, 0).state;
  const made = st.units.filter(u => u.type === "testare");
  ok(made.length === 1 && made[0].uses?.city === city.id && made[0].uses.resource === "wood", "enheten tar trä i anspråk");
  const bal = cityResourceBalance(st, st.cities[0], START_TECHS);
  ok(bal.wood.total === wood && bal.wood.used === 1 && bal.wood.free === wood - 1, "en i anspråk");
  // andra ser inte vad enheten använder
  for (const u of playerView(st, 1).units) if ("uses" in u) leaks++;
  // allt trä i anspråk: kan inte väljas
  const all = { ...st, currentSeat: 0, units: [...st.units, ...Array.from({ length: wood - 1 }, (_, k) => ({ ...made[0], id: 900 + k }))] };
  ok(cityResourceBalance(all, all.cities[0], START_TECHS).wood.free === 0, "inget trä ledigt");
  expectError(() => setCityBuild(all, 0, city.id, "testare"), "inget ledigt trä");
  // enheten dör: trät blir ledigt igen
  const after = { ...all, units: all.units.filter(u => u.id !== made[0].id) };
  ok(cityResourceBalance(after, after.cities[0], START_TECHS).wood.free === 1, "ledigt igen när enheten dör");
  ok(setCityBuild(after, 0, city.id, "testare").state.cities[0].build === "testare", "kan väljas igen");
}
console.log({ games, checked, needsChecked, bad, leaks });
if (needsChecked < 5) { console.log("för få fall med trä"); bad++; }
process.exitCode = bad || leaks ? 1 : 0;
