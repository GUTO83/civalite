// Texter till spelaren nämner vilken enhet det är, aldrig "figur" (Gustafs önskemål 2026-12-19)
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { theUnit, theUnitCap, UNIT_TYPES, replayFor } from "../src/shared/game.js";
assert.deepEqual(Object.keys(UNIT_TYPES).map(theUnit).sort(), ["arbetaren", "bosättaren", "bågskytten", "galären", "krigaren", "murbräckan", "spjutmannen"]);
assert.equal(theUnitCap({ type: "spearman" }), "Spjutmannen");
assert.equal(theUnit(undefined), "enheten");
const root = new URL("..", import.meta.url), files = ["index.html", "supabase/functions/game/index.ts"];
for (const d of ["src/client", "src/shared"]) files.push(...readdirSync(new URL(d, root)).filter(f => f.endsWith(".js")).map(f => `${d}/${f}`));
for (const f of files) readFileSync(new URL(f, root), "utf8").split("\n").forEach((line, i) => {
  const code = line.replace(/(^|\s)\/\/.*$/, "").replace(/\/\*.*?\*\//g, "").replace(/<!--.*?-->/g, "");
  if (/^\s*\*/.test(code)) return;
  assert.ok(!/figur(?!e)|figurer/i.test(code), `${f}:${i + 1} skriver "figur": ${code.trim().slice(0, 120)}`);
});
// den som får något bränt får veta av vilken enhet
const ev = { id: 1, seat: 0, type: "raze", payload: { unitType: "spearman", kind: "fort", tile: 5, at: [0, 0], owner: 1 } };
assert.equal(replayFor([ev], 1)[0].unitType, "spearman");
console.log("enhetsnamn: OK");
// Rutan vid dubbelklick: varje enhetstyp har fakta och en beskrivning av vad den kan (Gustafs önskemål 2026-12-23)
const { unitStats, unitAbilities } = await import("../src/client/unitinfo.js");
for (const type of Object.keys(UNIT_TYPES)) {
  const stats = unitStats({ type, owner: 0, home: 1, mp: 0 }, { rulesVersion: 91, eras: ["stone"] });
  assert.ok(stats.length >= 3 && stats.every(([n, v]) => n && !/undefined|NaN|null/.test(String(v))), `fakta om ${type}`);
  assert.ok(unitAbilities(type, 91).length >= 2, `vad ${type} kan göra`);
}
// Byggnaderna har motsvarande ruta och en kort rad i listan
const { buildingStats, buildingShort, buildingAbilities } = await import("../src/client/unitinfo.js");
const { BUILDING_LIST } = await import("../src/shared/game.js");
for (const rules of [54, 79, 91]) for (const b of BUILDING_LIST) {
  const pv = { rulesVersion: rules, eras: ["ancient"], techs: [], cities: [] };
  assert.ok(buildingStats(b, pv, 0).every(([n, v]) => n && !/undefined|NaN|null/.test(String(v))), `fakta om ${b}`);
  assert.ok(buildingShort(b, pv, 0).length > 5 && !/undefined|NaN/.test(buildingShort(b, pv, 0)), `kort om ${b}`);
  assert.ok(buildingAbilities(b, rules).length, `vad ${b} gör`);
}
assert.equal(buildingShort("toolshed", { rulesVersion: 91 }, 0), "+2 produktion per runda");
assert.equal(buildingShort("palisade", { rulesVersion: 91 }, 0), "Försvarsbonus & hinder");
assert.equal(buildingShort("stonewall", { rulesVersion: 54 }, 0), "Försvarsbonus");
assert.equal(buildingShort("granary", { rulesVersion: 91 }, 0), "+2 mat per runda & större matförråd");
assert.equal(buildingShort("granary", { rulesVersion: 54 }, 0), "Större matförråd");
