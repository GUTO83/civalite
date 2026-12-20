// Strid: skada efter styrka, terrängens försvarsbonus, slumpen, död och att anfallaren går in,
// civila förstörs, läkning, att andra inte ser hälsan och att anfallet spelas upp för den som såg det.
import { createGame, endTurn, playerView, reachableTiles, replayFor, unitHp, HEAL, HEAL_HOME, HEAL_CITY, HEAL_HOME_4, HEAL_CITY_4 } from "../src/shared/game.js";
import { applyAttack, attackProblem, attackTargets, combatStrength, expectedDamage, tileDefense, BASE_DAMAGE } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";

let fights = 0, bad = 0, leaks = 0;
const expectError = (fn, why) => { try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };

// två grannrutor på land (utan berg/is) där spelare 1 och 2 ställer var sin krigare
function setup(seed, terrainWanted = null) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
  const grid = gridOf(state.map);
  const land = i => ["field", "forest", "hill", "tundra"].includes(state.map.terrain[i]);
  for (let i = 0; i < grid.count; i++) {
    if (!land(i) || (terrainWanted && state.map.terrain[i] !== terrainWanted)) continue;
    const n = grid.neighbors(i).find(({ j }) => j !== undefined && land(j) && (!terrainWanted || state.map.terrain[j] !== "hill"));
    if (!n) continue;
    const a = grid.coord(n.j), d = grid.coord(i);
    state = { ...state, cities: [], units: [
      { id: 1, owner: 0, type: "warrior", q: a.q, r: a.r, mp: 2, hp: 10 },
      { id: 2, owner: 1, type: "warrior", q: d.q, r: d.r, mp: 2, hp: 10 },
    ], nextId: 3 };
    return { state, grid, attackerTile: n.j, defTile: i };
  }
  return null;
}

// lika styrka på slät mark: båda tar ungefär lika mycket
let sumA = 0, sumD = 0, n = 0;
for (let g = 0; g < 60; g++) {
  const s = setup(100 + g, "field");
  if (!s || s.state.map.rivers?.[s.defTile]?.length) continue;
  const d = s.grid.coord(s.defTile);
  const res = applyAttack(s.state, 0, 1, d.q, d.r);
  { const att = res.state.units.find(u => u.id === 1); if (att && (reachableTiles(res.state, att).size || !att.riverStep)) { bad++; console.log("kan gå efter anfall"); } }   // inget extrasteg längs floden (Gustafs önskemål 2026-12-06)
  const att = res.state.units.find(u => u.id === 1), def = res.state.units.find(u => u.id === 2);
  const tA = 10 - att.hp, tD = 10 - (def?.hp ?? 0);
  if (tA < BASE_DAMAGE - 1 || tA > BASE_DAMAGE + 1 || tD < BASE_DAMAGE - 1 || tD > BASE_DAMAGE + 1) { bad++; console.log("fel skada", tA, tD); }
  if (att.mp !== 0 || !att.acted) bad++;
  sumA += tA; sumD += tD; n++; fights++;
  // samma tillstånd ger samma resultat (slumpen är bestämd av servern)
  if (JSON.stringify(applyAttack(s.state, 0, 1, d.q, d.r).state.units) !== JSON.stringify(res.state.units)) bad++;
  // andra ser hälsan (Gustafs beslut 2026-12-03)
  for (const u of playerView(res.state, 1).units) { const real = res.state.units.find(x => x.id === u.id); if (u.owner === 0 && u.hp !== real.hp) { bad++; console.log("fel hälsa i vyn", u, real); } }
  // den anfallne ser anfallet i uppspelningen, med sin skada (och en notis om anfallet var utanför gränsen, typen attacked)
  const rep = replayFor([{ id: 1, ...res.event }], 1).filter(e => e.type !== "attacked");
  if (rep.length !== 1 || rep[0].type !== "attack" || rep[0].yourDamage !== tD) { bad++; console.log("fel uppspelning", rep); }
  if (replayFor([{ id: 1, ...res.event }], 0).length) bad++;
}
if (n && Math.abs(sumA / n - sumD / n) > 0.6) { bad++; console.log("ojämnt vid lika styrka", sumA / n, sumD / n); }

// terräng: försvar på kulle eller i skog ger mindre skada åt försvararen
for (const t of ["hill", "forest"]) {
  const s = setup(300, t);
  if (!s) { bad++; continue; }
  const def = s.state.units[1];
  if (tileDefense(s.state.map, s.defTile) < 0.25) bad++;
  const e = expectedDamage(combatStrength(s.state.units[0], s.state.map, false), combatStrength(def, s.state.map, true));
  if (!(e.toDefender < BASE_DAMAGE && e.toAttacker > BASE_DAMAGE)) { bad++; console.log("ingen terrängbonus", t, e); }
}

