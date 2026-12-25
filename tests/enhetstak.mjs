// Regelversion 93 (Gustafs beslut 2026-12-23): enheter kostar ingen mat, i stället håller en boning ett högsta antal enheter efter storlek
import { createGame, foundCity, endTurn, setCityBuild, maxUnits, cityUnits, unitUpkeep, unitRoomProblem, transferProblem, buildWaitsForRoom, replayFor, playerView } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
[3, 3, 4, 4, 5, 5, 6].forEach((n, k) => ok(maxUnits({ size: k + 1 }) === n, `storlek ${k + 1}`));
const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5150 });
const start = foundCity(base, 0, base.units.find(u => u.owner === 0 && u.type === "settler").id).state;
const c = start.cities[0], round = s => endTurn(endTurn(s, 0).state, 1).state;
const filled = (n, rules, city = {}) => ({ ...start, rulesVersion: rules, cities: [{ ...c, ...city }],
  units: [...start.units.filter(u => u.home !== c.id), ...Array.from({ length: n }, (_, k) => ({ id: 5000 + k, owner: 0, type: "worker", q: c.q, r: c.r, mp: 2, home: c.id }))] });
const fails = fn => { try { fn(); return null; } catch (e) { return e.message; } };
ok(unitUpkeep(filled(3, 93).units, c, 93) === 0 && unitUpkeep(filled(3, 92).units, c, 92) === 3, "maten");
// börja bygga
ok(!fails(() => setCityBuild(filled(2, 93), 0, c.id, "warrior")), "plats kvar");
ok(/högst 3/.test(fails(() => setCityBuild(filled(3, 93), 0, c.id, "warrior")) ?? ""), "full boning kan inte börja bygga en enhet");
ok(!fails(() => setCityBuild(filled(3, 93, { size: 3 }), 0, c.id, "warrior")), "storlek 3 har plats för en fjärde");
ok(!fails(() => setCityBuild(filled(9, 92), 0, c.id, "warrior")), "v92: inget tak");
ok(!fails(() => setCityBuild(filled(3, 93), 0, c.id, "gatherFood")), "projekt går alltid");
// ett pågående bygge väntar, produktionen sparas, och ägaren får veta det en gång
const building = { build: "warrior", production: 100 };
const first = endTurn(endTurn(filled(3, 93, building), 0).state, 1), seen = replayFor([{ id: 1, ...first.event }], 0);
let st = first.state;
ok(cityUnits(st.units, c).length === 3 && st.cities[0].build === "warrior" && st.cities[0].production >= 100 && buildWaitsForRoom(st, st.cities[0]), "bygget väntar");
ok(seen.some(e => e.type === "stalled" && e.full && e.name === c.name), "ägaren får besked");
const second = endTurn(endTurn(st, 0).state, 1);
ok(!replayFor([{ id: 2, ...second.event }], 0).some(e => e.type === "stalled"), "beskedet kommer bara en gång");
st = round({ ...second.state, units: second.state.units.filter(u => u.id !== 5000) });
ok(cityUnits(st.units, c).length === 3 && st.cities[0].build == null && !st.cities[0].crowded, "klart när det finns plats");
ok(cityUnits(round(filled(3, 92, building)).units, c).length === 4, "v92: bygget blir klart");
// svält: boningen krymper, och har den då fler enheter än taket försvinner en slumpad enhet (Gustafs beslut 2026-12-23)
const hungry = { size: 3, store: 0, starving: true, territory: [gridOf(start.map).index(c.q, c.r)] };
for (const [n, size, left] of [[7, 9, 6], [6, 9, 6], [6, 8, 6], [9, 8, 8], [5, 7, 5], [6, 7, 5]]) {
  const r = endTurn(endTurn(filled(n, 93, { ...hungry, size }), 0).state, 1), note = replayFor([{ id: 3, ...r.event }], 0).find(e => e.type === "starved");
  ok(cityUnits(r.state.units, c).length === left && r.state.cities[0].size === size - 1, `svält ${size}, ${n} enheter: ${cityUnits(r.state.units, c).length} kvar, storlek ${r.state.cities[0].size}`);
  ok(note?.shrank && note.unitType === (left < n ? "worker" : null), "ägaren får veta om en enhet försvann");
}
// ett skepp med last lottas inte
{ const s = filled(4, 93, { ...hungry, size: 3 }), units = s.units.map(u => (u.id >= 5000 && u.id < 5003 ? { ...u, type: "galley", hp: 15 } : u));
  st = round({ ...s, units: [...units, ...[0, 1, 2].map(k => ({ id: 7000 + k, owner: 0, type: "archer", q: c.q, r: c.r, mp: 2, hp: 10, aboard: 5000 + k }))] });
  ok(!st.units.some(u => u.id === 5003) && [5000, 5001, 5002].every(id => st.units.some(u => u.id === id)), "lastade skepp är kvar"); }
