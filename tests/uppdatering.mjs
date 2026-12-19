// Ny version när spelet öppnas igen (Gustafs önskemål 2026-12-19): sidan laddas om bara när det är ofarligt
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeUpdateCheck, versionIn } from "../src/client/update.js";
const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
assert.match(versionIn(page) ?? "", /^\d+\.\d+$/);   // versionen går att läsa ur den riktiga sidan
assert.equal(versionIn("<p>fel</p>"), null);
const run = async ({ latest = "0.2", away = 60000, safe = true, tried = null, store = true, during } = {}) => {
  let t = 0, reloads = 0;
  const c = makeUpdateCheck({ version: () => "0.1", now: () => t, canReload: () => safe, reload: () => reloads++,
    fetchPage: async () => { if (latest instanceof Error) throw latest; during?.(c, ms => { t += ms; }); return `<div id="version">v${latest}</div>`; },
    tried: { get: () => tried, set: v => { if (store) tried = v; return store; } } });
  c.hidden(); t += away;
  await c.visible();
  c.hidden(); t += away;
  const first = reloads;
  await c.visible();
  return [first, reloads];
};
assert.deepEqual(await run(), [1, 1]);                                   // ny version: en omladdning, aldrig en slinga
assert.deepEqual(await run({ latest: "0.1" }), [0, 0]);                  // samma version
assert.deepEqual(await run({ away: 5000 }), [0, 0]);                     // bara borta ett ögonblick
assert.deepEqual(await run({ safe: false }), [0, 0]);                    // ruta öppen eller drag på gång
assert.deepEqual(await run({ during: c => c.touch() }), [0, 0]);         // spelaren har börjat trycka
assert.deepEqual(await run({ during: (c, wait) => wait(7000) }), [0, 0]); // långsamt nät
assert.deepEqual(await run({ latest: new Error("nät") }), [0, 0]);
assert.deepEqual(await run({ store: false }), [0, 0]);                   // utan minne: hellre ingen omladdning än en slinga
console.log("uppdatering: ok");
