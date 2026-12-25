// Byta eller avbryta bygge och forskning (regelversion 104, Gustafs beslut 2026-12-25): hälften försvinner, resten ligger kvar på det man
// lämnade och räknas med när man väljer det igen. Version 103: allt går förlorat.
import assert from "node:assert/strict";
import { createGame, foundCity, setCityBuild, setResearch, researchOffer, playerView, endTurn, cityAfterSwitch, RULES_VERSION } from "../src/shared/game.js";
import { techCost } from "../src/shared/techs.js";

assert.ok(RULES_VERSION >= 104);
const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7300 });
const settler = base.units.find(u => u.owner === 0 && u.type === "settler");
const founded = foundCity(base, 0, settler.id, "Prov").state, id = founded.cities[0].id;
const start = (rulesVersion, build, production) => ({ ...founded, rulesVersion, cities: founded.cities.map(c => (c.id === id ? { ...c, build, production } : c)) });
const pick = (st, build) => setCityBuild(st, 0, id, build).state, city = st => st.cities.find(c => c.id === id);
const has = (st, production, saved, text) => { assert.equal(city(st).production, production, text); assert.deepEqual(city(st).saved, saved, text); };

// Produktionen
has(pick(start(103, "warrior", 12), "worker"), 0, undefined, "v103: allt förlorat");
let st = pick(start(104, "warrior", 12), "worker");
has(st, 0, { warrior: 6 }, "v104: hälften ligger kvar, det nya börjar från noll");
has(pick(st, "warrior"), 6, undefined, "tillbaka: hälften räknas med, och arbetaren hade inget");
st = pick({ ...st, cities: st.cities.map(c => (c.id === id ? { ...c, production: 5 } : c)) }, "warrior");
has(st, 6, { worker: 2.5 }, "båda byggena minns sitt");
has(pick(st, "warrior"), 6, { worker: 2.5 }, "samma bygge igen: oförändrat");
has(pick(st, null), 0, { worker: 2.5, warrior: 3 }, "varje byte halverar igen, även att avbryta");
has(pick(start(104, null, 4), "warrior"), 4, undefined, "inget bygge: det samlade följer med som förut");
has(pick({ ...pick(start(104, "warrior", 12), null) }, "warrior"), 6, undefined, "avbrutet och valt igen");
has(pick(start(104, "warrior", 0), "worker"), 0, undefined, "ingen produktion: inget att minnas");
const seen = pick(start(104, "warrior", 12), "worker");
assert.deepEqual(playerView(seen, 0).cities.find(c => c.id === id).saved, { warrior: 6 }, "ägaren ser det");
const other = { ...seen, explored: seen.explored.map(() => seen.map.terrain.map((_, i) => i)) };
assert.ok(!("saved" in playerView(other, 1).cities.find(c => c.id === id)), "andra ser det inte");
assert.equal(cityAfterSwitch(city(seen), "warrior", 104).production, 6, "listan räknar lika");

// Forskningen
const [a, b] = researchOffer({ ...founded, rulesVersion: 103 }, 0);
const res = (rulesVersion, r) => ({ ...founded, rulesVersion, research: [r, { tech: null, points: 0 }] });
assert.deepEqual(setResearch(res(103, { tech: a, points: 7 }), 0, b).state.research[0], { tech: b, points: 0 }, "v103: allt förlorat");
st = setResearch(res(104, { tech: a, points: 7 }), 0, b).state;
assert.deepEqual(st.research[0], { tech: b, points: 0, saved: { [a]: 3.5 } }, "v104: hälften ligger kvar");
assert.ok(!("saved" in playerView(st, 1).research), "andra ser det inte");
assert.deepEqual(setResearch(st, 0, a).state.research[0], { tech: a, points: 3.5 }, "tillbaka");
assert.deepEqual(setResearch(res(104, { tech: null, points: 4 }), 0, a).state.research[0], { tech: a, points: 4 }, "ingen forskning: poängen följer med");
// det som ligger kvar finns efter att en annan teknologi har blivit klar
st = { ...st, research: [{ ...st.research[0], points: techCost(b, 104) }, st.research[1]] };
st = endTurn(endTurn(st, 0).state, 1).state;   // boningens och forskningens runda räknas när ägarens nästa tur börjar
assert.ok(st.techs[0].includes(b) && st.research[0].tech === null && st.research[0].saved[a] === 3.5, "kvar när en annan blir klar");
console.log({ bad: 0 });
