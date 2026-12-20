// Turloggen: snittiden per drag skrivs i timmar, över ett dygn i dygn
import assert from "node:assert/strict";
import { formatTurnTime } from "../src/shared/players.js";

assert.equal(formatTurnTime(0), "0,0 timmar");
assert.equal(formatTurnTime(1800), "0,5 timmar");
assert.equal(formatTurnTime(3 * 3600 + 720), "3,2 timmar");
assert.equal(formatTurnTime(24 * 3600), "24,0 timmar");
assert.equal(formatTurnTime(36 * 3600), "1,5 dygn");
console.log("turlogg: ok");

// Speltempo: bara ett snitt över tempots max passar inte; snabbare passar alltid
import { tempoFits } from "../src/shared/players.js";
const fits = (tempo, seconds) => tempoFits(tempo, seconds == null ? null : { seconds });
// gränserna (Gustafs önskemål 2026-12-20): Var på tå 2 timmar, Så snart du kan 5 timmar, Ses imorgon 1 dygn
assert.ok(fits("alert", null) && fits(undefined, 1e6) && fits("week", 86400) && !fits("week", 86401));
assert.ok(fits("alert", 7200) && !fits("alert", 7201));
assert.ok(fits("soon", 60) && fits("soon", 18000) && !fits("soon", 18001) && fits("week", 60));
// LAN party (Gustafs önskemål 2026-12-18): går att välja och har en ruta för alla
import { GAME_TEMPOS } from "../src/shared/players.js";
import { checkSettings } from "../src/shared/game.js";
checkSettings({ shape: "pangea", size: "medium", players: 3, tempo: "lan" });
assert.ok(GAME_TEMPOS.lan.always && Object.entries(GAME_TEMPOS).every(([k, t]) => k === "lan" || !t.always));
console.log("speltempo: ok");

// Natten 22–07 svensk tid räknas inte (Gustafs beslut 2026-12-18)
import { awakeSeconds } from "../src/shared/players.js";
const t = s => Date.parse(s), awake = (a, b) => awakeSeconds(t(a), t(b)) / 3600;
assert.equal(awake("2026-12-13T10:00:00+01:00", "2026-12-13T12:00:00+01:00"), 2);    // dag: hela tiden
assert.equal(awake("2026-12-13T21:00:00+01:00", "2026-12-14T08:00:00+01:00"), 2);    // över natten: 11 h − 9 h
assert.equal(awake("2026-12-13T22:30:00+01:00", "2026-12-13T23:30:00+01:00"), 0);    // före midnatt
assert.equal(awake("2026-12-14T02:00:00+01:00", "2026-12-14T07:30:00+01:00"), 0.5);  // börjar efter midnatt
assert.equal(awake("2026-12-13T12:00:00+01:00", "2026-12-15T12:00:00+01:00"), 30);   // två dygn: 48 − 18
assert.equal(awake("2026-07-01T21:30:00+02:00", "2026-07-02T07:30:00+02:00"), 1);    // sommartid
assert.equal(awake("2026-03-28T21:00:00+01:00", "2026-03-29T08:00:00+02:00"), 2);    // natten när sommartiden börjar
// Drag helt på natten hoppas över (null), utom i LAN party där all tid räknas
import { turnSeconds } from "../src/shared/players.js";
const night = [t("2026-12-13T23:00:00+01:00"), t("2026-12-13T23:10:00+01:00")], over = [t("2026-12-13T21:58:00+01:00"), t("2026-12-14T07:03:00+01:00")];
assert.equal(turnSeconds("alert", ...night), null);
assert.equal(turnSeconds("lan", ...night), 600);
assert.equal(turnSeconds("alert", ...over), 300);
assert.equal(turnSeconds("alert", night[0], night[0]), 0);
console.log("natten: ok");

// Spel och snitt totalt och per speltempo (Gustafs önskemål 2026-12-18)
import { playerStats } from "../src/shared/players.js";
const drag = (game_code, tempo, min) => ({ game_code, tempo, started_at: "2026-12-14T10:00:00+01:00", ended_at: new Date(t("2026-12-14T10:00:00+01:00") + min * 60000).toISOString() });
const log = [drag("A", "lan", 1), drag("A", "lan", 3), drag("B", "soon", 120), drag("C", null, 60)];
assert.deepEqual(playerStats(log, [{ code: "B", tempo: "soon" }, { code: "D", tempo: "soon" }]), {
  total: { games: 3, turnTime: { seconds: 2480, count: 3 } },   // C har okänt tempo och räknas inte
  tempos: [
    { tempo: "lan", games: 1, turnTime: { seconds: 120, count: 2 } },
    { tempo: "soon", games: 2, turnTime: { seconds: 7200, count: 1 } },   // D har inga drag än
  ] });
{
  const n = (game_code, tempo) => ({ game_code, tempo, started_at: "2026-12-14T23:00:00+01:00", ended_at: "2026-12-14T23:10:00+01:00" });
  assert.deepEqual(playerStats([n("A", "lan"), n("B", "soon"), drag("B", "soon", 120), n("C", "alert")]), {
    total: { games: 3, turnTime: { seconds: 3900, count: 2 } },
    tempos: [
      { tempo: "lan", games: 1, turnTime: { seconds: 600, count: 1 } },
      { tempo: "alert", games: 1, turnTime: null },   // bara ett drag på natten: spelet räknas, men inget snitt
      { tempo: "soon", games: 1, turnTime: { seconds: 7200, count: 1 } },
    ] });
}
assert.deepEqual(playerStats([]), { total: { games: 0, turnTime: null }, tempos: [] });
console.log("statistik: ok");
