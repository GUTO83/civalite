// Resursanspråk (Gustafs beslut 2026-12-05): återkalla utrustning, pallisad eller träfästning – det räknar ned 3 av
// ägarens turer och håller resursen så länge; sedan försvinner det och resursen är ledig. Saknas resursen räknar
// byggnader och fästningar ned som utrustning gör och rivs.
import { createGame, foundCity, endTurn, cityTerritory, cityClaims, revokeClaim, cityResourceBalance, GEAR_LOSS_ROUNDS,
  unitStrength, UNIT_TYPES } from "../src/shared/game.js";
import { START_TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";

let games = 0, checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const round = st => endTurn(endTurn(st, 0).state, 1).state;
const techs = [...START_TECHS, "flintknapping"];
for (let g = 0; g < 30 && games < 10; g++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 8100 + g });
  delete st.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(st.map);
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = () => st.cities.find(c => c.owner === 0);
  const id = city().id, center = grid.index(city().q, city().r);
  const terr = cityTerritory(st.map, city()).filter(i => i !== center && st.map.terrain[i] === "field");
  if (terr.length < 3) continue;
  games++;
  const [woodT, flintT, fortT] = terr;
  // trä och flinta åt boningen; en pallisad, en träfästning (2 trä) och en krigare med flintyxa
  st = { ...st, techs: [techs, st.techs?.[1] ?? START_TECHS],
    map: { ...st.map, resources: { ...(st.map.resources ?? {}), [woodT]: "wood", [flintT]: "flint", [fortT]: "wood" } },
    improvements: { [woodT]: "wood", [flintT]: "flint", [fortT]: "wood" }, improvedFor: {},
    cities: st.cities.map(c => (c.id === id ? { ...c, buildings: ["palisade"] } : c)),
    forts: { [fortT]: { owner: 0, city: id } },
    units: [...st.units.filter(u => u.owner !== 0 || u.type !== "warrior"),
      { id: 700, owner: 0, type: "warrior", ...grid.coord(center), mp: 2, hp: 10, home: id, gear: { flintaxe: { city: id, ready: true } } }] };
  ok(cityClaims(st, city()).length === 3, "tre anspråk: utrustning, pallisad, fästning");
  ok(cityResourceBalance(st, city(), techs).wood?.free === 0, "träet är upptaget");
  // återkalla flintyxan: räknar ned 3 turer, sedan är krigaren en vanlig krigare och flintan ledig
  st = revokeClaim(st, 0, id, { kind: "gear", unitId: 700, item: "flintaxe" }).state;
  expectError(() => revokeClaim(st, 0, id, { kind: "gear", unitId: 700, item: "flintaxe" }), "redan återkallad");
  for (let k = 1; k < GEAR_LOSS_ROUNDS; k++) {
    st = round(st);
    ok(st.units.find(u => u.id === 700).gear?.flintaxe?.lost === GEAR_LOSS_ROUNDS - k, "nedräkning " + k);
    ok(cityResourceBalance(st, city(), techs).flint?.free === 0, "flintan hålls under nedräkningen");
  }
  st = round(st);
  const w = st.units.find(u => u.id === 700);
  ok(!w.gear?.flintaxe && unitStrength(w) === UNIT_TYPES.warrior.strength, "krigaren blir en vanlig krigare");
  ok(cityResourceBalance(st, city(), techs).flint?.free === 1, "flintan är ledig");
  // återkalla pallisaden: rivs efter 3 turer
  st = revokeClaim(st, 0, id, { kind: "building", building: "palisade" }).state;
  for (let k = 0; k < GEAR_LOSS_ROUNDS; k++) st = round(st);
  ok(!city().buildings?.includes("palisade") && !city().buildingLoss, "pallisaden rivs");
  ok(cityResourceBalance(st, city(), techs).wood?.free === 1, "ett trä ledigt");
  // fästningen saknar resurs när en trärute går förlorad: räknar ned och försvinner
  st = { ...st, improvements: { [flintT]: "flint", [fortT]: "wood" } };   // woodT förlorad: 1 trä kvar, fästningen behåller
  st = round(st);
  ok(st.forts[fortT] && st.forts[fortT].lost == null, "fästningen behåller ett trä");
  st = { ...st, improvements: { [flintT]: "flint" } };   // inget trä kvar
  st = round(st);
  ok(st.forts[fortT]?.lost === GEAR_LOSS_ROUNDS, "fästningen räknar ned");
  st = { ...st, improvements: { [flintT]: "flint", [fortT]: "wood" } };   // trät tillbaka: nedräkningen avbryts
  st = round(st);
  ok(st.forts[fortT] && st.forts[fortT].lost == null, "nedräkningen avbryts när resursen kommer tillbaka");
  // nedräkningen börjar när turen börjar (3, 2, 1) och fästningen försvinner turen därpå
  st = { ...st, improvements: { [flintT]: "flint" } };
  for (let k = 0; k <= GEAR_LOSS_ROUNDS; k++) st = round(st);
  ok(!st.forts[fortT], "fästningen försvinner");
  expectError(() => revokeClaim(st, 1, id, { kind: "building", building: "palisade" }), "bara ägaren");
}
console.log(`anspråk: ${games} spel, ${checks} kontroller, bad ${bad}`);
if (games < 5) { bad++; console.log("för få spel"); }
process.exitCode = bad ? 1 : 0;
