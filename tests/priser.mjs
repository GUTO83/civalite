// Regelversion 116 (Gustafs beslut 2026-12-26): det som kräver en teknologi från tidiga antiken är dyrare; version 115 har de gamla priserna
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, buildCost, buildTurnsLeft, BUILDABLE, RULES_VERSION } from "../src/shared/game.js";
import { BUILDING_LIST, BUILDINGS, buildInfo, repairLeft, repairWall, wallMax } from "../src/shared/buildings.js";
import { TECHS } from "../src/shared/techs.js";
import { buildingStats } from "../src/client/unitinfo.js";

const old = { rulesVersion: 115 }, now = { rulesVersion: 116 };
assert.ok(RULES_VERSION >= 116);
const prices = { spearman: [24, 30], galley: [40, 60], ram: [40, 60], stonewall: [40, 60], barracks: [40, 60], library: [40, 60], repair_stonewall: [40, 60] };
for (const [type, [was, is]] of Object.entries(prices)) assert.deepEqual([buildCost(type, old), buildCost(type, now), buildCost(type)], [was, is, is], type);
// allt från tidiga antiken är med, och stenålderns priser är orörda
for (const type of [...BUILDABLE, ...BUILDING_LIST]) {
  const early = TECHS[buildInfo(type).requires]?.era === "ancient";
  assert.equal(!!prices[type], early, type);
  if (!early) assert.equal(buildCost(type, old), buildCost(type, now), type);
}
// bygget blir klart på sitt pris i båda versionerna, och rutan säger samma sak
const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 });
const start = foundCity(base, 0, base.units.find(u => u.owner === 0 && u.type === "settler").id).state;
const round = s => endTurn(endTurn(s, 0).state, 1).state;
for (const [w, cost] of [[old, 40], [now, 60]]) for (const short of [0, 30]) {
  const s = { ...start, ...w, cities: [{ ...start.cities[0], build: "library", production: cost - short }] };
  assert.equal(round(s).cities[0].build, short ? "library" : null);
  if (!short) assert.equal(buildTurnsLeft(s.map, s.cities[0], 1, null, null, 0, s), 1);
  assert.deepEqual(buildingStats("library", s, 0)[0], ["Kostnad", `${cost} produktion`]);
}
// reparationen följer murens pris: en halv ringmur kostar halva
{
  const city = { ...start.cities[0], buildings: ["stonewall"], wallHp: 10, build: "repair_stonewall", production: 0 };
  assert.equal(wallMax(city), BUILDINGS.stonewall.hp);
  assert.deepEqual([repairLeft(city, old), repairLeft(city, now)], [20, 30]);
  assert.deepEqual([old, now].map(w => repairWall({ ...city, production: 20 }, w).build), [null, "repair_stonewall"]);
}
console.log({ bad: 0 });
