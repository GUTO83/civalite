// Matbrist: förrådet töms, sedan en varningstur, sedan krymper boningen (enheterna över taket: enhetstak.mjs)
import { createGame, foundCity, endTurn, cityFood, cityResources, growthOutlook, disbandUnit, feedCity, shrinkRounds, STORE_MAX, STORE_BIG, storeMax } from "../src/shared/game.js";
let checks = 0, bad = 0, games = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
// matförråd (Gustafs önskemål 2026-12-10)
{
  const c = { size: 2, food: 4, store: 6 };
  // överskott fyller förrådet först, resten till tillväxten
  // "minskar om N rundor" i Översikt stämmer med reglerna runda för runda, för olika förråd, underskott och varningsturer
  for (const store of [0, 1, 3, 4, 7, 9.6, 10]) for (const lack of [0.4, 1, 2, 3, 4, 12]) for (const starving of [false, true]) {
    if (starving && store >= lack) continue;   // en svältande boning har inget förråd som räcker
    let b = { size: 3, food: 5, store, starving }, n = 0;
    const said = shrinkRounds(b, -lack);
    while (b.size === 3 && n < 99) { b = { ...b, ...feedCity(b, -lack) }; n++; }
    if (said !== n) { console.log("FEL: minskar om", said, "men det tog", n, { store, lack, starving }); process.exitCode = 1; }
  }
  if (shrinkRounds({ size: 1, store: 0 }, -2) !== null || shrinkRounds({ size: 3, store: 0 }, 1) !== null) { console.log("FEL: minskar inte vid storlek 1 eller överskott"); process.exitCode = 1; }
  let f = feedCity(c, 7);
  ok(f.store === STORE_MAX && f.food === 7 && f.size === 2, `förrådet fylls först (${JSON.stringify(f)})`);
  // tillväxt tömmer inte förrådet
  f = feedCity({ size: 1, food: 14, store: STORE_MAX }, 3);
  ok(f.size === 2 && f.store === STORE_MAX && f.food === 2, "tillväxt tömde förrådet");
  // underskott tas ur förrådet, tillväxten rörs inte
  f = feedCity(c, -2);
  ok(f.store === 4 && f.food === 4 && !f.starving, "underskott ur förrådet");
  // förrådet räcker inte: varning först, sedan krymper boningen
  f = feedCity({ size: 2, food: 4, store: 1 }, -2);
  ok(f.store === 0 && f.starving, "varningsturen");
  f = feedCity({ size: 2, food: 4, store: 0, starving: true }, -2);
  ok(f.size === 1 && f.shrank, "krymper inte");
  ok(feedCity({ size: 1, store: 0, starving: true }, -2).size === 1, "under storlek 1");
  ok(!feedCity({ size: 2, store: 0, starving: true }, 1).starving, "svälten slutar inte");
}
// Större förråd (Gustafs önskemål 2026-12-10): rymmer STORE_BIG
{
  const big = { size: 2, food: 0, store: 8, buildings: ["granary"] };
  ok(storeMax(big) === STORE_BIG && STORE_BIG === 20, "förrådet blir inte 20");
  const f = feedCity(big, 15);
  ok(f.store === 20 && f.food === 3, `större förråd fylls till 20 (${JSON.stringify(f)})`);
  ok(feedCity({ size: 2, food: 0, store: 18 }, 0).store === STORE_MAX, "rivet förråd behåller över 10");
}
// hela turer: förrådet töms, en varningstur, sedan krymper boningen, och utsikten stämmer
for (let g = 0; g < 20 && games < 5; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3300 + g });
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  ok(state.cities[0].store === 0, "ny boning saknar förråd");
  state = { ...state, cities: state.cities.map(c => ({ ...c, size: 9, store: STORE_MAX })) };
  const c = () => state.cities[0], outlook = () => growthOutlook(state.map, c(), 1, cityResources(state, c(), []));
  const deficit = -cityFood(state.map, c(), 1, cityResources(state, c(), [])).surplus, covered = Math.floor(STORE_MAX / deficit);
  if (covered < 1) continue;
  games++;
  ok(outlook().kind === "draw" && outlook().rounds === covered, `utsikten (${JSON.stringify(outlook())}, ${covered})`);
  const round = () => { state = endTurn(endTurn(state, 0).state, 1).state; };
  for (let k = 0; k < covered; k++) round();
  ok(c().size === 9 && !c().starving, "krympte medan förrådet räckte");
  round();   // förrådet räcker inte helt: varningstur
  ok(c().size === 9 && c().starving && outlook().kind === "starve" && outlook().rounds === 1, "varningsturen");
  round();
  ok(c().size === 8, "krympte inte efter varningen");
}
ok(games > 0, "inget fall med brist");
// upplösa en enhet (Gustafs önskemål 2026-12-06)
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3399 });
  const w = st.units.find(u => u.owner === 0 && u.type === "warrior");
  ok(!disbandUnit(st, 0, w.id).state.units.some(u => u.id === w.id), "enheten finns kvar");
  let threw = false; try { disbandUnit(st, 1, w.id); } catch { threw = true; }
  ok(threw, "annans tur/enhet");
}
console.log(`matbrist: ${games} spel, ${checks} kontroller, bad ${bad}`);