// växer eller står boningen still är enheter över taket kvar
ok(cityUnits(round(filled(8, 93)).units, c).length === 8, "över taket utan att krympa");
st = round(filled(8, 92, { ...hungry, size: 9 }));
ok(cityUnits(st.units, c).length === 7 && st.cities[0].size === 9, "v92: en enhet svälter");
// överlåta till en full boning
const other = { ...c, id: 9500, name: "Annan", capital: false };
const world = (n, rules) => { const s = filled(1, rules); return { ...s, cities: [...s.cities, other], units: [...s.units, ...Array.from({ length: n }, (_, k) => ({ id: 6000 + k, owner: 0, type: "worker", q: c.q, r: c.r, home: 9500 }))] }; };
const unit = s => s.units.find(u => u.id === 5000);
ok(transferProblem(world(2, 93), unit(world(2, 93)), 9500) === null, "överlåtelse med plats");
ok(/högst 3/.test(transferProblem(world(3, 93), unit(world(3, 93)), 9500) ?? ""), "överlåtelse till full boning");
ok(transferProblem(world(3, 92), unit(world(3, 92)), 9500) === null, "v92: överlåtelse");
ok(unitRoomProblem(playerView(filled(3, 93), 0), c) !== null, "samma svar ur vyn");
// Barack (regelversion 99, Gustafs beslut 2026-12-25): Mönstring ger byggnaden, och boningen håller en enhet till
{
  const B = { buildings: ["barracks"] }, tech = (s, t = ["earlytools", "bronzeworking", "muster"]) => ({ ...s, techs: s.techs?.map((x, k) => (k ? x : t)) ?? [t, []] });
  [4, 4, 5, 5, 6].forEach((n, k) => ok(maxUnits({ size: k + 1, ...B }) === n, `barack, storlek ${k + 1}`));
  ok(!fails(() => setCityBuild(tech(filled(1, 99)), 0, c.id, "barracks")), "går att bygga med Mönstring");
  ok(/Mönstring/.test(fails(() => setCityBuild(tech(filled(1, 99), ["earlytools", "bronzeworking"]), 0, c.id, "barracks")) ?? ""), "kräver Mönstring");
  ok(fails(() => setCityBuild(tech(filled(1, 98)), 0, c.id, "barracks")), "v98: finns inte");
  ok(!fails(() => setCityBuild(tech(filled(3, 99, B)), 0, c.id, "warrior")) && /högst 4/.test(fails(() => setCityBuild(tech(filled(4, 99, B)), 0, c.id, "warrior")) ?? ""), "en fjärde enhet men inte en femte");
  ok(fails(() => setCityBuild(tech(filled(1, 99, B)), 0, c.id, "barracks")), "bara en barack per boning");
  // en full boning kan bygga baracken, och en enhet som väntat på plats blir klar när den står
  const done = round(tech(filled(3, 99, { build: "barracks", production: 100 })));
  ok(done.cities[0].buildings?.join() === "barracks" && done.cities[0].build == null, "baracken blir klar i en full boning");
  ok(cityUnits(round(tech(filled(3, 99, { ...B, build: "warrior", production: 100 }))).units, c).length === 4, "enheten får plats");
}
console.log(`enhetstak: ${checks} kontroller, bad ${bad}`);
