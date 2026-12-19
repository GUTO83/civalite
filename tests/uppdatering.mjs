// Ny version när spelet öppnas igen (Gustafs önskemål 2026-12-19): sidan laddas om bara när det är ofarligt
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeUpdateCheck, versionIn, loadMatching } from "../src/client/update.js";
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

// spelvyn hämtas när en ny version just lagts upp: omladdning i stället för ett fel, men aldrig i en slinga (2026-12-19)
const open = async ({ latest = "0.1", error = null, last = 0, store = true } = {}) => {
  let reloads = 0;
  const env = { version: () => "0.1", now: () => 1e6, wait: 30, reload: () => reloads++, last: { get: () => last, set: () => store },
    fetchPage: () => (latest === "slow" ? new Promise(() => {}) : latest ? Promise.resolve(`<div id="version">v${latest}</div>`) : Promise.reject(new Error("nät"))) };
  const load = () => (error ? Promise.reject(new Error(error)) : Promise.resolve("vy"));
  const out = await Promise.race([loadMatching(load, env).catch(e => `fel: ${e.message}`), new Promise(r => setTimeout(r, 80, "väntar"))]);
  return [out, reloads];
};
assert.deepEqual(await open(), ["vy", 0]);
assert.deepEqual(await open({ latest: "0.2" }), ["väntar", 1]);                        // ny version, även om filerna råkar passa ihop
assert.deepEqual(await open({ latest: "0.2", error: "binding" }), ["väntar", 1]);
assert.deepEqual(await open({ error: "binding" }), ["väntar", 1]);
assert.deepEqual(await open({ latest: "0.2", last: 1e6 - 5000 }), ["vy", 0]);          // laddade nyss om
assert.match((await open({ latest: "0.2", error: "binding", last: 1e6 - 5000 }))[0], /ny version har just lagts upp/);
assert.match((await open({ error: "binding", store: false }))[0], /ny version/);      // utan minne: hellre ett fel än en slinga
assert.deepEqual(await open({ latest: null, error: "nät" }), ["fel: nät", 0]);         // utan nät: ingen omladdning
assert.deepEqual(await open({ latest: "slow" }), ["vy", 0]);
console.log("uppdatering: ok");
