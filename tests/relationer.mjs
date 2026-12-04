// Relationer (Gustafs beslut 2026-12-04): fem stadier, alla börjar neutrala; spelare upptäcker varandra
// ömsesidigt när någon av dem ser den andras enhet eller boning; vyn visar bara upptäckta civilisationer.
import { createGame, updateContacts, relationBetween, hasMet, playerView, RELATIONS, START_RELATION } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
ok(RELATIONS.join() === "war,hostile,neutral,friendly,allied" && START_RELATION === "neutral", "fem stadier, neutral först");
for (let g = 0; g < 20; g++) {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 3 }, seed: 3300 + g });
  const grid = gridOf(st.map);
  st = updateContacts(st);
  ok(!hasMet(st, 0, 1) && (playerView(st, 0).contacts ?? []).length === 0, "ingen kontakt från början");
  ok(relationBetween(st, 0, 1) === "neutral" && relationBetween(st, 2, 0) === "neutral", "neutral från början");
  // flytta en av spelare 1:s enheter bredvid spelare 0:s
  const mine = st.units.find(u => u.owner === 0);
  const near = grid.neighbors(grid.index(mine.q, mine.r)).find(({ j }) => j !== undefined)?.j;
  const theirs = st.units.find(u => u.owner === 1);
  st = { ...st, units: st.units.map(u => (u.id === theirs.id ? { ...u, ...grid.coord(near) } : u)) };
  st = updateContacts(st);
  ok(hasMet(st, 0, 1) && hasMet(st, 1, 0), "upptäckt åt båda hållen");
  ok(!hasMet(st, 0, 2) && !hasMet(st, 2, 0), "inte den tredje");
  const v = playerView(st, 0).contacts;
  ok(v.length === 1 && v[0].seat === 1 && v[0].relation === "neutral", "vyn visar den upptäckta");
  ok(playerView(st, 2).contacts.length === 0, "den tredje ser ingen");
  // kontakten finns kvar när de inte längre ser varandra
  st = { ...st, units: st.units.map(u => (u.id === theirs.id ? theirs : u)) };
  ok(hasMet(updateContacts(st), 0, 1), "kontakten finns kvar");
}
console.log(`relationer: ${checks} kontroller, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
