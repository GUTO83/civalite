// Omröstning om att kicka en spelare, och snittid per drag i spelet (Gustafs önskemål 2026-12-18)
import assert from "node:assert/strict";
import { createGame, foundCity, voteKick, settleKicks, resign, playerView, activeSeats, replayFor } from "../src/shared/game.js";
import { shortTurnTime, gameTurnTime } from "../src/shared/players.js";

const game = players => {
  let st = createGame({ settings: { shape: "pangea", size: players > 4 ? "large" : "medium", players, tempo: "alert" }, seed: 9100 + players });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  return st;
};
const vote = (st, seat, target, yes) => settleKicks(voteKick(st, seat, target, yes).state);
const kick = (st, seat) => playerView(st, seat).kick;

assert.equal(game(3).settings.tempo, "alert");   // tempot följer med när spelet startar

// tre spelare, plats 0 har turen: båda de andra måste rösta ja
{
  const st = game(3);
  const a = vote(st, 1, 0, true);
  assert.deepEqual(a.kicked, []);
  assert.deepEqual(kick(a.state, 1).votes, [{ seat: 0, by: 1, voted: 1, voters: 2, mine: true }]);
  assert.equal(kick(a.state, 2).votes[0].mine, null);
  assert.deepEqual(kick(a.state, 0).votes, []);   // den det gäller ser inget
  assert.throws(() => voteKick(a.state, 1, 0, true), /redan röstat/);
  const b = vote(a.state, 2, 0, true), gaveUp = resign(st, 0);
  assert.deepEqual(b.kicked, [0]);
  // samma effekt som att ge upp: ute, ruiner, inga enheter, turen vidare
  const { kickVotes, kickKept, ...rest } = b.state;
  assert.deepEqual(rest, gaveUp.state);
  assert.deepEqual(kickVotes, {});
  assert.equal(b.state.currentSeat, 1);
  assert.equal(b.events[0].payload.kicked, true);
  assert.equal(replayFor(b.events.map((e, id) => ({ ...e, id })), 1)[0].kicked, true);
  // ett nej av två: ingen majoritet, spelaren är kvar, och en ny omröstning går att starta
  const c = vote(a.state, 2, 0, false);
  assert.deepEqual(c.kicked, []);
  assert.deepEqual(activeSeats(c.state), [0, 1, 2]);
  assert.deepEqual(kick(c.state, 1), { votes: [], kept: [{ seat: 0, yes: 1, no: 1 }] });
  assert.deepEqual(kick(vote(c.state, 2, 0, true).state, 2).kept, []);
  assert.throws(() => voteKick(st, 1, 1, true), /dig själv/);
  assert.throws(() => voteKick(st, 1, 0, false), /ingen sådan/);
  assert.throws(() => voteKick(st, 1, 7, true), /inte kvar/);
  // två kvar efter kicken: ingen mer omröstning, och den som är ute röstar inte
  assert.throws(() => voteKick(b.state, 1, 2, true), /mer än två/);
  assert.throws(() => voteKick(b.state, 0, 2, true), /ute/);
}
assert.throws(() => voteKick(game(2), 1, 0, true), /mer än två/);
// fyra spelare: alla tre måste rösta innan det avgörs, sedan räcker två ja
{
  let r = vote(game(4), 1, 3, true);
  r = vote(r.state, 2, 3, true);
  assert.deepEqual(r.kicked, []);
  r = vote(r.state, 0, 3, false);
  assert.deepEqual(r.kicked, [3]);
  assert.equal(r.state.currentSeat, 0);   // den kickade hade inte turen
  // den som inte röstat ger upp: de övrigas röster avgör
  let s = vote(vote(game(4), 1, 3, true).state, 2, 3, true);
  s = settleKicks(resign(s.state, 0).state);
  assert.deepEqual(s.kicked, [3]);
  // den det gäller ger upp själv: omröstningen försvinner
  const t = settleKicks(resign(vote(game(4), 1, 3, true).state, 3).state);
  assert.deepEqual([t.kicked, t.state.kickVotes], [[], {}]);
}
// fem spelare: två ja av fyra räcker inte
{
  let r = vote(game(5), 0, 4, true);
  for (const [s, y] of [[1, true], [2, false], [3, false]]) r = vote(r.state, s, 4, y);
  assert.deepEqual([r.kicked, r.state.kickKept], [[], { 4: { yes: 2, no: 2 } }]);
}
// tiderna på knappen: minuter, timmar, dagar
assert.deepEqual([0, 40, 720, 3569, 3590, 3600, 11520, 43200, 86399, 86400, 130000, 1e6].map(shortTurnTime),
  ["1m", "1m", "12m", "59m", "1h", "1h", "3,2h", "12h", "1d", "1d", "1,5d", "12d"]);
// den pågående turen räknas bara när den höjer snittet
assert.equal(gameTurnTime(0, 0), null);
assert.deepEqual(gameTurnTime(600, 2), { seconds: 300, count: 2 });
assert.deepEqual(gameTurnTime(600, 2, 60), { seconds: 300, count: 2 });
assert.deepEqual(gameTurnTime(600, 2, 3000), { seconds: 1200, count: 2 });
console.log("kicka: ok");

// Vad spelaren fått visat, delat mellan enheterna (Gustafs önskemål 2026-12-19)
import { mergeSeen } from "../src/shared/players.js";
assert.deepEqual(mergeSeen(null, null), {});
assert.deepEqual(mergeSeen({ techs: ["fire"], diplomacy: 9 }, { techs: ["fire", "archery"], diplomacy: 4, replay: 12 }), { techs: ["fire", "archery"], diplomacy: 9, replay: 12 });
assert.deepEqual(mergeSeen({ techs: ["fire"] }, { techs: [1, null, "x".repeat(99)], replay: "nej", annat: 1 }), { techs: ["fire"] });
console.log("sett: ok");
