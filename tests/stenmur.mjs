// Stenmur (Gustafs beslut 2026-12-18, regelversion 50): Stenhuggning, 1 sten i anspråk, +50 % försvar; ersätter pallisaden
// och tvärtom när den är klar. Finns inte i äldre spel.
import { createGame } from "./hjalp-tra.mjs";
import { foundCity, setCityBuild, endTurn, cityResourceBalance, cityTerritory, replacedWall } from "../src/shared/game.js";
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
ok(wallAt({ q: city().q, r: city().r }, state.map, state.cities) === "Stenmur", "försvar: stenmur");
// tillbaka: pallisad ersätter stenmuren
state = setCityBuild(state, 0, id, "palisade").state;
state = { ...state, cities: state.cities.map(c => (c.id === id ? { ...c, production: 999 } : c)) };
state = round(state);
ok(city().buildings.includes("palisade") && !city().buildings.includes("stonewall"), `pallisad ersatte stenmur: ${city().buildings}`);
if (bad) { console.log(`stenmur: ${bad} fel`); process.exit(1); }
console.log("stenmur: OK");
