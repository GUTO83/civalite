// Relationer (Gustafs beslut 2026-12-04): fem stadier, alla börjar neutrala; spelare upptäcker varandra
// ömsesidigt när någon av dem ser den andras enhet eller boning; vyn visar bara upptäckta civilisationer.
import { createGame, jointTargets, captureCity, updateContacts, relationBetween, hasMet, playerView, RELATIONS, START_RELATION, applyMove, cityTerritory, reachableTiles, applyDiplomacy, diplomacyChoices, replayFor, respondProposal, moveRelationRisks, attackRelationRisks , allianceBlock, hasPassage, worsenRelation, openCalls, answerCall, endTurn, cityResourceBalance } from "../src/shared/game.js";
import { START_TECHS } from "../src/shared/techs.js";
import { applyAttack } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
ok(RELATIONS.join() === "war,hostile,neutral,friendly,allied" && START_RELATION === "neutral", "fem stadier, neutral först");
for (let g = 0; g < 20; g++) {
  let st = createGame({ settings: { shape: "pangea", size: "medium", players: 3 }, seed: 3300 + g });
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
// anfall och intrång (Gustafs beslut 2026-12-04)
let fights = 0;
for (let g = 0; g < 40 && fights < 10; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3500 + g });
  const grid = gridOf(base.map);
  const land = [...Array(grid.count).keys()].filter(i => base.map.terrain[i] === "field" && !base.map.rivers?.[i]?.length);
  const c = land[0];
  const city = { id: 1, owner: 1, name: "B", ...grid.coord(c), size: 1 };
  const terr = new Set(cityTerritory(base.map, city));
  // en ruta precis utanför gränsen med en granne längre ut (fältrutor)
  const out1 = land.find(i => !terr.has(i) && grid.neighbors(i).some(({ j }) => terr.has(j)));
  if (out1 === undefined) continue;
  const out2 = grid.neighbors(out1).map(({ j }) => j).find(j => j !== undefined && land.includes(j) && !terr.has(j) && !grid.neighbors(j).some(({ j: k }) => terr.has(k)));
  const in1 = grid.neighbors(out1).map(({ j }) => j).find(j => j !== undefined && terr.has(j) && land.includes(j) && j !== c);
  if (out2 === undefined || in1 === undefined) continue;
  fights++;
  const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(out2), mp: 2, hp: 10 };
  const foe = { id: 2, owner: 1, type: "warrior", ...grid.coord(out1), hp: 10 };
  const st = { ...base, cities: [city], roads: {}, units: [me, foe], currentSeat: 0, relations: {}, met: [[], []] };
  const r1 = applyAttack(st, 0, 1, foe.q, foe.r), a1 = r1.state;
  ok(relationBetween(a1, 0, 1) === "hostile" && hasMet(a1, 0, 1), "anfall utanför gränsen: fientlig");
  // notis till den anfallna (Gustafs önskemål 2026-12-12)
  const ev = { id: 1, seat: 0, type: r1.event.type, payload: r1.event.payload };
  ok(replayFor([ev], 1).some(e => e.type === "attacked") && !replayFor([ev], 0).some(e => e.type === "attacked"), "notis om anfall utanför gränsen");
  const again = applyAttack({ ...st, relations: { "0-1": "hostile" } }, 0, 1, foe.q, foe.r).event.payload;
  ok(!replayFor([{ id: 9, seat: 0, type: "attack", payload: again }], 1).some(e => e.type === "attacked"), "ingen ny notis när relationen redan var fientlig");
  // rykte (Gustafs önskemål 2026-12-25): Förrädare bara efter anfall mot en allierads enhet, en gång, synligt för den som har mött anfallaren
  const fame = (s, seat = 1) => playerView(s, seat).contacts.find(c => c.seat === 0)?.reputation;
  ok(!fame(a1), "inget rykte efter anfall mot en neutral");
  ok(!fame(applyAttack({ ...st, relations: { "0-1": "friendly" } }, 0, 1, foe.q, foe.r).state), "inget rykte efter anfall mot en vänlig");
  for (const rulesVersion of [54, st.rulesVersion]) {
    const t = applyAttack({ ...st, rulesVersion, relations: { "0-1": "allied" } }, 0, 1, foe.q, foe.r).state;
    ok(fame(t)?.join() === "traitor" && !t.reputation[1], `förrädare efter anfall mot en allierad (regelversion ${rulesVersion})`);
    ok(playerView(t, 0).reputation?.join() === "traitor" && !playerView(t, 1).reputation, "det egna ryktet i den egna vyn");
    const t2 = applyAttack({ ...st, rulesVersion, relations: { "0-1": "allied" }, reputation: t.reputation }, 0, 1, foe.q, foe.r).state;
    ok(fame(t2)?.join() === "traitor", "titeln bara en gång");
  }
  // anfall inom gränsen: krig
  const me2 = { ...me, ...grid.coord(out1) }, foe2 = { ...foe, ...grid.coord(in1) };
  const r2 = applyAttack({ ...st, units: [me2, foe2] }, 0, 1, foe2.q, foe2.r), a2 = r2.state;
  ok(replayFor([{ id: 2, seat: 0, type: "attack", payload: r2.event.payload }], 1).some(e => e.type === "attacked" && e.war), "notis om anfall inom gränsen: krig");
  ok(!replayFor([{ id: 2, seat: 0, type: "attack", payload: applyAttack({ ...st, units: [me2, foe2], relations: { "0-1": "war" } }, 0, 1, foe2.q, foe2.r).event.payload }], 1)
    .some(e => e.type === "attacked"), "ingen notis när det redan är krig");
  ok(relationBetween(a2, 0, 1) === "war", "anfall inom gränsen: krig");
  // gå in på området: krig; går man bara utanför: oförändrat
  const walker = { id: 3, owner: 0, type: "worker", ...grid.coord(out1), mp: 2 };
  const st2 = { ...st, units: [walker] };
  const mv = applyMove(st2, 0, 3, grid.coord(in1).q, grid.coord(in1).r), m1 = mv.state;
  ok(replayFor([{ id: 3, seat: 0, type: "move", payload: mv.event.payload }], 1).some(e => e.type === "intruded"), "notis om intrång");
  ok(!replayFor([{ id: 3, seat: 0, type: "move", payload: applyMove({ ...st2, relations: { "0-1": "war" } }, 0, 3, grid.coord(in1).q, grid.coord(in1).r).event.payload }], 1)
    .some(e => e.type === "intruded"), "ingen intrångsnotis vid krig");
  ok(relationBetween(m1, 0, 1) === "war", "in på annans område: krig");
  const m2 = applyMove(st2, 0, 3, grid.coord(out2).q, grid.coord(out2).r).state;
  // varningen före draget (Gustafs beslut 2026-12-05): bara när relationen blir sämre än den är
  const rel = r => () => r;
  const at = i => [grid.coord(i).q, grid.coord(i).r];
  const risk = (list, to) => list.length === 1 && list[0].other === 1 && list[0].to === to;
  ok(risk(attackRelationRisks(st, 0, foe.q, foe.r, rel("neutral")), "hostile"), "varning: anfall utanför gränsen ger fientlighet");
  ok(attackRelationRisks(st, 0, foe.q, foe.r, rel("hostile")).length === 0, "ingen varning när de redan är fientliga");
  ok(risk(attackRelationRisks({ ...st, units: [me2, foe2] }, 0, foe2.q, foe2.r, rel("hostile")), "war"), "varning: anfall inom gränsen ger krig");
  ok(attackRelationRisks({ ...st, units: [me2, foe2] }, 0, foe2.q, foe2.r, rel("war")).length === 0, "ingen varning vid krig");
  ok(risk(moveRelationRisks(st2, 0, [at(out1), at(in1)], rel("friendly")), "war"), "varning: in på annans område ger krig");
  ok(moveRelationRisks(st2, 0, [at(out1), at(out2)], rel("neutral")).length === 0, "ingen varning utanför gränsen");
  ok(moveRelationRisks(st2, 0, [at(out1), at(in1)], rel("war")).length === 0, "ingen varning vid krig (förflyttning)");
  ok(relationBetween(m2, 0, 1) === "neutral", "utanför gränsen: oförändrad");
  // krig blir inte bättre av ett anfall utanför
  const a3 = applyAttack({ ...st, relations: { "0-1": "war" } }, 0, 1, foe.q, foe.r).state;
  ok(relationBetween(a3, 0, 1) === "war", "krig blir inte fientlig");
}
// diplomati (Gustafs beslut 2026-12-04): val beroende på relationen
{
  const st = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9 }), currentSeat: 0, met: [[1], [0]], relations: {}, rulesVersion: 25 };   // v25: val gäller direkt
  ok(diplomacyChoices("neutral").map(c => c.id).join() === "compliment,requestPassage,insult,declareWar", "neutral: komplimang, fri passage, förolämpning och krigsförklaring");
  ok(relationBetween(applyDiplomacy(st, 0, 1, "compliment").state, 1, 0) === "friendly", "komplimang ger vänlig");
  ok(relationBetween(applyDiplomacy(st, 0, 1, "insult").state, 1, 0) === "hostile", "förolämpning ger fientlig");
  ok(relationBetween(applyDiplomacy(st, 0, 1, "declareWar").state, 0, 1) === "war", "krigsförklaring ger krig");
  let threw = 0;
  for (const f of [() => applyDiplomacy({ ...st, met: [[], []] }, 0, 1, "insult"), () => applyDiplomacy(st, 1, 0, "insult"),
    () => applyDiplomacy({ ...st, relations: { "0-1": "war" } }, 0, 1, "insult"), () => applyDiplomacy(st, 0, 1, "hej")]) { try { f(); } catch { threw++; } }
  const ev = { id: 5, ...applyDiplomacy(st, 0, 1, "declareWar").event };
  const r1 = replayFor([ev], 1), r0 = replayFor([ev], 0);
  ok(r1.length === 1 && r1[0].type === "diplomacy" && r1[0].choice === "declareWar" && r1[0].relation === "war", "den andra får veta");
  ok(r0.length === 0 && replayFor([{ ...ev, payload: { ...ev.payload, other: 2 } }], 1).length === 0, "bara den valet gällde");
  // fientlig: begäran att upphöra (måste accepteras) och krigsförklaring
  ok(diplomacyChoices("hostile").map(c => c.id).join() === "requestPeace,declareWar", "fientlig: begäran och krigsförklaring");
  const hs = { ...st, relations: { "0-1": "hostile" } };
  const asked = applyDiplomacy(hs, 0, 1, "requestPeace").state;
  ok(relationBetween(asked, 0, 1) === "hostile" && playerView(asked, 1).proposals.length === 1 && playerView(asked, 0).proposals.length === 1, "begäran väntar, båda ser den");
  let again = 0; try { applyDiplomacy(asked, 0, 1, "requestPeace"); } catch { again++; }
  ok(again === 1, "inte två likadana begäran");
  const pid = asked.proposals[0].id, t1 = { ...asked, currentSeat: 1 };
  let wrong = 0; try { respondProposal(asked, 0, pid, true); } catch { wrong++; }
  ok(wrong === 1, "bara mottagaren på sin tur");
  const yes = respondProposal(t1, 1, pid, true);
  ok(relationBetween(yes.state, 0, 1) === "neutral" && playerView(yes.state, 1).proposals.length === 0, "accepterad: neutral");
  const ans = replayFor([{ id: 9, ...yes.event }], 0);
  ok(ans.length === 1 && ans[0].answer === "accepted", "den som begärde får svaret");
  const no = respondProposal(t1, 1, pid, false).state;
  ok(relationBetween(no, 0, 1) === "hostile" && playerView(no, 0).proposals.length === 0, "avböjd: fortfarande fientlig");
  const warNow = { ...t1, relations: { "0-1": "war" } };
  ok(playerView(warNow, 1).proposals.length === 0, "begäran gäller inte efter krig");
  ok(replayFor([{ id: 8, seat: 0, type: "diplomacy", payload: { other: 1, choice: "requestPeace", proposal: pid } }], 1).length === 0, "själva begäran spelas inte upp");
  ok(diplomacyChoices("war").map(c => c.id).join() === "makePeace", "krig: bara begäran om fred");
  const ws = { ...st, relations: { "0-1": "war" } };
  const wa = applyDiplomacy(ws, 0, 1, "makePeace").state;
  ok(relationBetween(wa, 0, 1) === "war", "fred väntar på svar");
  ok(relationBetween(respondProposal({ ...wa, currentSeat: 1 }, 1, wa.proposals[0].id, true).state, 0, 1) === "neutral", "accepterad fred: neutral");
  ok(threw === 4, "nekas: inte träffats, inte ens tur, valet finns inte vid krig, okänt val");
}
if (fights < 5) { bad++; console.log("för få fall för anfall och intrång"); }
// Allians (Gustafs önskemål 2026-12-11): vid Vänlig, den andra måste acceptera; går inte om någon av dem är i krig med den
// andras allierade; allierade har fri passage åt båda hållen
{
  const base = { settings: { players: 3 }, currentSeat: 0, met: [[1, 2], [0, 2], [0, 1]], relations: { "0-1": "friendly" } };
  ok(diplomacyChoices("friendly").some(c => c.id === "requestAlliance"), "vänlig: allians saknas");
  ok(allianceBlock(base, 0, 1) === null, "allians spärrad utan skäl");
  const theirWar = { ...base, relations: { "0-1": "friendly", "0-2": "allied", "1-2": "war" } };
  ok(allianceBlock(theirWar, 0, 1)?.kind === "theirWar" && allianceBlock(theirWar, 0, 1).third === 2, "den andra i krig med min allierade");
  const myWar = { ...base, relations: { "0-1": "friendly", "1-2": "allied", "0-2": "war" } };
  ok(allianceBlock(myWar, 0, 1)?.kind === "myWar", "jag i krig med den andras allierade");
  let threw = false; try { applyDiplomacy(theirWar, 0, 1, "requestAlliance"); } catch { threw = true; }
  ok(threw, "spärrad allians gick att begära");
  const r = applyDiplomacy(base, 0, 1, "requestAlliance");
  const done = respondProposal({ ...r.state, currentSeat: 1 }, 1, r.state.proposals.at(-1).id, true).state;
  ok(relationBetween(done, 0, 1) === "allied", "accepterad allians ger inte allierade");
  ok(hasPassage(done, 0, 1) && hasPassage(done, 1, 0) && !hasPassage(done, 0, 2), "allierade saknar fri passage åt båda hållen");
  // i vyn (contacts): samma sak
  const v = { seat: 0, contacts: [{ seat: 1, relation: "allied" }, { seat: 2, relation: "neutral" }] };
  ok(hasPassage(v, 0, 1) && hasPassage(v, 1, 0) && !hasPassage(v, 0, 2), "vyn: allierade saknar fri passage");
  // avsluta alliansen: Vänlig, och den ömsesidiga fria passagen försvinner
  const ended = applyDiplomacy({ ...done, currentSeat: 0 }, 0, 1, "endAlliance").state;
  ok(relationBetween(ended, 0, 1) === "friendly" && !hasPassage(ended, 0, 1) && !hasPassage(ended, 1, 0), "avslutad allians");
  // allianskallelse (Gustafs önskemål 2026-12-11): krig ger de allierade en fråga, inget krig av sig självt; fientlighet ger ingen
  const four = { settings: { players: 4 }, currentSeat: 0, met: [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]],
    relations: { "0-1": "allied", "2-3": "allied" } };
  const w = applyDiplomacy(four, 0, 2, "declareWar").state;
  ok(w.relations["0-2"] === "war" && !w.relations["1-2"] && !w.relations["0-3"], "allierade drogs in av sig själva");
  const calls = openCalls(w);
  ok(calls.some(c => c.to === 1 && c.ally === 0 && c.enemy === 2) && calls.some(c => c.to === 3 && c.ally === 2 && c.enemy === 0) && calls.length === 2, `frågorna (${JSON.stringify(calls)})`);
  ok(playerView({ ...w, explored: [[], [], [], []], map: { width: 1, height: 1, terrain: ["field"] }, units: [], cities: [] }, 1).calls?.length === 1, "vyn saknar frågan");
  // ja: krig mot fienden, och fiendens allierade får en fråga om spelaren
  const yes = answerCall({ ...w, currentSeat: 1 }, 1, calls.find(c => c.to === 1).id, true).state;
  ok(yes.relations["1-2"] === "war" && openCalls(yes).some(c => c.to === 3 && c.enemy === 1), "ja gav inte krig eller ny fråga");
  // nej: inget krig och frågan är borta
  const no = answerCall({ ...w, currentSeat: 1 }, 1, calls.find(c => c.to === 1).id, false).state;
  ok(!no.relations["1-2"] && !openCalls(no).some(c => c.to === 1), "nej gav krig eller frågan kvar");
  ok(no.relations["0-1"] === "friendly", "nej avslutade inte alliansen");
  // frågan måste besvaras innan turen avslutas
  let blocked = false; try { endTurn({ ...w, currentSeat: 1 }, 1); } catch (e) { blocked = /hedrar alliansen/.test(e.message); }
  ok(blocked, "turen gick att avsluta med obesvarad fråga");
  const h = applyDiplomacy(four, 0, 2, "insult").state;
  ok(!openCalls(h).length, "fientlighet gav en fråga");
  const w2 = worsenRelation({ ...four, currentSeat: 2 }, 2, 1, "war");   // t.ex. intåg i en gräns
  ok(openCalls(w2).some(c => c.to === 0 && c.enemy === 2), "krig utan förklaring gav ingen fråga");
  // allierad med båda sidor: ingen fråga
  const both = { ...four, relations: { "0-1": "allied", "1-2": "allied" } };
  ok(!openCalls(applyDiplomacy(both, 0, 2, "declareWar").state).length, "den som är allierad med båda fick en fråga");
}
// återkalla fri passage (Gustafs önskemål 2026-12-12): Vänlig → Neutral, Neutral oförändrad; enheter inom gränsen flyttas ut
{
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9 }), currentSeat: 0, met: [[1], [0]] };
  const grid = gridOf(base.map);
  const city = { id: 900, owner: 0, name: "X", q: base.units.find(u => u.owner === 0).q, r: base.units.find(u => u.owner === 0).r, size: 1 };
  const land = cityTerritory(base.map, city).filter(i => i !== grid.index(city.q, city.r) && base.map.terrain[i]
    && !base.units.some(u => grid.index(u.q, u.r) === i));
  const foe = base.units.find(u => u.owner === 1);
  const inside = land.find(i => ["field", "grass", "plains", "forest", "hills"].includes(base.map.terrain[i])) ?? land[0];
  const st = { ...base, cities: [city], units: base.units.map(u => (u.id === foe.id ? { ...u, ...grid.coord(inside), fortify: true } : u)) };
  ok(!diplomacyChoices("friendly", { ...st, relations: { "0-1": "friendly" } }, 0, 1).some(c => c.id === "revokePassage"), "återkalla utan passage");
  for (const rel of ["friendly", "neutral"]) {
    const w = { ...st, relations: { "0-1": rel }, passage: { "1>0": true, "0>1": true } };
    ok(diplomacyChoices(rel, w, 0, 1).some(c => c.id === "revokePassage"), `återkalla finns vid ${rel}`);
    ok(!diplomacyChoices(rel, w, 1, 0).some(c => c.id === "revokePassage") || w.passage["0>1"], "bara den som gett passagen");
    const { state: r0, event } = applyDiplomacy(w, 0, 1, "revokePassage");
    // regelversion 26 (Gustafs beslut 2026-12-14): gäller när den som återkallade avslutar sin tur
    ok(r0.passage["1>0"] && r0.units.find(x => x.id === foe.id).q === grid.coord(inside).q, `v26: passagen kvar under turen vid ${rel}`);
    const r = endTurn(r0, 0).state;
    ok(!r.passage["1>0"] && r.passage["0>1"], "bara den andras passage försvinner");
    ok(relationBetween(r, 0, 1) === "neutral" && event.payload.relation === relationBetween(r, 0, 1), `relationen efter återkallande vid ${rel}: ${relationBetween(r, 0, 1)} ${event.payload.relation}`);
    const u = r.units.find(x => x.id === foe.id);
    const terr = new Set(cityTerritory(r.map, city));
    ok(!terr.has(grid.index(u.q, u.r)) && !u.fortify, `enheten flyttad ut vid ${rel}`);
    ok(!r.units.some(x => x.id !== u.id && x.q === u.q && x.r === u.r && x.owner !== 1), "inte på en annans enhet");
  }
}
// avböjd fri passage vid Vänlig: Neutral från regelversion 14 (Gustafs önskemål 2026-12-12)
{
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9 }), currentSeat: 0, met: [[1], [0]], relations: { "0-1": "friendly" } };
  for (const [v, want] of [[14, "neutral"], [13, "friendly"]]) {
    const asked = applyDiplomacy({ ...base, rulesVersion: v }, 0, 1, "requestPassage").state;
    const r = respondProposal({ ...asked, currentSeat: 1 }, 1, asked.proposals.at(-1).id, false);
    ok(relationBetween(r.state, 0, 1) === want && r.event.payload.relation === want, `avböjd fri passage v${v}: ${want}`);
  }
  const n = applyDiplomacy({ ...base, relations: {}, rulesVersion: 14 }, 0, 1, "requestPassage").state;
  ok(relationBetween(respondProposal({ ...n, currentSeat: 1 }, 1, n.proposals.at(-1).id, false).state, 0, 1) === "neutral", "avböjd vid neutral: neutral");
}
// regelversion 20 (Gustafs önskemål 2026-12-13): att inta en allierads boning är krig
{
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9 }), currentSeat: 0, met: [[1], [0]], relations: { "0-1": "allied" } };
  const grid = gridOf(base.map);
  const me = base.units.find(u => u.owner === 0 && u.type === "warrior");
  const n = grid.neighbors(grid.index(me.q, me.r)).map(x => x.j).find(j => j !== undefined && !base.units.some(u => grid.index(u.q, u.r) === j) && reachableTiles(base, me).has(j));
  const city = { id: 950, owner: 1, name: "Allierad", ...grid.coord(n), size: 1 };
  const other = { id: 951, owner: 1, name: "Kvar", ...grid.coord(grid.index(0, 0)), size: 1 };   // så att spelaren inte är ute
  for (const [v, want] of [[20, "war"], [19, "allied"]]) {
    const st = { ...base, rulesVersion: v, cities: [city, other], units: base.units.filter(u => u.owner === 0) };
    const r = applyMove(st, 0, me.id, city.q, city.r, "take");
    ok(relationBetween(r.state, 0, 1) === want, `v${v}: inta en allierads boning gav ${relationBetween(r.state, 0, 1)}`);
    if (v === 20) ok(r.event.payload.intruded?.includes(1), "ingen krigsnotis");
  }
}
// regelversion 21 (Gustafs önskemål 2026-12-13): raseras en boning förstörs dess utvinningar
{
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9 }), currentSeat: 0 };
  const grid = gridOf(base.map);
  const c = base.units.find(u => u.owner === 1);
  const n = grid.neighbors(grid.index(c.q, c.r)).map(x => x.j).find(j => j !== undefined);
  const city = { id: 960, owner: 1, name: "Mål", q: c.q, r: c.r, size: 1, territory: [grid.index(c.q, c.r), n] };
  const other = { id: 961, owner: 1, name: "Kvar", ...grid.coord(grid.index(0, 0)), size: 1 };
  for (const [v, gone] of [[21, true], [20, false]]) {
    const st = { ...base, rulesVersion: v, cities: [city, other], improvements: { [n]: "wood" }, improvedFor: { [n]: 960 } };
    const r = captureCity(st, 0, grid.index(c.q, c.r), "raze");
    ok((r.state.improvements[n] == null) === gone && (!gone || r.state.pillaged?.[n]), `v${v}: utvinningen ${gone ? "stod kvar" : "försvann"}`);
    const t = captureCity(st, 0, grid.index(c.q, c.r), "take");
    ok(t.state.improvements[n] === "wood", `v${v}: övertagen boning förlorade utvinningen`);
  }
}
// regelversion 22 (Gustafs önskemål 2026-12-13): tas en boning över upphör den förra ägarens anspråk på den, som återkallade
{
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9 }), currentSeat: 0 };
  const grid = gridOf(base.map);
  const c = base.units.find(u => u.owner === 1 && u.type === "settler");
  const n = grid.neighbors(grid.index(c.q, c.r)).map(x => x.j).find(j => j !== undefined);
  const city = { id: 970, owner: 1, name: "Mål", q: c.q, r: c.r, size: 1, territory: [grid.index(c.q, c.r), n] };
  const other = { id: 971, owner: 1, name: "Kvar", ...grid.coord(grid.index(0, 0)), size: 1 };
  const w = { id: 972, owner: 1, type: "warrior", ...grid.coord(grid.index(1, 0)), gear: { flintaxe: { city: 970, ready: true } } };
  const st0 = { ...base, cities: [city, other], improvements: { [n]: "wood" }, units: [...base.units, w], forts: { 5: { owner: 1, city: 970 } } };
  for (const [v, rev] of [[22, true], [21, false]]) {
    const r = captureCity({ ...st0, rulesVersion: v }, 0, grid.index(c.q, c.r), "take").state;
    const g = r.units.find(u => u.id === 972).gear.flintaxe;
    ok(!!g.revoked === rev && !!r.forts[5].revoked === rev, `v${v}: anspråken ${rev ? "återkallades inte" : "återkallades"}`);
    ok(r.improvements[n] === "wood", `v${v}: utvinningen följde inte med`);
    if (v === 22) {
      ok(!cityResourceBalance(r, r.cities.find(x => x.id === 970), START_TECHS).wood?.used, "nya ägaren belastas");
      let t = { ...r, currentSeat: 0 };
      for (let k = 0; k < 4; k++) t = endTurn(endTurn(t, 0).state, 1).state;
      ok(!t.units.find(u => u.id === 972)?.gear?.flintaxe && !t.forts?.[5], "utrustningen/fästningen försvann inte efter nedräkningen");
    }
  }
}
// Avbryt vänlighet (Gustafs önskemål 2026-12-14): bara vid Vänlig, relationen blir Neutral direkt
{
  const st = createGame({ settings: { shape: "pangea", size: "medium", players: 3 }, seed: 9100 });
  const f = { ...st, met: [[1], [0], []], relations: { "0-1": "friendly" }, currentSeat: 0 };
  ok(diplomacyChoices("friendly", f, 0, 1).some(c => c.id === "endFriendship"), "Avbryt vänlighet vid Vänlig");
  ok(!diplomacyChoices("neutral", f, 0, 1).some(c => c.id === "endFriendship"), "inte vid Neutral");
  // regelversion 25: direkt
  ok(relationBetween(applyDiplomacy({ ...f, rulesVersion: 25 }, 0, 1, "endFriendship").state, 0, 1) === "neutral", "v25: Neutral direkt");
  // regelversion 26 (Gustafs beslut 2026-12-14): gäller när den som valde avslutar sin tur
  let r = applyDiplomacy(f, 0, 1, "endFriendship").state;
  ok(relationBetween(r, 0, 1) === "friendly", "v26: Vänlig under resten av turen");
  ok(diplomacyChoices("friendly", r, 0, 1).length === 0, "v26: inga fler val mot samma spelare under turen");
  r = endTurn(r, 0).state;
  ok(relationBetween(r, 0, 1) === "neutral" && !(r.pendingDiplomacy ?? []).length, "v26: Neutral från nästa spelares tur");
  // krigsförklaring: gäller först efter turen
  let w = applyDiplomacy({ ...f, relations: {} }, 0, 1, "declareWar").state;
  ok(relationBetween(w, 0, 1) === "neutral", "v26: krig först efter turen");
  w = endTurn(w, 0).state;
  ok(relationBetween(w, 0, 1) === "war", "v26: krig från nästa spelares tur");
}
// Pakter (regelversion 98, Gustafs beslut 2026-12-24): allians och gemensamt krig kräver att båda har teknologin
{
  const P = [...START_TECHS, "pacts"], fails = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
  const st = createGame({ settings: { shape: "pangea", size: "medium", players: 4 }, seed: 9200 });
  const g = (techs = [P, P, START_TECHS, START_TECHS], more = {}) => ({ ...st, techs, met: [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]], relations: { "0-1": "friendly" }, currentSeat: 0, rulesVersion: 98, ...more });
  const ask = (s, third = 2, choice = "requestWar") => applyDiplomacy(s, 0, 1, choice, third).state, turn = (s, seat) => ({ ...s, currentSeat: seat });
  const answer = (s, yes) => respondProposal(turn(s, 1), 1, s.proposals.at(-1).id, yes), rel = (s, a, b) => relationBetween(s, a, b);
  // allians
  for (const t of [[P, START_TECHS], [START_TECHS, P], [START_TECHS, START_TECHS]]) {
    ok(/Pakter/.test(fails(() => ask(g([...t, P, P]), null, "requestAlliance"))), "allians utan att båda har Pakter");
    ok(/Pakter/.test(fails(() => ask(g([...t, P, P])))), "gemensamt krig utan att båda har Pakter");
  }
  ok(rel(answer(ask(g(), null, "requestAlliance"), true).state, 0, 1) === "allied", "allians när båda har Pakter");
  ok(rel(answer(ask(g([[], [], [], []], { rulesVersion: 97 }), null, "requestAlliance"), true).state, 0, 1) === "allied", "v97: allians utan Pakter");
  ok(!diplomacyChoices("friendly", g(undefined, { rulesVersion: 97 }), 0, 1).some(c => c.id === "requestWar") && fails(() => ask(g(undefined, { rulesVersion: 97 }))), "v97: inget gemensamt krig");
  // valet finns bara vid Vänlig och Allierade
  ok(["friendly", "allied"].every(r => diplomacyChoices(r, g(), 0, 1).some(c => c.id === "requestWar")) && ["war", "hostile", "neutral"].every(r => !diplomacyChoices(r, g(), 0, 1).some(c => c.id === "requestWar")), "bara vänliga och allierade");
  // ja: krig direkt för båda, relationen mellan dem oförändrad; nej: ingenting
  for (const r01 of ["friendly", "allied"]) {
    const asked = ask(g(undefined, { relations: { "0-1": r01 }, passage: { "0>2": true, "2>1": true } }));
    ok(rel(asked, 0, 2) === "neutral" && playerView(asked, 1).proposals[0].third === 2 && !playerView(asked, 2).proposals.length, "inget krig före svaret, och den tredje ser inget");
    const yes = answer(asked, true), no = answer(asked, false);
    ok(rel(yes.state, 0, 2) === "war" && rel(yes.state, 1, 2) === "war" && rel(yes.state, 0, 1) === r01 && !yes.state.proposals.length, `${r01}: krig för båda`);
    ok(!Object.keys(yes.state.passage).length && !(yes.state.calls ?? []).length, "fri passage försvinner, ingen fråga till de två");
    ok(rel(no.state, 0, 2) === "neutral" && rel(no.state, 1, 2) === "neutral" && rel(no.state, 0, 1) === r01, "avböjt: ingenting ändras");
    // beskeden: den som frågade och den tredje, men bara om det blev krig
    const news = (e, seat) => replayFor([{ id: 7, seat: 1, type: e.type, payload: e.payload }], seat).filter(x => x.type === "diplomacy");
    ok(news(yes.event, 0)[0]?.answer === "accepted" && news(yes.event, 0)[0].third === 2, "besked till den som frågade");
    ok(news(yes.event, 2)[0]?.choice === "jointWar" && news(yes.event, 2)[0].with === 0 && !news(no.event, 2).length && !news(yes.event, 3).length, "besked till den tredje");
  }
  // vilka man kan välja
  const targets = (rels, more = {}) => jointTargets(g(undefined, { relations: { "0-1": "friendly", ...rels }, ...more }), 0, 1).join();
  ok(targets({}) === "2,3" && targets({ "0-2": "allied" }) === "3" && targets({ "1-2": "allied" }) === "3" && targets({ "1-2": "war" }) === "3", "inte allierade, inte den andras krig");
  ok(targets({}, { eliminated: [2] }) === "3" && targets({}, { met: [[1, 2, 3], [0, 3], [0, 3], [0, 1, 2]] }) === "3", "inte utslagna, båda ska ha mött");
  ok(fails(() => ask(g(), 1)) && fails(() => ask(g(), 0)) && fails(() => ask(g(), null)) && fails(() => ask(g(), NaN)) && fails(() => ask(g(), 9)), "fel tredje spelare");
  // redan i krig: bara den som tackar ja förklarar krig, och bara dess krig ger nya frågor till allierade
  { const s = ask(g(undefined, { relations: { "0-1": "friendly", "0-2": "war", "0-3": "allied", "2-3": "neutral" } })), r = answer(s, true).state;
    ok(targets({ "0-2": "war" }) === "2,3" && rel(r, 0, 2) === "war" && rel(r, 1, 2) === "war" && !(r.calls ?? []).length, "med i ett pågående krig"); }
  // allierade till de inblandade får frågan
  { const r = answer(ask(g(undefined, { relations: { "0-1": "friendly", "2-3": "allied" } })), true).state;
    ok(r.calls.length === 2 && r.calls.every(c => c.to === 3 && c.ally === 2) && r.calls.map(c => c.enemy).sort().join() === "0,1", "den tredjes allierade tillfrågas om båda"); }
  // ändras läget innan svaret gäller begäran inte längre
  { const s = ask(g()), later = { ...s, relations: { ...s.relations, "1-2": "allied" } };
    ok(!playerView(later, 1).proposals.length && fails(() => answer(later, true)), "inaktuell begäran"); }
  const v = playerView(g([P, START_TECHS, P, P]), 0).contacts.find(c => c.seat === 1);
  ok(v.pactsMissing.join() === "1" && v.jointTargets.join() === "2,3", "vyn säger vad som saknas");
}
console.log(`relationer: ${checks} kontroller, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
