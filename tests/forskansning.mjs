// Förskansning: bara figurer som kan strida, tar turen, blir klar vid turslut, +25 % i försvar,
// syns för andra först när den är klar, bryts när figuren går eller anfaller.
import { createGame, endTurn, playerView, applyMove, startFortify, fortifyProblem, canAct, moveStatus, maxMoves, foundCityProblem, isFortified, FORTIFY_BONUS, reachableTiles, isResting, unitBusy } from "../src/shared/game.js";
import { applyAttack, combatStrength, tileDefense } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";

let checks = 0, bad = 0, leaks = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };

// två grannrutor på slät mark: spelare 1 (plats 0) och 2 (plats 1) har var sin krigare, plus en arbetare
function setup(seed) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
  const grid = gridOf(state.map);
  const land = i => state.map.terrain[i] === "field" && !state.map.rivers?.[i]?.length;
  for (let i = 0; i < grid.count; i++) {
    if (!land(i)) continue;
    const n = grid.neighbors(i).find(({ j }) => j !== undefined && land(j));
    if (!n) continue;
    const a = grid.coord(n.j), d = grid.coord(i);
    state = { ...state, cities: [], currentSeat: 0, units: [
      { id: 1, owner: 0, type: "warrior", q: a.q, r: a.r, mp: 2, hp: 10 },
      { id: 2, owner: 1, type: "warrior", q: d.q, r: d.r, mp: 2, hp: 10 },
      { id: 3, owner: 0, type: "worker", q: a.q, r: a.r, mp: 2 },
    ], nextId: 4 };
    return { state, grid, a, d };
  }
  return null;
}
const unit = (s, id) => s.units.find(u => u.id === id);

