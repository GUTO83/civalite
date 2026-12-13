// Turloggen: snittiden per drag skrivs i timmar, över ett dygn i dygn
import assert from "node:assert/strict";
import { formatTurnTime } from "../src/shared/players.js";

assert.equal(formatTurnTime(0), "0,0 timmar");
assert.equal(formatTurnTime(1800), "0,5 timmar");
assert.equal(formatTurnTime(3 * 3600 + 720), "3,2 timmar");
assert.equal(formatTurnTime(24 * 3600), "24,0 timmar");
assert.equal(formatTurnTime(36 * 3600), "1,5 dygn");
console.log("turlogg: ok");