// död och att anfallaren går in; civila på rutan förstörs
{
  const s = setup(500, "field");
  const d = s.grid.coord(s.defTile);
  let state = { ...s.state, units: [...s.state.units.map(u => (u.id === 2 ? { ...u, hp: 1 } : u)), { id: 3, owner: 1, type: "worker", q: d.q, r: d.r, mp: 2 }] };
  const res = applyAttack(state, 0, 1, d.q, d.r);
  const att = res.state.units.find(u => u.id === 1);
  if (res.state.units.some(u => u.id === 2 || u.id === 3) || att.q !== d.q || att.r !== d.r || !res.event.payload.moved) { bad++; console.log("fel vid död"); }
  fights++;
  // bara civila: förstörs utan strid
  state = { ...s.state, units: [s.state.units[0], { id: 3, owner: 1, type: "settler", q: d.q, r: d.r, mp: 2 }] };
  const res2 = applyAttack(state, 0, 1, d.q, d.r);
  if (res2.state.units.some(u => u.id === 3) || res2.state.units.find(u => u.id === 1).hp !== 10) { bad++; console.log("civila"); }
  // regler
  expectError(() => applyAttack(s.state, 1, 2, s.grid.coord(s.attackerTile).q, s.grid.coord(s.attackerTile).r), "inte din tur");
  if (!attackProblem(s.state, { ...s.state.units[0], mp: 0 }, d.q, d.r)) bad++;
  if (!attackTargets(s.state, s.state.units[0]).has(s.defTile)) bad++;
  const far = s.grid.coord([...Array(s.grid.count).keys()].find(i => s.grid.dist(s.grid.coord(i), s.state.units[0]) > 2));
  if (!attackProblem(s.state, s.state.units[0], far.q, far.r)) bad++;
}

// läkning: stilla figur läker HEAL (HEAL_HOME inom egen gräns), en som anfallit läker inte
for (const v of [3, 4, 16, 17]) {
  const s0 = setup(600, "field");
  const s = { ...s0, state: { ...s0.state, rulesVersion: v } };
  const cityHeal = v >= 4 ? HEAL_CITY_4 : HEAL_CITY, homeHeal = v >= 4 ? HEAL_HOME_4 : HEAL_HOME;
  // utanför egen gräns: bara förskansad läker (Gustafs beslut 2026-12-05)
  const out = endTurn({ ...s.state, units: s.state.units.map(u => ({ ...u, hp: 4 })) }, 0).state;
  if (unitHp(out.units.find(u => u.id === 1)) !== 4) { bad++; console.log("läkte utanför gränsen utan förskansning"); }
  let state = { ...s.state, units: s.state.units.map(u => ({ ...u, hp: 4, ...(u.id === 1 ? { fortify: "done" } : {}) })) };
  state = endTurn(state, 0).state;
  if (unitHp(state.units.find(u => u.id === 1)) !== 4 + HEAL) { bad++; console.log("förskansad läker inte"); }
  // på en egen boning: HEAL_CITY
  const u1 = s.state.units.find(u => u.id === 1);
  const onCity = endTurn({ ...s.state, cities: [{ id: 9, owner: u1.owner, name: "X", q: u1.q, r: u1.r, size: 1 }],
    units: s.state.units.map(u => ({ ...u, hp: 4 })) }, 0).state;
  if (unitHp(onCity.units.find(u => u.id === 1)) !== 4 + cityHeal || cityHeal !== (v >= 4 ? 2 : 3)) { bad++; console.log(`v${v}: fel läkning på boningen`); }
  // inom egen gräns men inte på boningen: version 4 +1, äldre +2
  const cityAt = s.attackerTile === 0 ? 1 : 0, uTile = s.grid.index(u1.q, u1.r);
  const inBorder = endTurn({ ...s.state, cities: [{ id: 9, owner: u1.owner, name: "X", ...s.grid.coord(cityAt), size: 1, territory: [cityAt, uTile] }],
    units: s.state.units.map(u => ({ ...u, hp: 4 })) }, 0).state;
  if (unitHp(inBorder.units.find(u => u.id === 1)) !== 4 + homeHeal || homeHeal !== (v >= 4 ? 1 : 2)) { bad++; console.log(`v${v}: fel läkning inom gränsen`); }
  // version 17 (Gustafs önskemål 2026-12-13): förskansad +1 extra på boningen och inom gränsen
  const fort = st => ({ ...st, units: st.units.map(u => ({ ...u, hp: 4, ...(u.id === 1 ? { fortify: "done" } : {}) })) });
  const extra = v >= 17 ? HEAL : 0;
  const onCityF = endTurn(fort({ ...s.state, cities: [{ id: 9, owner: u1.owner, name: "X", q: u1.q, r: u1.r, size: 1 }] }), 0).state;
  if (unitHp(onCityF.units.find(u => u.id === 1)) !== 4 + cityHeal + extra) { bad++; console.log(`v${v}: fel läkning förskansad på boningen`); }
  const inBorderF = endTurn(fort({ ...s.state, cities: [{ id: 9, owner: u1.owner, name: "X", ...s.grid.coord(cityAt), size: 1, territory: [cityAt, uTile] }] }), 0).state;
  if (unitHp(inBorderF.units.find(u => u.id === 1)) !== 4 + homeHeal + extra) { bad++; console.log(`v${v}: fel läkning förskansad inom gränsen`); }
  state = { ...state, units: state.units.map(u => (u.id === 2 ? { ...u, acted: true } : u)) };
  state = endTurn(state, 1).state;
  if (unitHp(state.units.find(u => u.id === 2)) !== 4) { bad++; console.log("läkte fast den agerat"); }
  if (state.units.some(u => "acted" in u)) bad++;
  if (HEAL_HOME <= HEAL) bad++;
}
// närstrid kräver att figuren hade kunnat gå in på rutan (Gustafs beslut 2026-12-04)
let enterChecks = 0;
for (let seed = 500; seed < 560 && enterChecks < 10; seed++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
  const grid = gridOf(base.map);
  for (let i = 0; i < grid.count; i++) {
    if (base.map.terrain[i] !== "field" || base.map.rivers?.[i]?.length) continue;
    const n = grid.neighbors(i).find(({ j }) => j !== undefined && base.map.terrain[j] === "forest" && !base.map.rivers?.[j]?.length);
    if (!n) continue;
    const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(i), mp: 1 };
    const foe = { id: 2, owner: 1, type: "warrior", ...grid.coord(n.j) };
    const st = { ...base, cities: [], roads: {}, units: [me, foe], currentSeat: 0 };
    const { q, r } = grid.coord(n.j);
    if (!/förflyttning nog/.test(attackProblem(st, me, q, r) ?? "")) { bad++; console.log("1 poäng räcker inte in i skog – borde nekas"); }
    if (attackTargets(st, me).has(n.j)) { bad++; console.log("rutan borde inte vara röd"); }
    const full = { ...me, mp: 2 };
    if (attackProblem({ ...st, units: [full, foe] }, full, q, r)) { bad++; console.log("fulla poäng: borde gå"); }
    enterChecks++;
    break;
  }
}
if (enterChecks < 5) { bad++; console.log("för få fall för närstridsvillkoret"); }

