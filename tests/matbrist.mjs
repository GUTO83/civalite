// Matbrist (Gustafs beslut 2026-12-06): består bristen när ägarens tur börjar försvinner en enhet med boningen som
// hemboning (en per tur); finns ingen krymper boningen. Ägaren får veta det i uppspelningen.
import { createGame, foundCity, endTurn, cityFood, cityResources, unitUpkeep, citySize, replayFor, growthOutlook, disbandUnit, feedCity, shrinkRounds, STORE_MAX, STORE_BIG, buildExists, storeMax } from "../src/shared/game.js";
let checks = 0, bad = 0, games = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
for (let g = 0; g < 20 && games < 10; g++) {
  // regelversion 4 (pågående spel): enheten försvinner direkt
  let state = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3300 + g }), rulesVersion: 4 };
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  state = foundCity(state, 0, settler.id).state;
  const c0 = state.cities[0];
  const food = cityFood(state.map, c0, 1, cityResources(state, c0, []), null, 0).produced;
  // så många enheter att det blir brist: storlek 1 äter 2
  const need = Math.max(0, Math.ceil(food - 2)) + 3;
  const extra = Array.from({ length: need }, (_, k) => ({ id: 5000 + k, owner: 0, type: "warrior", q: c0.q, r: c0.r, home: c0.id }));
  state = { ...state, units: [...state.units.filter(u => u.home !== c0.id), ...extra] };
  games++;
  const before = state.units.filter(u => u.home === c0.id).length;
  ok(growthOutlook(state.map, c0, 1, cityResources(state, c0, []), null, unitUpkeep(state.units, c0)).kind === "starve", "utsikten säger inte brist");
  const events = [];
  let r = endTurn(state, 0); events.push({ id: 1, ...r.event }); state = r.state;
  r = endTurn(state, 1); events.push({ id: 2, ...r.event }); state = r.state;
  const after = state.units.filter(u => u.home === c0.id).length;
  ok(after === before - 1, `en enhet ska försvinna (${before} → ${after})`);
  ok(citySize(state.cities[0]) === citySize(c0), "boningen krympte trots enheter");
  ok(replayFor(events, 0).some(e => e.type === "starved" && e.unitType === "warrior"), "ägaren får inte veta");
  // utan enheter: krymper (från storlek 3)
  let s2 = { ...state, units: state.units.filter(u => u.home !== c0.id), cities: state.cities.map(c => ({ ...c, size: 3, food: 5 })) };
  const f2 = cityFood(s2.map, s2.cities[0], 1, cityResources(s2, s2.cities[0], []), null, 0);
  if (f2.surplus < 0) {
    s2 = endTurn(endTurn(s2, 0).state, 1).state;
    ok(citySize(s2.cities[0]) === 2, "boningen krympte inte");
  }
}
// regelversion 5: matförråd (Gustafs önskemål 2026-12-10)
{
  const c = { size: 2, food: 4, store: 6 };
  // överskott fyller förrådet först, resten till tillväxten
  // "minskar om N rundor" i Översikt stämmer med reglerna runda för runda, för olika förråd, underskott och varningsturer
  for (const store of [0, 1, 3, 4, 7, 9.6, 10]) for (const lack of [0.4, 1, 2, 3, 4, 12]) for (const starving of [false, true]) {
    if (starving && store >= lack) continue;   // en svältande boning har inget förråd som räcker
    let b = { size: 3, food: 5, store, starving }, n = 0;
    const said = shrinkRounds(b, -lack);
    while (b.size === 3 && n < 99) { b = { ...b, ...feedCity(b, -lack, false) }; n++; }
    if (said !== n) { console.log("FEL: minskar om", said, "men det tog", n, { store, lack, starving }); process.exitCode = 1; }
  }
  if (shrinkRounds({ size: 1, store: 0 }, -2) !== null || shrinkRounds({ size: 3, store: 0 }, 1) !== null) { console.log("FEL: minskar inte vid storlek 1 eller överskott"); process.exitCode = 1; }
  let f = feedCity(c, 7, false);
  ok(f.store === STORE_MAX && f.food === 7 && f.size === 2, `förrådet fylls först (${JSON.stringify(f)})`);
  // tillväxt tömmer inte förrådet
  f = feedCity({ size: 1, food: 14, store: STORE_MAX }, 3, false);
  ok(f.size === 2 && f.store === STORE_MAX && f.food === 2, "tillväxt tömde förrådet");
  // underskott tas ur förrådet, tillväxten rörs inte
  f = feedCity(c, -2, true);
  ok(f.store === 4 && f.food === 4 && !f.starving && !f.dies, "underskott ur förrådet");
  // förrådet räcker inte: varning först, sedan dör en enhet, utan enheter krymper boningen
  f = feedCity({ size: 2, food: 4, store: 1 }, -2, true);
  ok(f.store === 0 && f.starving && !f.dies, "varningsturen");
  ok(feedCity({ size: 2, food: 4, store: 0, starving: true }, -2, true).dies, "ingen enhet dör efter varningen");
  f = feedCity({ size: 2, food: 4, store: 0, starving: true }, -2, false);
  ok(f.size === 1 && f.shrank, "krymper inte utan enheter");
  ok(feedCity({ size: 1, store: 0, starving: true }, -2, false).size === 1, "under storlek 1");
  ok(!feedCity({ size: 2, store: 0, starving: true }, 1, true).starving, "svälten slutar inte");
}
// Större förråd (Gustafs önskemål 2026-12-10): rymmer STORE_BIG, finns bara från regelversion 5
{
  const big = { size: 2, food: 0, store: 8, buildings: ["granary"] };
  ok(storeMax(big) === STORE_BIG && STORE_BIG === 20, "förrådet blir inte 20");
  const f = feedCity(big, 15, false);
  ok(f.store === 20 && f.food === 3, `större förråd fylls till 20 (${JSON.stringify(f)})`);
  ok(feedCity({ size: 2, food: 0, store: 18 }, 0, false).store === STORE_MAX, "rivet förråd behåller över 10");
  ok(buildExists("granary", { rulesVersion: 5 }) && !buildExists("granary", { rulesVersion: 4 }) && buildExists("palisade", {}), "byggnaden finns i fel version");
}
// hela turer i regelversion 5: förrådet töms, en varningstur, sedan en enhet per tur
for (let g = 0; g < 20; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3300 + g });
  state = { ...state, rulesVersion: 92 };   // från 93 kostar enheter ingen mat (enhetstak.mjs)
  if (state.rulesVersion < 5) { bad++; break; }
  const settler = state.units.find(u => u.owner === 0 && u.type === "settler");
  state = foundCity(state, 0, settler.id).state;
  const c0 = state.cities[0];
  ok(c0.store === 0, "ny boning saknar förråd");
  const prod = cityFood(state.map, c0, 1, cityResources(state, c0, []), null, 0, 0, state.rulesVersion).produced;
  const need = Math.max(0, Math.ceil(prod - 2)) + 3;
  const extra = Array.from({ length: need }, (_, k) => ({ id: 5000 + k, owner: 0, type: "warrior", q: c0.q, r: c0.r, home: c0.id }));
  state = { ...state, units: [...state.units.filter(u => u.home !== c0.id), ...extra], cities: state.cities.map(c => ({ ...c, store: STORE_MAX })) };
  const deficit = -cityFood(state.map, state.cities[0], 1, cityResources(state, state.cities[0], []), null, unitUpkeep(state.units, state.cities[0]), 0, state.rulesVersion).surplus;
  const homed = () => state.units.filter(u => u.home === c0.id).length;
  const before = homed(), covered = Math.floor(STORE_MAX / deficit);
  const out = growthOutlook(state.map, state.cities[0], 1, cityResources(state, state.cities[0], []), null, unitUpkeep(state.units, state.cities[0]), 0, state.rulesVersion);
  ok(out.kind === "draw" && out.rounds === covered, `utsikten (${JSON.stringify(out)}, ${covered})`);
  const round = () => { state = endTurn(endTurn(state, 0).state, 1).state; };
  for (let k = 0; k < covered; k++) round();
  ok(homed() === before, "en enhet dog medan förrådet räckte");
  round();   // förrådet räcker inte helt: varningstur
  ok(homed() === before && state.cities[0].starving, "varningsturen");
  round();
  ok(homed() === before - 1, "ingen enhet dog efter varningen");
  round();
  ok(homed() === before - 2, "en enhet per tur");
  break;
}
// upplösa en enhet (Gustafs önskemål 2026-12-06)
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3399 });
  const w = st.units.find(u => u.owner === 0 && u.type === "warrior");
  ok(!disbandUnit(st, 0, w.id).state.units.some(u => u.id === w.id), "enheten finns kvar");
  let threw = false; try { disbandUnit(st, 1, w.id); } catch { threw = true; }
  ok(threw, "annans tur/enhet");
}
console.log(`matbrist: ${games} spel, ${checks} kontroller, bad ${bad}`);
