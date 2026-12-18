// Turloggen: snittiden per drag skrivs i timmar, över ett dygn i dygn
import assert from "node:assert/strict";
import { formatTurnTime } from "../src/shared/players.js";

assert.equal(formatTurnTime(0), "0,0 timmar");
assert.equal(formatTurnTime(1800), "0,5 timmar");
assert.equal(formatTurnTime(3 * 3600 + 720), "3,2 timmar");
assert.equal(formatTurnTime(24 * 3600), "24,0 timmar");
assert.equal(formatTurnTime(36 * 3600), "1,5 dygn");
console.log("turlogg: ok");

// Speltempo: högst 1 timme → Var på tå, upp till 1 dygn → Så snart du kan, därefter Ses nästa vecka
import { tempoOf, tempoFits } from "../src/shared/players.js";
assert.equal(tempoOf(0), "alert");
assert.equal(tempoOf(3600), "alert");
assert.equal(tempoOf(3601), "soon");
assert.equal(tempoOf(86400), "soon");
assert.equal(tempoOf(86401), "week");
assert.ok(tempoFits("alert", null));                 // inget snitt än: passar alla
assert.ok(tempoFits(undefined, { seconds: 1e6 }));   // äldre spel utan tempo
assert.ok(!tempoFits("alert", { seconds: 7200 }));
assert.ok(tempoFits("week", { seconds: 2e5 }));
// LAN party (Gustafs önskemål 2026-12-18): går att välja, har en ruta för alla och inget snitt hör till det
import { GAME_TEMPOS } from "../src/shared/players.js";
import { checkSettings } from "../src/shared/game.js";
checkSettings({ shape: "pangea", size: "medium", players: 3, tempo: "lan" });
assert.ok(GAME_TEMPOS.lan.always && Object.entries(GAME_TEMPOS).every(([k, t]) => k === "lan" || !t.always));
assert.ok(![0, 10, 1e4, 1e6].map(tempoOf).includes("lan"));
console.log("speltempo: ok");

// Natten 00–06 svensk tid räknas inte
import { awakeSeconds } from "../src/shared/players.js";
const t = s => Date.parse(s);
assert.equal(awakeSeconds(t("2026-12-13T10:00:00+01:00"), t("2026-12-13T12:00:00+01:00")), 7200);           // dag: hela tiden
assert.equal(awakeSeconds(t("2026-12-13T23:00:00+01:00"), t("2026-12-14T07:00:00+01:00")), 2 * 3600);       // över natten: 8 h − 6 h
assert.equal(awakeSeconds(t("2026-12-14T02:00:00+01:00"), t("2026-12-14T05:00:00+01:00")), 0);              // mitt i natten
assert.equal(awakeSeconds(t("2026-12-13T12:00:00+01:00"), t("2026-12-15T12:00:00+01:00")), 36 * 3600);      // två dygn: 48 − 12
assert.equal(awakeSeconds(t("2026-07-01T23:30:00+02:00"), t("2026-07-02T06:30:00+02:00")), 3600);           // sommartid
console.log("natten: ok");

// Spel och snitt totalt och per speltempo (Gustafs önskemål 2026-12-18)
import { playerStats } from "../src/shared/players.js";
const drag = (game_code, tempo, min) => ({ game_code, tempo, started_at: "2026-12-14T10:00:00+01:00", ended_at: new Date(t("2026-12-14T10:00:00+01:00") + min * 60000).toISOString() });
const log = [drag("A", "lan", 1), drag("A", "lan", 3), drag("B", "soon", 120), drag("C", null, 60)];
assert.deepEqual(playerStats(log, [{ code: "B", tempo: "soon" }, { code: "D", tempo: "soon" }]), {
  total: { games: 4, turnTime: { seconds: 46 * 60, count: 4 } },
  tempos: [
    { tempo: "lan", games: 1, turnTime: { seconds: 120, count: 2 } },
    { tempo: "soon", games: 2, turnTime: { seconds: 7200, count: 1 } },   // D har inga drag än
    { tempo: null, games: 1, turnTime: { seconds: 3600, count: 1 } },
  ] });
assert.deepEqual(playerStats([]), { total: { games: 0, turnTime: null }, tempos: [] });
console.log("statistik: ok");
