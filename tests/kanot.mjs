// Kanotbygge (Gustafs beslut 2026-12-14, regelversion 25): stridande enheter går på kustvatten och sjöar (inte hav), med samma
// regler för förflyttningen som arbetarna. Äldre spel och enheter utan teknologin: inte på vattnet.
import { createGame, unitMoveCost, foundCityProblem } from "../src/shared/game.js";
import { TECHS } from "../src/shared/techs.js";
import { combatStrength, RIVER_CITY_DEFENSE } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, checks = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
ok(JSON.stringify(TECHS.canoebuilding.requires) === '["woodworking","fishing"]', "Kanotbygge kräver Träarbete och Fiske");
const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7800 });
const find = t => st.map.terrain.findIndex(x => x === t);
const coast = find("coast"), sea = find("water"), lake = find("lake");
const canoe = { ...st, techs: [["earlytools", "woodworking", "fishing", "canoebuilding"], ["earlytools"]] };
for (const type of ["warrior", "archer"]) {
  const u = { id: 1, owner: 0, type, q: 0, r: 0 };
  ok(unitMoveCost(canoe, u, coast) === 1, `${type}: kustvatten med Kanotbygge`);
  if (lake >= 0) ok(unitMoveCost(canoe, u, lake) === 1, `${type}: sjö med Kanotbygge`);
  if (sea >= 0) ok(unitMoveCost(canoe, u, sea) == null, `${type}: inte hav`);
  ok(unitMoveCost(st, u, coast) == null, `${type}: utan Kanotbygge inte på vattnet`);
  ok(unitMoveCost({ ...canoe, rulesVersion: 24 }, u, coast) == null, `${type}: regelversion 24 inte på vattnet`);
}
// bosättaren går på vattnet med Kanotbygge (på flotten) men anlägger ingen boning där
ok(unitMoveCost(canoe, { id: 2, owner: 0, type: "settler", q: 0, r: 0 }, coast) === 1, "bosättaren med Kanotbygge på kustvattnet");
if (sea >= 0) ok(unitMoveCost(canoe, { id: 2, owner: 0, type: "settler", q: 0, r: 0 }, sea) == null, "bosättaren inte på hav");
ok(unitMoveCost(st, { id: 2, owner: 0, type: "settler", q: 0, r: 0 }, coast) == null, "bosättaren utan Kanotbygge");
ok(foundCityProblem(canoe, { id: 2, owner: 0, type: "settler", ...gridOf(st.map).coord(coast), mp: 2 }) === "Det går inte att anlägga en boning på vattnet", "boning på vattnet");
ok(unitMoveCost(canoe, { id: 3, owner: 0, type: "warrior", q: 0, r: 0, gear: { horse: { city: 1, ready: true } } }, coast) == null, "till häst: inte i kanot");
// i kanot: −50 % i försvar (Gustafs beslut 2026-12-14)
{
  const g = gridOf(st.map), field = st.map.terrain.findIndex(t => t === "field");
  const w = i => ({ id: 4, owner: 0, type: "warrior", ...g.coord(i), hp: 10 });
  ok(Math.abs(combatStrength(w(coast), st.map, true) - combatStrength(w(field), st.map, true) / 2) < 1e-9, "i kanot: halva försvaret");
  ok(Math.abs(combatStrength(w(coast), st.map, false) - combatStrength(w(field), st.map, false) / 2) < 1e-9, "i kanot: halva anfallet");
  const a = i => ({ ...w(i), type: "archer" });
  ok(Math.abs(combatStrength(a(coast), st.map, false) - combatStrength(a(field), st.map, false) / 2) < 1e-9, "i kanot: bågskytten skjuter med halv styrka");
}
// boning på en flod: försvararen +25 % från regelversion 27 (Gustafs beslut 2026-12-14)
{
  const g = gridOf(st.map), ri = st.map.terrain.findIndex((t, k) => t === "field" && st.map.rivers?.[k]?.length);
  const fi = st.map.terrain.findIndex((t, k) => t === "field" && !st.map.rivers?.[k]?.length);
  const w = i => ({ id: 4, owner: 0, type: "warrior", ...g.coord(i), hp: 10 });
  const city = i => [{ id: 1, owner: 0, ...g.coord(i), size: 1 }];
  const plain = combatStrength(w(fi), st.map, true, city(fi), null, 27);
  ok(Math.abs(combatStrength(w(ri), st.map, true, city(ri), null, 27) - plain * (1 + RIVER_CITY_DEFENSE)) < 1e-9, "boning vid flod +25 %");
  ok(Math.abs(combatStrength(w(ri), st.map, true, city(ri), null, 26) - plain) < 1e-9, "v26: ingen bonus");
  // mot distansanfall ingen flodbonus (regelversion 27)
  ok(Math.abs(combatStrength(w(ri), st.map, true, city(ri), null, 27, true) - plain) < 1e-9, "boning vid flod: ingen bonus mot distans");
  ok(Math.abs(combatStrength(w(ri), st.map, true, null, null, 27, true) - combatStrength(w(fi), st.map, true, null, null, 27, true)) < 1e-9, "flodruta: ingen bonus mot distans");
  ok(combatStrength(w(ri), st.map, true, null, null, 26, true) > combatStrength(w(fi), st.map, true, null, null, 26, true), "v26: flodbonus även mot distans");
}
console.log(`kanot: ${checks} kontroller, bad ${bad}`);
if (bad) process.exit(1);
