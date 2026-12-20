// Stenmur (Gustafs beslut 2026-12-18, regelversion 50): Stenhuggning, 1 sten i anspråk, +50 % försvar; ersätter pallisaden
// och tvärtom när den är klar. Finns inte i äldre spel.
import { createGame } from "./hjalp-tra.mjs";
import { foundCity, setCityBuild, endTurn, cityResourceBalance, cityTerritory, replacedWall, fortProblem, startFort, FORT_ROUNDS, playerView, roadProblem, startRoad } from "../src/shared/game.js";
import { START_TECHS } from "../src/shared/techs.js";
import { wallAt } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log("fel:", m); } };
const expectError = (fn, m) => { try { fn(); bad++; console.log("borde ha nekats:", m); } catch { /* rätt */ } };
const round = st => endTurn(endTurn(st, 0).state, 1).state;
let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9100 });
delete state.amountSalt;
const grid = gridOf(state.map);
state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
const city = () => state.cities.find(c => c.owner === 0);
const id = city().id, center = grid.index(city().q, city().r);
const [t1, t2] = cityTerritory(state.map, city()).filter(i => i !== center && state.map.terrain[i] != null);
state = { ...state, map: { ...state.map, resources: { ...(state.map.resources ?? {}), [t1]: "wood", [t2]: "stone" } },
  improvements: { [t1]: "wood", [t2]: "stone" }, improvedFor: { [t1]: id, [t2]: id },
  cities: state.cities.map(c => (c.id === id ? { ...c, buildings: ["palisade"] } : c)) };