// regelversion 32 (Gustafs beslut 2026-12-15): ingen slump – samma strid ger alltid samma skada, och den väntade
{
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 4242 });
  const g = gridOf(base.map);
  const a = base.map.terrain.findIndex((t, k) => t === "field" && !base.map.rivers?.[k]?.length
    && g.neighbors(k).some(({ j }) => j !== undefined && base.map.terrain[j] === "field" && !base.map.rivers?.[j]?.length));
  const d = g.neighbors(a).find(({ j }) => j !== undefined && base.map.terrain[j] === "field" && !base.map.rivers?.[j]?.length).j;
  const units = [{ id: 1, owner: 0, type: "warrior", ...g.coord(a), mp: 2, hp: 10 }, { id: 2, owner: 1, type: "warrior", ...g.coord(d), hp: 10 }];
  for (const rules of [31, 32, 34]) {
    const seen = new Set(), counts = {};
    for (let c = 0; c < (rules === 34 ? 400 : 12); c++) {
      const st = { ...base, rulesVersion: rules, units, cities: [], currentSeat: 0, combats: c, relations: { "0-1": "war" } };
      const ev = applyAttack(st, 0, 1, g.coord(d).q, g.coord(d).r).event.payload;
      seen.add(`${ev.toDefender}/${ev.toAttacker}`);
      counts[ev.toDefender] = (counts[ev.toDefender] ?? 0) + 1;
    }
    // v34: nedtonad slump – den väntade skadan i ungefär 60 %, ±1 ungefär 20 % vardera
    if (rules === 34) {
      const e = Math.round(expectedDamage(3, 3).toDefender), share = k => (counts[k] ?? 0) / 400;
      if (Math.abs(share(e) - 0.6) > 0.08 || Math.abs(share(e - 1) - 0.2) > 0.07 || Math.abs(share(e + 1) - 0.2) > 0.07) { bad++; console.log("v34: fel fördelning", counts); }
      continue;
    }
    const exp = expectedDamage(3, 3);
    if (rules >= 32 && (seen.size !== 1 || ![...seen][0].startsWith(String(Math.round(exp.toDefender))))) { bad++; console.log("v32: slump kvar", [...seen]); }
    if (rules < 32 && seen.size < 2) { bad++; console.log("v31: ingen slump", [...seen]); }
  }
}
console.log({ fights, avgTaken: n ? [(sumA / n).toFixed(2), (sumD / n).toFixed(2)] : null, bad, leaks });
// Krigare och bågskyttar +1 styrka i tidiga antiken (Gustafs beslut 2026-12-15)
{
  const { unitStrength, unitRangedStrength } = await import("../src/shared/game.js");
  const w = { owner: 0, type: "warrior", hp: 10 }, a = { owner: 0, type: "archer", hp: 10 }, s = { owner: 0, type: "settler" };
  const st = (rules, techs) => ({ rulesVersion: rules, techs: [techs, ["earlytools"]] });
  const stoneAll = ["earlytools", "woodworking", "hunting", "fishing", "agriculture", "flintknapping", "roadbuilding", "archery", "husbandry", "horsetaming", "canoebuilding"];
  const s36 = st(36, [...stoneAll, "bronzeworking"]);
  if (unitStrength(w, s36) !== unitStrength(w) + 1) { bad++; console.log("v36 antiken: krigare +1"); }
  // regelversion 71 (Gustafs beslut 2026-12-20): distansstyrkan 2 i stenåldern och 3 från tidiga antiken; närstridsstyrkan som förut
  for (const [rulesVersion, stone, ancient] of [[70, 3, 4], [71, 2, 3]]) {
    const at = era => ({ rulesVersion, eras: [era, era] }), later = "ancient";
    const got = [unitRangedStrength(a, at("stone")), unitRangedStrength(a, at(later)), unitStrength(a, at("stone")), unitStrength(a, at(later))];
    if (got.join() !== [stone, ancient, 1, 2].join()) { bad++; console.log(`v${rulesVersion}: bågskyttens styrka`, got); }
  }
  if (unitRangedStrength(a, s36) !== unitRangedStrength(a) + 1 || unitStrength(a, s36) !== unitStrength(a) + 1) { bad++; console.log("v36 antiken: bågskytt +1"); }
  if (unitStrength(w, st(36, stoneAll)) !== unitStrength(w)) { bad++; console.log("v36 stenåldern: ingen bonus"); }
  if (unitStrength(w, { rulesVersion: 36, eras: ["ancient", "stone"] }) !== unitStrength(w) + 1) { bad++; console.log("vyn: eras"); }
  if (unitStrength(s, s36) !== unitStrength(s)) { bad++; console.log("bosättare ska inte få bonus"); }
}
// Regelversion 37 (Gustafs beslut 2026-12-16): till häst +25 % när striden står på fält, tundra eller öken
{
  const { horseOpen, predictAttack } = await import("../src/shared/combat.js");
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 4242 });
  const g = gridOf(base.map), T = base.map.terrain;
  const field = T.findIndex(t => t === "field"), forest = T.findIndex(t => t === "forest");
  const rider = { owner: 0, type: "warrior", hp: 10, gear: { horse: { ready: true } } };
  if (horseOpen(rider, base.map, field, 37) !== 0.25) { bad++; console.log("v37: fält +25 %"); }
  if (horseOpen(rider, base.map, forest, 37) !== 0) { bad++; console.log("v37: skog ingen bonus"); }
  if (horseOpen(rider, base.map, field, 36) !== 0) { bad++; console.log("v36: ingen bonus"); }
  if (horseOpen({ ...rider, gear: {} }, base.map, field, 37) !== 0) { bad++; console.log("utan häst: ingen bonus"); }
  // i anfallsrutan: ryttaren anfaller en krigare på ett fält
  const d = T.findIndex((t, k) => t === "field" && !base.map.rivers?.[k]?.length && g.neighbors(k).some(({ j }) => j !== undefined && T[j] === "field"));
  const a = g.neighbors(d).find(({ j }) => j !== undefined && T[j] === "field").j;
  const world = { ...base, rulesVersion: 37, units: [{ ...rider, id: 1, ...g.coord(a), mp: 2 }, { id: 2, owner: 1, type: "warrior", hp: 10, ...g.coord(d) }], cities: [], relations: { "0-1": "war" } };
  const p = predictAttack(world, world.units[0], g.coord(d).q, g.coord(d).r);
  if (!p?.attacker?.bonuses?.some(b => b.name === "Till häst på öppen mark")) { bad++; console.log("anfallsrutan saknar raden", p?.attacker?.bonuses); }
}
