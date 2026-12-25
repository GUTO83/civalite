// Enhetstabellen (src/shared/units.js, Gustafs önskemål 2026-12-25): förmågorna är fält i tabellen, inte villkor på en viss typ i koden
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createGame, UNIT_TYPES, BUILDABLE, newUnit, unitStrength, theUnit, buildProblem, buildExists, unitMoveCost, improveProblem, RULES_VERSION } from "../src/shared/game.js";
import { predictAttack, applyAttack, foeBonuses } from "../src/shared/combat.js";
import { CIV_UNITS } from "../src/shared/civunits.js";
import { gridOf } from "../src/shared/grid.js";
import { unitAbilities, unitStats } from "../src/client/unitinfo.js";

// ingen regel frågar efter en viss enhetstyp (en ny enhet ska inte kräva ändringar i koden)
const typed = new RegExp(`\\btype\\)? ?[!=]== ?"(${Object.keys(UNIT_TYPES).join("|")})"`);
const dirs = ["../src/shared/", "../src/client/"].map(d => new URL(d, import.meta.url));
for (const dir of dirs) for (const f of readdirSync(dir).filter(f => f.endsWith(".js"))) readFileSync(new URL(f, dir), "utf8").split("\n")
  .forEach((l, i) => assert.ok(!typed.test(l.replace(/\/\/.*$/, "")), `${f}:${i + 1} frågar efter en viss enhetstyp: lägg egenskapen i units.js`));
for (const t of Object.keys(UNIT_TYPES)) assert.ok(BUILDABLE.includes(t) && UNIT_TYPES[t].short, t);

const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150, civs: ["greece", "rome"] }), grid = gridOf(base.map);
const flat = { ...base, map: { ...base.map, terrain: base.map.terrain.map(() => "field"), rivers: {}, resources: {} }, relations: { "0-1": "war" }, met: [[1], [0]], cities: [], currentSeat: 0 };
const at = grid.index(8, 5), beside = grid.neighbors(at)[0].j, { q, r } = grid.coord(at);
const unit = (id, owner, type, i, more = {}) => ({ ...newUnit(id, owner, type, grid.coord(i).q, grid.coord(i).r), ...more });
const horse = { gear: { horse: { ready: true } } }, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);

// en påhittad enhet: en rad i tabellen räcker för striden, namnet, bygget, vattnet och texterna
UNIT_TYPES.axeman = { name: "Yxman", moves: 2, civilian: false, cost: 30, maxHp: 10, strength: 4, ancientStrength: 2, requires: "bronzeworking", rules: RULES_VERSION + 1, canoe: true,
  bonuses: [{ name: "Mot bågskytt", value: 0.5, vs: { type: "archer" }, info: "i strid mot bågskyttar" }, { name: "Mot häst", value: 0.25, vs: { gear: "horse" }, onFoot: true, info: "i strid mot häst" }] };
const fight = (type, more = {}, mine = {}) => { const s = { ...flat, units: [unit(1, 0, "axeman", beside, mine), unit(2, 1, type, at, more)] }; return { s, p: predictAttack(s, s.units[0], q, r) }; };
near(fight("archer").p.attacker.strength, 4 * 1.5);
near(fight("archer", horse).p.attacker.strength, 4 * 1.75);   // bonusarna läggs ihop
near(foeBonuses({ type: "axeman", ...horse }, { type: "warrior", ...horse }).length, 0);   // onFoot
assert.deepEqual(fight("warrior").p.attacker.bonuses, []);
{ const { s, p } = fight("archer"); let sum = 0; for (let k = 0; k < 2000; k++) sum += applyAttack({ ...s, combats: k * 7 }, 0, 1, q, r).event.payload.toDefender;
  assert.ok(Math.abs(sum / 2000 - p.expected.toDefender) < 0.1, "striden följer beskedet"); }
assert.equal(unitStrength({ type: "axeman", owner: 0 }, { eras: ["ancient"] }), 6);
assert.equal(theUnit("axeman"), "yxmanen");   // mönstret; the i tabellen ger en annan form
assert.equal(buildProblem("axeman", []), "Kräver Bronssmide");
assert.ok(!buildExists("axeman", flat) && buildExists("axeman", { ...flat, rulesVersion: RULES_VERSION + 1 }), "rules: finns inte i äldre spel");
const wet = { ...flat, map: { ...flat.map, terrain: flat.map.terrain.map(() => "coast") }, techs: [["canoebuilding"], []] };
assert.equal(unitMoveCost(wet, { type: "axeman", owner: 0 }, at), 1);
assert.match(improveProblem(flat, unit(1, 0, "axeman", at), "wood", []), /Bara en arbetare/);
assert.ok(unitAbilities("axeman").includes("Får +50 % i strid mot bågskyttar.") && unitStats(unit(1, 0, "axeman", at), { ...flat, eras: ["stone", "stone"] }).length > 2);
delete UNIT_TYPES.axeman;

// en civilisations egen enhet kan också ha bonusar, utöver den vanliga enhetens
CIV_UNITS.legionary = { civ: "rome", base: "spearman", gear: null, strength: 0, name: "Legionär", the: "legionären", build: "swordsman", bonuses: [{ name: "Mot krigare", value: 0.2, vs: { type: "warrior" }, info: "i strid mot krigare" }] };
assert.deepEqual(foeBonuses(unit(1, 1, "spearman", at), unit(2, 0, "warrior", at, horse), flat).map(b => b.name), ["Mot häst", "Mot krigare"]);
assert.deepEqual(foeBonuses(unit(1, 0, "spearman", at), unit(2, 1, "warrior", at), flat), []);
delete CIV_UNITS.legionary;
console.log("enheter: OK");
