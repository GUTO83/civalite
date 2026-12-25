// Datorspelaren (Gustafs beslut 2026-12-25), steg 1: den spelar vidare av sig själv, växer, börjar inga krig och får aldrig spelet att stanna
import assert from "node:assert/strict";
import { createGame, foundCity, endTurn, voteKick, settleKicks, resign, playerView, isBot, citySize, looseCities, replayFor, relationBetween } from "../src/shared/game.js";
import { botTurn, playBots, humansLeft, gameEnded } from "../src/shared/bot.js";

const game = (players, bots, seed, size = "medium") => createGame({ settings: { shape: "pangea", size, players, tempo: "alert" }, seed, bots });
const found = (st, seat) => foundCity(st, seat, st.units.find(u => u.owner === seat && u.type === "settler").id).state;

// utan datorspelare är tillståndet som förut, och inget händer
{
  const st = game(2, [], 31);
  assert.equal("bots" in st, false);
  assert.equal("bots" in playerView(st, 0), false);
  assert.deepEqual(playBots(st), { state: st, events: [] });
}
// en människa som bara avslutar sin tur, mot två datorer: turen kommer alltid tillbaka, en runda senare
for (const seed of [977, 1954]) {
  let st = found(game(3, [1, 2], seed), 0);
  assert.deepEqual(playerView(st, 0).bots, [1, 2]);
  let slowest = 0, seen = 0;
  for (let round = 1; round <= 80; round++) {
    const mine = endTurn(st, 0), t = performance.now(), out = playBots(mine.state);
    slowest = Math.max(slowest, performance.now() - t);
    assert.equal(out.state.currentSeat, 0);
    assert.equal(out.state.turn, round + 1);
    assert.deepEqual(out.events.filter(e => e.type === "end_turn").map(e => [e.seat, e.turn]), [[1, round], [2, round]]);
    assert.equal(out.events.some(e => e.type === "attack" || e.type === "capture" || e.payload?.intruded), false);
    seen += replayFor(out.events.map((e, id) => ({ ...e, id })), 0).length;
    st = out.state;
  }
  for (const s of [1, 2]) {
    const cities = st.cities.filter(c => c.owner === s);
    assert.ok(cities.length >= 3, `plats ${s}: ${cities.length} boningar`);
    assert.ok(cities.reduce((n, c) => n + citySize(c), 0) >= 10);
    assert.ok(looseCities(st, s).length <= 1);
    assert.ok(st.techs[s].length >= 10);
    assert.ok(Object.keys(st.improvements).some(i => cities.some(c => c.id === st.improvedFor[i] || c.territory.includes(Number(i)))));
    for (const o of [0, 1, 2]) if (o !== s) assert.notEqual(relationBetween(st, s, o), "war");
  }
  assert.ok(slowest < 1500, `långsam: ${slowest} ms`);
}
// samma läge ger samma drag, och utgångsläget ändras inte
{
  const st = endTurn(found(game(2, [1], 55), 0), 0).state, copy = structuredClone(st);
  assert.deepEqual(botTurn(st, 1), botTurn(copy, 1));
  assert.deepEqual(st, copy);
}
// den vet bara det den har upptäckt: ändras det den inte ser gör den samma drag
{
  const st = endTurn(found(game(2, [1], 77), 0), 0).state, known = new Set(st.explored[1]);
  const other = { ...st, units: st.units.filter(u => u.owner !== 0 || u.type !== "warrior"),
    map: { ...st.map, resources: Object.fromEntries(Object.entries(st.map.resources).filter(([i]) => known.has(Number(i)))) } };
  assert.deepEqual(botTurn(other, 1).events.filter(e => e.type !== "end_turn").map(e => e.type), botTurn(st, 1).events.filter(e => e.type !== "end_turn").map(e => e.type));
}
// frågor från andra besvaras: fred ja, annat nej, allianskallelser nej
{
  const base = { ...endTurn(found(game(3, [1], 91), 0), 0).state, met: [[1, 2], [0, 2], [0, 1]] };
  const peace = botTurn({ ...base, relations: { "0-1": "war" }, proposals: [{ id: 1, from: 0, to: 1, choice: "makePeace", at: "war" }] }, 1);
  assert.equal(relationBetween(peace.state, 0, 1), "neutral");
  const pass = botTurn({ ...base, proposals: [{ id: 1, from: 0, to: 1, choice: "requestPassage", at: "neutral" }] }, 1);
  assert.equal(pass.events[0].payload.answer, "declined");
  const call = botTurn({ ...base, relations: { "0-1": "allied", "0-2": "war" }, calls: [{ id: 1, to: 1, ally: 0, enemy: 2 }] }, 1);
  assert.equal(relationBetween(call.state, 0, 1), "friendly");
  assert.equal(call.state.currentSeat, 2);
}
// ett fel i datorns tur ger en tom tur, inte ett spel som stannar
{
  const st = endTurn(found(game(2, [1], 55), 0), 0).state, log = console.error;
  console.error = () => {};
  const out = playBots(st, () => { throw new Error("prov"); });
  console.error = log;
  assert.equal(out.state.currentSeat, 0);
  assert.deepEqual(out.events.map(e => e.type), ["end_turn"]);
}
// omröstningar: datorn röstar inte, kan inte kickas och räknas inte som spelare
{
  const st = found(game(4, [3], 12), 0);
  assert.throws(() => voteKick(st, 0, 3, true), /datorspelare/);
  const one = settleKicks(voteKick(st, 0, 1, true).state);
  assert.deepEqual(one.kicked, []);
  assert.equal(playerView(one.state, 0).kick.votes[0].voters, 2);
  assert.deepEqual(settleKicks(voteKick(one.state, 2, 1, true).state).kicked, [1]);
  assert.throws(() => voteKick(found(game(3, [2], 12), 0), 0, 1, true), /mer än två/);
}
// ger den sista människan upp är spelet slut, och datorerna spelar inte vidare
{
  const st = found(game(3, [1, 2], 12), 0), out = resign(st, 0).state;
  assert.ok(isBot(out, out.currentSeat));
  assert.deepEqual(humansLeft(out), []);
  assert.equal(gameEnded(out), true);
  assert.deepEqual(playBots(out).events, []);
  assert.equal(gameEnded(st), false);
}
console.log("bad: 0");
