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
// fler än taket: enheterna är kvar, även vid svält, då boningen krymper i stället
const hungry = { size: 3, store: 0, starving: true, territory: [gridOf(start.map).index(c.q, c.r)] };
st = round(filled(8, 93, { ...hungry, size: 9 }));
ok(cityUnits(st.units, c).length === 8 && st.cities[0].size === 8, `svält: ${cityUnits(st.units, c).length} enheter, storlek ${st.cities[0].size}`);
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
console.log(`enhetstak: ${checks} kontroller, bad ${bad}`);
