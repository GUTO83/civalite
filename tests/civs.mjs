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
