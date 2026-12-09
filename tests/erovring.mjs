// Ta över eller rasera en annan spelares boning (Gustafs beslut 2026-12-04): en stridande figur kan gå in
// på en boning där ingen av ägarens enheter står (som sista steg) och väljer då att ta över eller rasera.
import { createGame, reachableTiles, applyMove, playerView, replayFor, relationBetween, endTurn, chooseCapture, resign } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
import { applyAttack, attackProblem, combatStrength } from "../src/shared/combat.js";
let checks = 0, bad = 0, cases = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
for (let g = 0; g < 30 && cases < 10; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 6100 + g });
  const grid = gridOf(base.map);
  const field = i => base.map.terrain[i] === "field" && !base.map.rivers?.[i]?.length;
  const c = [...Array(grid.count).keys()].find(i => field(i) && grid.neighbors(i).filter(({ j }) => j !== undefined && field(j)).length >= 2);
  if (c === undefined) continue;
  const [n1, n2] = grid.neighbors(c).filter(({ j }) => j !== undefined && field(j)).map(({ j }) => j);
  cases++;
  const city = { id: 7, owner: 1, name: "Rom", ...grid.coord(c), size: 1, food: 3, production: 5, build: "warrior" };
  const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(n1), mp: 2, hp: 10 };
  const far = [...Array(grid.count).keys()].find(i => field(i) && grid.dist(grid.coord(i), grid.coord(c)) >= 6);
  if (far === undefined) { cases--; continue; }
  const other = { id: 6, owner: 1, name: "Ostia", ...grid.coord(far), size: 1 };   // en boning till, så att hen inte blir ute
  const st = { ...base, currentSeat: 0, roads: {}, cities: [city, other], units: [me, { id: 9, owner: 1, type: "worker", ...grid.coord(n2), home: 7 }] };
  const reach = reachableTiles(st, me);
  ok(reach.get(c)?.capture === true, "stridande figur når boningen");
  ok([...reach.values()].every(t => t.i === c || !t.path.slice(1, -1).some(([q, r]) => grid.index(q, r) === c)), "inte igenom boningen");
  const worker = { id: 2, owner: 0, type: "worker", ...grid.coord(n1), mp: 2 };
  ok(!reachableTiles({ ...st, units: [worker] }, worker).has(c), "civila går inte in");
  const guarded = { ...st, units: [...st.units, { id: 8, owner: 1, type: "warrior", ...grid.coord(c), hp: 10 }] };
  ok(!reachableTiles(guarded, me).has(c), "inte in när ägaren har en enhet där");
  const { q, r } = grid.coord(c);
  expectError(() => applyMove(st, 0, 1, q, r), "utan val");
  const take = applyMove(st, 0, 1, q, r, "take");
  const tc = take.state.cities.find(x => x.id === 7);
  ok(tc.owner === 0 && tc.name === "Rom" && tc.build == null, "tagen: blir ens egen");
  ok(take.state.units.find(u => u.id === 9).home == null, "förra ägarens enhet förlorar hemboningen");
  ok(relationBetween(take.state, 0, 1) === "war", "intåg ger krig");
  ok(replayFor([{ id: 3, ...take.event }], 1).some(e => e.type === "captured" && e.choice === "take" && e.name === "Rom"), "förra ägaren får veta");
  const raze = applyMove(st, 0, 1, q, r, "raze").state;
  ok(!raze.cities.some(x => x.id === 7) && raze.ruins?.[c]?.name === "Rom", "raserad: ruiner");
  ok(playerView(raze, 0).ruins?.[c] && playerView(raze, 1).ruins?.[c], "båda ser ruinerna");
  // anfall mot en försvarare i boningen (Gustafs beslut 2026-12-04): går, utan terräng- och flodbonus
  const def = { id: 8, owner: 1, type: "warrior", ...grid.coord(c), hp: 10 };
  const ws = { ...st, units: [me, def] };
  ok(attackProblem(ws, me, q, r) == null, "försvarare i boningen kan anfallas");
  const hillMap = { ...st.map, terrain: st.map.terrain.map((t, k) => (k === c ? "hill" : t)), rivers: { ...(st.map.rivers ?? {}), [c]: [0] } };
  ok(combatStrength(def, hillMap, true, [city]) === combatStrength(def, st.map, true, []), "boning på kulle med flod: som fält");
  ok(combatStrength(def, hillMap, true, []) > combatStrength(def, hillMap, true, [city]), "utan boning ger kullen försvar");
  const strong = { ...me, gear: { flintaxe: { city: 0, ready: true } } };
  const fs = { ...ws, units: [strong, { ...def, hp: 1 }] };
  // vunnen närstrid: in i boningen, och först sedan väljer spelaren ta över / rasera (Gustafs beslut 2026-12-04)
  const won = applyAttack(fs, 0, 1, q, r);
  const at = won.state.units.find(u => u.id === 1);
  ok(!won.state.units.some(u => u.id === 8) && at && grid.index(at.q, at.r) === c, "försvararen faller, segraren går in");
  ok(won.state.cities.find(x => x.id === 7)?.owner === 1 && won.state.pendingCapture?.tile === c, "boningen väntar på valet");
  ok(playerView(won.state, 0).pendingCapture?.q === grid.coord(c).q && !playerView(won.state, 1).pendingCapture, "bara anfallaren ser valet");
  expectError(() => endTurn(won.state, 0), "turen kan inte avslutas före valet");
  expectError(() => chooseCapture(won.state, 1, "take"), "bara den som intog väljer");
  expectError(() => chooseCapture(won.state, 0, "keep"), "okänt val");
  const took = chooseCapture(won.state, 0, "take");
  ok(took.state.cities.find(x => x.id === 7)?.owner === 0 && !took.state.pendingCapture, "ta över efter intagandet");
  ok(replayFor([{ id: 4, ...took.event }], 1).some(e => e.type === "captured" && e.choice === "take"), "förra ägaren får veta");
  ok(!!endTurn(took.state, 0).state, "turen kan avslutas efter valet");
  const razed = chooseCapture(won.state, 0, "raze").state;
  ok(!razed.cities.some(x => x.id === 7) && razed.ruins?.[c] && !razed.pendingCapture, "rasera efter intagandet");
  const lostFight = applyAttack({ ...ws, units: [{ ...me, hp: 1 }, def] }, 0, 1, q, r).state;
  ok(lostFight.cities.find(x => x.id === 7)?.owner === 1 && !lostFight.pendingCapture, "faller inte försvararen: boningen kvar");
  // sista boningen förlorad: ute (Gustafs beslut 2026-12-04)
  const lost = applyMove({ ...st, cities: [city], met: [[1], [0]] }, 0, 1, q, r, "raze").state;
  ok(lost.eliminated?.includes(1) && !lost.units.some(u => u.owner === 1), "ute: enheterna försvinner");
  ok(playerView(lost, 1).eliminated.includes(1) && playerView(lost, 0).contacts.find(x => x.seat === 1)?.out === true, "vyn visar att hen är ute");
  const t = endTurn(lost, 0).state;
  ok(t.currentSeat === 0 && t.turn === lost.turn + 1, "turen hoppar över den som är ute");
  ok(!raze.eliminated?.length, "med en boning kvar: inte ute");
  // bara en spelare kvar: hen har vunnit (Gustafs beslut 2026-12-05)
  ok(lost.winner === 0 && playerView(lost, 0).winner === 0 && playerView(lost, 1).winner === 0, "den sista kvar har vunnit");
  ok(raze.winner == null, "ingen vinnare så länge fler är kvar");
  const three = applyMove({ ...st, settings: { ...st.settings, players: 3 }, cities: [city], met: [[1], [0], []], explored: [...st.explored, []], techs: [...st.techs, []] }, 0, 1, q, r, "raze").state;
  ok(three.eliminated?.includes(1) && three.winner == null, "tre spelare: en ute, ingen vinnare än");
  // ge upp (Gustafs beslut 2026-12-05): som att förlora sista boningen; boningarna blir ruiner
  const gaveUp = resign({ ...st, cities: [city] }, 1);
  ok(gaveUp.state.eliminated?.includes(1) && !gaveUp.state.cities.some(x => x.owner === 1) && gaveUp.state.ruins?.[c], "ge upp: ute, ruiner");
  ok(!gaveUp.state.units.some(u => u.owner === 1) && gaveUp.state.winner === 0, "ge upp: enheterna borta, den andra vinner");
  ok(replayFor([{ id: 7, ...gaveUp.event }], 0).some(e => e.type === "resigned"), "de andra får veta");
  expectError(() => resign(gaveUp.state, 1), "redan ute");
  ok(JSON.stringify(gaveUp.state.resigned) === "[1]" && playerView(gaveUp.state, 0).resigned?.includes(1), "ge upp: noteras och syns i vyn");
  const three2 = { ...st, settings: { ...st.settings, players: 3 }, cities: [city], currentSeat: 1, met: [[1], [0], []], explored: [...st.explored, []], techs: [...st.techs, []] };
  const r3 = resign(three2, 1).state;
  ok(r3.winner == null && r3.currentSeat === 2, "tre spelare: turen går vidare till nästa som är kvar");
}
console.log(`erövring: ${cases} fall, ${checks} kontroller, bad ${bad}`);
if (cases < 5) { bad++; console.log("för få fall"); }
process.exitCode = bad ? 1 : 0;