const techs = [...START_TECHS, "masonry"];
state = { ...state, techs: state.techs.map((t, s) => (s === 0 ? [...new Set([...t, ...techs])] : t)) };
expectError(() => setCityBuild({ ...state, rulesVersion: 49 }, 0, id, "stonewall"), "v49: stenmur finns inte");
const noMasonry = { ...state, techs: state.techs.map((t, s) => (s === 0 ? t.filter(x => x !== "masonry") : t)) };
expectError(() => setCityBuild(noMasonry, 0, id, "stonewall"), "stenmur utan Stenhuggning");
ok(replacedWall(city(), "stonewall") === "palisade", "stenmuren ersätter pallisaden");
state = setCityBuild(state, 0, id, "stonewall").state;
state = { ...state, cities: state.cities.map(c => (c.id === id ? { ...c, production: 999 } : c)) };
state = round(state);
ok(city().buildings.includes("stonewall") && !city().buildings.includes("palisade"), `stenmur ersatte pallisad: ${city().buildings}`);
const bal = cityResourceBalance(state, city(), techs);
ok(bal.stone?.used === 1 && bal.wood?.free === 1, `sten i anspråk, trä ledigt: ${JSON.stringify(bal)}`);
ok(wallAt({ q: city().q, r: city().r }, state.map, state.cities) === "Ringmur", "försvar: ringmur");
// tillbaka: pallisad ersätter stenmuren
state = setCityBuild(state, 0, id, "palisade").state;
state = { ...state, cities: state.cities.map(c => (c.id === id ? { ...c, production: 999 } : c)) };
state = round(state);
ok(city().buildings.includes("palisade") && !city().buildings.includes("stonewall"), `pallisad ersatte stenmur: ${city().buildings}`);
// Stenfästning (Gustafs beslut 2026-12-18): arbetare, Stenhuggning, 1 sten, +50 %; ersätter träfästningen och tvärtom
{
  const [ft] = cityTerritory(state.map, city()).filter(i => i !== center && i !== t1 && i !== t2 && state.map.terrain[i] === "field");
  const w = { id: 900, owner: 0, type: "worker", ...grid.coord(ft), mp: 2, home: id };
  // stenen används av inget annat nu (pallisaden står); en träfästning står redan på rutan
  let st = { ...state, units: [...state.units, w], forts: { [ft]: { owner: 0, city: id } } };
  ok(fortProblem({ ...st, rulesVersion: 49 }, w, techs, "stone") === "Stenfästning finns inte i det här spelet", "v49: ingen stenfästning");
  ok(/Stenhuggning/.test(fortProblem(st, w, START_TECHS, "stone") ?? ""), "stenfästning kräver Stenhuggning");
  ok(fortProblem(st, w, techs, "wood") === "Rutan har redan en träfästning", "samma slag går inte");
  ok(fortProblem(st, w, techs, "stone") == null, `stenfästning där träfästningen står: ${fortProblem(st, w, techs, "stone")}`);
  st = startFort(st, 0, 900, "stone").state;
  ok(cityResourceBalance(st, city(), techs).stone?.free === 0, "stenen i anspråk direkt");
  for (let k = 0; k < FORT_ROUNDS; k++) st = round(st);
  ok(st.forts[ft]?.kind === "stone" && st.forts[ft].city === id, `stenfästningen ersatte träfästningen: ${JSON.stringify(st.forts[ft])}`);
  const b = cityResourceBalance(st, st.cities.find(c => c.id === id), techs);
  ok(b.stone?.used === 1 && b.wood?.used === 1, `sten i anspråk (fästningen), trä bara för pallisaden: ${JSON.stringify(b)}`);
  ok(wallAt({ ...grid.coord(ft) }, st.map, st.cities, st.forts) === "Stenfästning", "försvar: stenfästning");
  ok(playerView(st, 1).map.forts?.[ft]?.kind === "stone" || !playerView(st, 1).map.forts?.[ft], "andra ser slaget (om de ser rutan)");
}
// Stenbro (Gustafs beslut 2026-12-18): som träbron men med sten; ersätter träbron och tvärtom
{
  const free = cityTerritory(state.map, city()).filter(i => i !== center && i !== t1 && i !== t2 && state.map.terrain[i] === "field");
  const bt = free[free.length - 1];
  const w = { id: 910, owner: 0, type: "worker", ...grid.coord(bt), mp: 2, home: id };
  const bt2 = techs.concat(["roadbuilding", "bridgebuilding"]);
  // flod på rutan, en träbro (väg + bro) står redan; stenen fri (pallisaden står, ingen stenfästning här)
  let st = { ...state, map: { ...state.map, rivers: { ...(state.map.rivers ?? {}), [bt]: [0] } }, units: [...state.units, w],
    roads: { ...(state.roads ?? {}), [bt]: 1 }, bridges: { [bt]: { owner: 0, city: id } },
    techs: state.techs.map((t, s) => (s === 0 ? [...new Set([...t, ...bt2])] : t)) };
  ok(roadProblem({ ...st, rulesVersion: 49 }, w, bt2, "stone") === "Stenbro finns inte i det här spelet", "v49: ingen stenbro");
  ok(roadProblem({ ...st, rulesVersion: 49 }, w, bt2, "wood") === "Rutan har redan en bro", "v49: bron står");
  ok(roadProblem(st, w, bt2, "wood") === "Rutan har redan en träbro & brygga", "samma slag går inte");
  ok(roadProblem(st, w, bt2, "stone") == null, `stenbro där träbron står: ${roadProblem(st, w, bt2, "stone")}`);
  st = startRoad(st, 0, 910, "stone").state;
  ok(cityResourceBalance(st, st.cities.find(c => c.id === id), bt2).stone?.free === 0, "stenen i anspråk direkt");
  for (let k = 0; k < 3; k++) st = round(st);
  ok(st.bridges[bt]?.kind === "stone" && st.roads[bt], `stenbron ersatte träbron: ${JSON.stringify(st.bridges[bt])}`);
  const b = cityResourceBalance(st, st.cities.find(c => c.id === id), bt2);
  ok(b.stone?.used === 1 && b.wood?.used === 1, `sten för bron, trä bara för pallisaden: ${JSON.stringify(b)}`);
  ok(roadProblem(st, { ...w, id: 911 }, bt2, "wood") !== "Rutan har redan en träbro & brygga", "träbro kan ersätta stenbron");
}
if (bad) { console.log(`stenmur: ${bad} fel`); process.exit(1); }
console.log("stenmur: OK");
