// Byggnader (Gustafs beslut 2026-12-05): pallisad (trämur) byggs i boningen som en enhet, kräver 1 ledigt
// trä i boningen och tar det i anspråk när den är klar. En av varje byggnad per boning.
import { createGame } from "./hjalp-tra.mjs";
import { buildProblem } from "../src/shared/game.js";   // med Träarbete från start
import { foundCity, setCityBuild, endTurn, cityResourceBalance, moveClaims, researchPerRound, cityYields, cityTerritory, playerView,
  buildTurnsLeft, BUILDINGS } from "../src/shared/game.js";
import { START_TECHS } from "../src/shared/techs.js";
import { combatStrength, predictAttack, WALL_DEFENSE } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";

let games = 0, checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const round = st => endTurn(endTurn(st, 0).state, 1).state;   // spelare 0:s tur börjar igen
for (let g = 0; g < 20; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9100 + g });
  delete state.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(state.map);
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = () => state.cities.find(c => c.owner === 0);
  const id = city().id, center = grid.index(city().q, city().r);
  games++;
  // utan trä i boningen går pallisaden inte att välja
  const noWood = { ...state, improvements: {}, improvedFor: {} };
  expectError(() => setCityBuild(noWood, 0, id, "palisade"), "pallisad utan trä");
  // en förädlad ruta med trä åt boningen
  const tile = cityTerritory(state.map, city()).find(i => i !== center && state.map.terrain[i] != null);
  state = { ...state, map: { ...state.map, resources: { ...(state.map.resources ?? {}), [tile]: "wood" } },
    improvements: { [tile]: "wood" }, improvedFor: { [tile]: id } };
  ok(cityResourceBalance(state, city(), START_TECHS).wood?.free === 1, "ett ledigt trä");
  // regelversion 15 (Gustafs önskemål 2026-12-12): trät tas i anspråk när bygget börjar och släpps om det avbryts eller byts
  const wood = st => cityResourceBalance(st, st.cities.find(c => c.id === id), START_TECHS).wood;
  ok(wood(setCityBuild({ ...state, rulesVersion: 14 }, 0, id, "palisade").state)?.used === 0, "v14: i anspråk redan vid start");
  state = setCityBuild(state, 0, id, "palisade").state;
  ok(state.rulesVersion >= 15 && cityResourceBalance(state, city(), START_TECHS).wood?.free === 0, "v15: trät inte i anspråk när bygget börjar");
  ok(wood(setCityBuild(state, 0, id, null).state)?.free === 1, "v15: avbrutet bygge släppte inte trät");
  ok(wood(setCityBuild(state, 0, id, "warrior").state)?.free === 1, "v15: bytt bygge släppte inte trät");
  ok(setCityBuild(state, 0, id, "palisade").state.cities.find(c => c.id === id).buildClaim === "wood", "v15: samma bygge igen");
  // byta eller avbryta ett pågående bygge nollställer produktionen (Gustafs beslut 2026-12-05)
  const withProd = { ...state, cities: state.cities.map(c => (c.id === id ? { ...c, production: 12 } : c)) };
  ok(setCityBuild(withProd, 0, id, "warrior").state.cities.find(c => c.id === id).production === 0, "byte nollställer produktionen");
  ok(setCityBuild(withProd, 0, id, null).state.cities.find(c => c.id === id).production === 0, "avbrott nollställer produktionen");
  ok(setCityBuild(withProd, 0, id, "palisade").state.cities.find(c => c.id === id).production === 12, "samma bygge igen: oförändrat");
  const idle = { ...withProd, cities: withProd.cities.map(c => (c.id === id ? { ...c, build: null } : c)) };
  ok(setCityBuild(idle, 0, id, "warrior").state.cities.find(c => c.id === id).production === 12, "från inget bygge: produktionen finns kvar");
  ok(city().build === "palisade" && buildTurnsLeft(state.map, city()) != null, "pallisaden byggs");
  // färdig: står i boningen, trät i anspråk, ingen enhet skapas
  const units = state.units.length;
  state = { ...state, cities: state.cities.map(c => (c.id === id ? { ...c, production: BUILDINGS.palisade.cost } : c)) };
  state = round(state);
  ok(city().buildings?.includes("palisade") && !city().build, "pallisaden är klar");
  ok(state.units.length === units, "ingen enhet skapas");
  const bal = cityResourceBalance(state, city(), START_TECHS).wood;
  ok(bal?.used === 1 && bal?.free === 0, "trät är i anspråk");
  ok(playerView(state, 0).cities.find(c => c.id === id)?.buildings?.includes("palisade"), "ägaren ser byggnaden");
  // pallisaden ger +50 % i försvar (Gustafs beslut 2026-12-05)
  const def = { id: 600, owner: 0, type: "warrior", q: city().q, r: city().r, mp: 2, hp: 10 };
  const without = state.cities.map(c => (c.id === id ? { ...c, buildings: [] } : c));
  const ratio = combatStrength(def, state.map, true, state.cities) / combatStrength(def, state.map, true, without);
  ok(Math.abs(ratio - (1 + WALL_DEFENSE)) < 1e-9 && WALL_DEFENSE === 0.5, "pallisaden ger +50 % (" + ratio + ")");
  ok(Math.abs(combatStrength(def, state.map, false, state.cities) - combatStrength(def, state.map, false, without)) < 1e-9, "inte när den själv anfaller");
  const att = { id: 601, owner: 1, type: "warrior", ...gridOf(state.map).coord(gridOf(state.map).neighbors(gridOf(state.map).index(def.q, def.r))[0].j), mp: 2, hp: 10 };
  ok(predictAttack({ ...state, units: [att, def] }, att, def.q, def.r).defender.bonuses.some(b => b.name === "Träpallisad" && b.value === 0.5), "anfallsrutan visar pallisaden");
  const seen = playerView(state, 1).cities.find(c => c.id === id);   // syns på kartan för den som ser boningen
  ok(!seen || seen.buildings?.includes("palisade"), "andra som ser boningen ser pallisaden");
  // en av varje
  expectError(() => setCityBuild(state, 0, id, "palisade"), "två pallisader");
}
// anspråk följer med resursen till en annan egen boning (Gustafs önskemål 2026-12-12)
{
  const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 1 });
  delete st0.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(st0.map);
  let checked = false;
  for (let i = 0; i < st0.map.terrain.length && !checked; i++) {
    const n = grid.neighbors(i).map(x => x.j).find(j => j !== undefined), c = grid.coord(n);
    const B = { id: 902, owner: 0, name: "B", q: c.q, r: c.r, territory: [n, i], size: 1 };
    const A = { id: 901, owner: 0, name: "A", q: 0, r: 0, territory: [grid.index(0, 0)], size: 1 };
    const st = { ...st0, cities: [A, B], improvements: { [i]: "wood" }, forts: { 5: { city: 901, lost: 2 }, 6: { city: 901, revoked: true, lost: 2 } } };
    if (!cityResourceBalance(st, B, START_TECHS).wood) continue;
    const m = moveClaims(st, 0);
    ok(m.forts[5].city === 902 && m.forts[5].lost == null, "fästningens anspråk följde inte med resursen");
    ok(m.forts[6].city === 901, "återkallat anspråk flyttades");
    ok(cityResourceBalance(m, B, START_TECHS).wood.free === 0, "fel saldo efter flytt");
    // ingen ledig resurs någonstans: inget flyttas
    ok(moveClaims({ ...st, forts: { ...st.forts, 7: { city: 902 } } }, 0).forts[5].city === 901, "flyttade utan ledig resurs");
    checked = true;
  }
  ok(checked, "inget fall för flytt av anspråk");
}
// projekt (Gustafs önskemål 2026-12-13): Samla mat +2 mat, Byäldste tänker +2 forskning; blir aldrig klart, ingen produktion sparas
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5 });
  delete st.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const c0 = st.cities.at(-1);
  const base = cityYields(st.map, c0).food;
  const fed = setCityBuild(st, 0, c0.id, "gatherFood").state;
  ok(cityYields(fed.map, fed.cities.at(-1)).food === base + 2, "Samla mat ger inte +2 mat");
  const r0 = researchPerRound(st.cities, 0), think = setCityBuild(st, 0, c0.id, "elderThinks").state;
  ok(researchPerRound(think.cities, 0) === r0 + 2, "Byäldste tänker ger inte +2 forskning");
  let t = think;
  for (let k = 0; k < 6; k++) t = endTurn(endTurn(t, 0).state, 1).state;
  const after = t.cities.find(c => c.id === c0.id);
  ok(after.build === "elderThinks" && (after.production ?? 0) === 0 && !t.units.some(u => u.type === "elderThinks"), "projektet blev klart eller sparade produktion");
  ok(buildTurnsLeft(t.map, after) === null, "projektet har rundor kvar");
  ok(setCityBuild(t, 0, c0.id, "warrior").state.cities.find(c => c.id === c0.id).build === "warrior", "kan inte byta från projektet");
}
// Redskapsbod (Gustafs önskemål 2026-12-13): +2 produktion, ingen resurs
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 6 });
  delete st.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const c0 = st.cities.at(-1);
  const p0 = cityYields(st.map, c0).production;
  ok(cityYields(st.map, { ...c0, buildings: ["toolshed"] }).production === Math.round((p0 + 2) * 10) / 10, "Redskapsbod ger inte +2 produktion");
  // regelversion 25 (Gustafs beslut 2026-12-14): kräver Tidiga redskap (som man har från start); version 24 inte
  expectError(() => setCityBuild({ ...st, techs: st.techs.map(t => t.filter(x => x !== "earlytools")) }, 0, c0.id, "toolshed"), "Redskapsbod utan Tidiga redskap");
  ok(st.techs[0].includes("earlytools"), "Tidiga redskap saknas från start");
  ok(setCityBuild({ ...st, rulesVersion: 24 }, 0, c0.id, "toolshed").state.cities.at(-1).build === "toolshed", "v24: Redskapsbod kräver teknologi");
  expectError(() => setCityBuild(st, 0, c0.id, "granary"), "Större förråd utan Jordbruk");
  let t = setCityBuild(st, 0, c0.id, "toolshed").state;
  ok(!t.cities.at(-1).buildClaim, "Redskapsbod tar en resurs");
  for (let k = 0; k < 40 && !t.cities.find(c => c.id === c0.id).buildings?.includes("toolshed"); k++) t = endTurn(endTurn(t, 0).state, 1).state;
  ok(t.cities.find(c => c.id === c0.id).buildings?.includes("toolshed"), "Redskapsboden blev aldrig klar");
}
// Bågskytt kräver Pilbåge från regelversion 25, Jakt i äldre spel (Gustafs beslut 2026-12-14)
{
  ok(buildProblem("archer", ["earlytools", "hunting"], { rulesVersion: 25 }) === "Kräver Pilbåge", "v25: bågskytt utan Pilbåge");
  ok(buildProblem("archer", ["earlytools", "hunting", "archery"], { rulesVersion: 25 }) === null, "v25: bågskytt med Pilbåge");
  ok(buildProblem("archer", ["woodworking", "hunting"], { rulesVersion: 24 }) === null, "v24: bågskytt med Jakt");
}

console.log(`byggnader: ${games} spel, ${checks} kontroller, bad ${bad}`);
if (games < 5) { bad++; console.log("för få spel"); }
process.exitCode = bad ? 1 : 0;