let games = 0;
for (let g = 0; g < 20; g++) {
  const s = setup(300 + g);
  if (!s) continue;
  games++;
  let { state } = s;
  // vem som kan förskansa sig
  // arbetare vilar: samma sak utan försvarsbonus (Gustafs önskemål 2026-12-23)
  ok(fortifyProblem(unit(state, 3)) === null, "en arbetare kan vila");
  const rested = unit(startFortify(state, 0, 3).state, 3);
  ok(rested.fortify && rested.mp === 0 && unitBusy(rested), "vilan tar turen");
  for (const type of ["worker", "settler", "galley"]) for (const f of [{ fortify: "done" }, { fortified: true }])
    ok(isResting({ type, ...f }) && !isFortified({ type, ...f }), `${type} vilar utan bonus`);
  ok(fortifyProblem({ ...unit(state, 3), work: { left: 1 } }, state) !== null, "en arbetare som arbetar kan inte vila");
  expectError(() => startFortify(state, 0, 2), "någon annans figur");
  expectError(() => startFortify(state, 1, 2), "inte ens tur");
  expectError(() => startFortify({ ...state, units: state.units.map(u => (u.id === 1 ? { ...u, mp: 0 } : u)) }, 0, 1), "utan förflyttning");

  // spelare 2:s krigare förskansar sig på sin tur
  state = endTurn(state, 0).state;
  state = startFortify(state, 1, 2).state;
  ok(unit(state, 2).fortify === "pending" && unit(state, 2).mp === 0, "förskansningen tar turen");
  ok(!isFortified(unit(state, 2)), "inte klar direkt");
  expectError(() => startFortify(state, 1, 2), "förskansar sig redan");
  ok(!playerView(state, 0).units.find(u => u.id === 2).fortified, "andra ser inte en förskansning som just börjat");
  const pv0 = playerView(state, 0).units.find(u => u.id === 2);
  if ("fortify" in pv0) leaks++;

  state = endTurn(state, 1).state;
  // klar först när ägarens nästa tur börjar (Gustafs beslut 2026-12-04)
  ok(unit(state, 2).fortify === "pending" && !isFortified(unit(state, 2)), "inte klar när ägaren avslutat turen");
  ok(!playerView(state, 0).units.find(u => u.id === 2).fortified, "ingen sköld förrän ägarens tur börjar");
  state = endTurn(state, 0).state;
  ok(unit(state, 2).fortify === "done" && isFortified(unit(state, 2)), "klar när ägarens nästa tur börjar");
  state = endTurn(state, 1).state;   // spelare 1:s tur igen
  const seen = playerView(state, 0).units.find(u => u.id === 2);
  ok(seen.fortified === true && isFortified(seen), "andra ser skölden");
  if ("fortify" in seen) leaks++;   // hälsan syns (Gustafs beslut 2026-12-03)

  // +25 % i försvar, utöver terrängens
  const def = unit(state, 2), plain = { ...def, fortify: undefined };
  const ratio = combatStrength(def, state.map, true) / combatStrength(plain, state.map, true);
  const tile = tileDefense(state.map, s.grid.index(def.q, def.r));
  ok(Math.abs(ratio - (1 + tile + FORTIFY_BONUS) / (1 + tile)) < 1e-9, "förskansad försvarar sig med +25 %");
  ok(combatStrength(def, state.map, false) === combatStrength(plain, state.map, false), "ingen bonus när den själv anfaller");
  // samma anfall gör mindre skada på en förskansad figur (räknat på väntad skada över många slumptal)
  let lessOrEqual = 0, tries = 0;
  for (let c = 0; c < 12; c++) {
    const st = { ...state, combats: c };
    const fortHit = 10 - (unit(applyAttack(st, 0, 1, s.d.q, s.d.r).state, 2)?.hp ?? 0);
    const plainHit = 10 - (unit(applyAttack({ ...st, units: st.units.map(u => (u.id === 2 ? plain : u)) }, 0, 1, s.d.q, s.d.r).state, 2)?.hp ?? 0);
    tries++; if (fortHit <= plainHit) lessOrEqual++;
  }
  ok(lessOrEqual === tries, "förskansad tar aldrig mer skada");
  // försvararen är fortfarande förskansad efter anfallet; anfallaren (om den varit förskansad) är det inte
  const attacked = applyAttack({ ...state, units: state.units.map(u => (u.id === 1 ? { ...u, fortify: "done" } : u)) }, 0, 1, s.d.q, s.d.r).state;
  if (unit(attacked, 2)) ok(unit(attacked, 2).fortify === "done", "försvararen förblir förskansad");
  ok(!unit(attacked, 1) || !("fortify" in unit(attacked, 1)), "anfall bryter förskansningen");
  // en påbörjad förskansning avbryts om figuren anfalls innan den är klar (Gustafs önskemål 2026-12-07)
  const pend = applyAttack({ ...state, units: state.units.map(u => (u.id === 2 ? { ...u, fortify: "pending" } : u)) }, 0, 1, s.d.q, s.d.r);
  if (unit(pend.state, 2)) {
    ok(!("fortify" in unit(pend.state, 2)), "påbörjad förskansning avbryts vid anfall");
    ok(pend.event.payload.fortifyStopped === true, "anfallet säger att förskansningen avbröts");
  }


  // går den förskansade figuren bryts förskansningen
  state = endTurn(state, 0).state;   // spelare 2:s tur igen
  const reach = reachableTiles(state, unit(state, 2));
  const to = [...reach.values()][0];
  if (to) {
    const moved = applyMove(state, 1, 2, to.q, to.r).state;
    ok(!("fortify" in unit(moved, 2)) && !playerView(moved, 0).units.find(u => u.id === 2)?.fortified, "att gå bryter förskansningen");
  }
  // står den kvar förblir den förskansad, och läker (den har inte rört sig)
  const hurt = { ...state, units: state.units.map(u => (u.id === 2 ? { ...u, hp: 6 } : u)) };
  const after = endTurn(hurt, 1).state;
  ok(unit(after, 2).fortify === "done" && unit(after, 2).hp > 6, "står den kvar är den förskansad och läker");
}
// Extrasteget kvar (Gustafs önskemål 2026-12-15): poängen slut men extrasteget längs floden oanvänt – förskansa går;
// med extrasteget använt går det inte
{
  let river = 0;
  for (let seed = 900; seed < 960 && river < 5; seed++) {
    const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
    const grid = gridOf(base.map);
    const i = [...Array(grid.count).keys()].find(k => base.map.rivers?.[k]?.length === 2 && base.map.terrain[k] === "field"
      && grid.neighbors(k).some(({ j, d }) => base.map.rivers[k].includes(d) && j !== undefined && base.map.terrain[j] === "field"));
    if (i === undefined) continue;
    const w = { id: 77, owner: 0, type: "warrior", ...grid.coord(i), mp: 0, hp: 10 };
    const st = { ...base, units: [w], cities: [], currentSeat: 0 };
    if (!reachableTiles(st, w).size) continue;
    river++;
    ok(canAct(st, w), "extrasteget kvar räknas inte");
    // rörelsepoängen i inforutan: extrasteget är en poäng till vid flod och väg
    const m = maxMoves(w), shows = (u, left, max) => { const s = moveStatus(st, u); return s.left === left && s.max === max; };
    ok(shows({ ...w, mp: m }, m + 1, m), "alla poäng kvar vid flod/väg");
    ok(shows({ ...w, mp: 0 }, 1, m), "bara extrasteget kvar");
    ok(shows({ ...w, mp: 0, riverStep: true }, 0, m) && shows({ ...w, mp: 0, viaRiver: false }, 0, m), "extrasteget använt eller spärrat");
    { const bare = { ...st, map: { ...st.map, rivers: {}, roads: {} }, roads: {}, cities: [] }, s = moveStatus(bare, { ...w, mp: 1 });
      ok(s.left === 1 && s.max === m, "utan flod och väg bara enhetens egna poäng"); }
    ok(!canAct(st, { ...w, riverStep: true }), "extrasteget använt räknas ändå");
    // bosättare och arbetare: samma sak (Gustafs önskemål 2026-12-15)
    const s = { ...w, id: 78, type: "settler" };
    ok(!/förflyttningspoäng/.test(foundCityProblem(st, s) ?? ""), `bosättaren: ${foundCityProblem(st, s)}`);
    ok(/förflyttningspoäng/.test(foundCityProblem(st, { ...s, riverStep: true }) ?? ""), "bosättaren utan extrasteg");
    ok(unitOf(startFortify(st, 0, 77).state).fortify === "pending", "förskansa med extrasteget kvar gick inte");
    expectError(() => startFortify({ ...st, units: [{ ...w, riverStep: true }] }, 0, 77), "förskansa utan poäng och utan extrasteg");
    expectError(() => startFortify({ ...st, units: [{ ...w, viaRiver: false }] }, 0, 77), "förskansa när extrasteget är spärrat");
  }
  ok(river >= 3, `för få flodfall (${river})`);
}
function unitOf(state) { return state.units.find(u => u.id === 77); }
// regelversion 39 (Gustafs beslut 2026-12-16): på en egen boning är förskansningen klar direkt; annars och i version 38 nästa tur
for (let seed = 40; seed < 50; seed++) {
  const s = setup(seed);
  if (!s) continue;
  const { a } = s;
  const city = { id: 1, owner: 0, name: "Test", q: a.q, r: a.r, size: 1, food: 0 };
  const own = { ...s.state, cities: [city] };
  const now = startFortify({ ...own, rulesVersion: 39 }, 0, 1).state;
  ok(unit(now, 1).fortify === "done" && isFortified(unit(now, 1)) && unit(now, 1).mp === 0, "v39: förskansad direkt på egen boning");
  ok(playerView(now, 1).units.find(u => u.id === 1)?.fortified === true || !playerView(now, 1).units.find(u => u.id === 1), "v39: andra ser skölden direkt");
  ok(unit(startFortify({ ...own, rulesVersion: 38 }, 0, 1).state, 1).fortify === "pending", "v38: nästa tur även på boningen");
  ok(unit(startFortify({ ...s.state, rulesVersion: 39 }, 0, 1).state, 1).fortify === "pending", "v39: utanför boningen nästa tur");
  const theirs = { ...s.state, rulesVersion: 39, cities: [{ ...city, owner: 1 }] };
  ok(unit(startFortify(theirs, 0, 1).state, 1).fortify === "pending", "v39: inte på någon annans boning");
}
console.log(`förskansning: ${games} spel, ${checks} kontroller, bad ${bad}, leaks ${leaks}`);
if (games < 5) { console.log("för få spel"); bad++; }
process.exitCode = bad || leaks ? 1 : 0;
