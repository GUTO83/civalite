// "Boning" visas som "stad" från tidiga antiken (Gustafs beslut 2026-12-19, src/client/words.js)
import assert from "node:assert/strict";
import { cityWords } from "../src/client/words.js";
for (const [a, b] of [
  ["Boningen räknas redan som väg", "Staden räknas redan som väg"],
  ["Enhetens hemboning. Boningens namn", "Enhetens hemstad. Stadens namn"],
  ["inom en egen bonings gräns", "inom en egen stads gräns"],
  ["• Knyt samman boningarna, alla dina boningar, boningarnas", "• Knyt samman städerna, alla dina städer, städernas"],
  ["Hemboningen har", "Hemstaden har"], ["Örnboningen och besvärjelse", "Örnboningen och besvärjelse"],
]) assert.equal(cityWords(a), b);
assert.equal(cityWords("Boning · Min Boning (1) växer", ["Min Boning (1)", "Rom"]), "Stad · Min Boning (1) växer");
console.log("stadsord: OK");
