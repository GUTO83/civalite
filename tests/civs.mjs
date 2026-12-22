// Civilisationerna: namn och flagga finns, och inget boningsnamn finns hos två (vikingarna får inte dela med Sverige, 2026-12-19)
import assert from "node:assert/strict";
import { CIVS } from "../src/shared/civs.js";
import { CITY_NAME_MAX } from "../src/shared/game.js";
const seen = new Map();
for (const [id, c] of Object.entries(CIVS)) {
  assert.ok(c.name && c.flag.startsWith("<rect"), id);
  assert.ok(c.cityNames.length >= 10, `${id}: för få namn`);
  for (const n of c.cityNames) {
    assert.ok(n.length <= CITY_NAME_MAX, n);
    assert.ok(!seen.has(n), `${n} finns hos både ${seen.get(n)} och ${id}`);
    seen.set(n, id);
  }
}
console.log(`civs: ${Object.keys(CIVS).length} civilisationer, OK`);

// varje civilisation hör till en folkgrupp (hud- och hårfärg, looks.js), och en enhet behåller sin hårnyans
{
  const { peopleLook } = await import("../src/client/render/looks.js");
  for (const id of Object.keys(CIVS)) if (!peopleLook(id, 1)) throw new Error(`${id} saknar folkgrupp i PEOPLES (looks.js)`);
  if (peopleLook("sweden", 5).hair !== peopleLook("sweden", 5).hair) throw new Error("hårnyansen ändras");
}
