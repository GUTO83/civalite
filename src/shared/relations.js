// Relationer, rykte, diplomati, fri passage och kontakter mellan civilisationer.
import { gridOf } from "./grid.js";
import { playerTechs } from "./techs.js";
import { UNIT_TYPES } from "./units.js";
import { wallStands } from "./buildings.js";
import { unitMoveCost } from "./tiles.js";
import { borderOwners } from "./territory.js";
import { visibleTiles } from "./sight.js";
import { closedForts, fortsOf } from "./structures.js";

// ---- Relationer mellan civilisationer (Gustafs beslut 2026-12-04) ----
// Fem stadier, från sämst till bäst; alla börjar på neutral. Vad som flyttar mellan stadierna och vad
// de innebär bestäms senare. Relationen gäller ett par spelare och är densamma åt båda hållen:
// state.relations = { "a-b": stadium } (a < b; saknas paret är det neutral). Spelare som har
// upptäckt varandra: state.met[seat] = [andra platser]. Att upptäcka är ömsesidigt: så fort någon av
// två spelare ser en enhet eller boning som tillhör den andra har båda träffats (updateContacts,
// körs av servern efter varje drag).
export const RELATIONS = ["war", "hostile", "neutral", "friendly", "allied"];
export const RELATION_NAMES = { war: "Krig", hostile: "Fientlig", neutral: "Neutral", friendly: "Vänlig", allied: "Allierade" };
export const START_RELATION = "neutral";
const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const relationBetween = (state, a, b) => state.relations?.[pairKey(a, b)] ?? START_RELATION;
export const hasMet = (state, a, b) => !!state.met?.[a]?.includes(b);
// Varning före ett drag (Gustafs beslut 2026-12-05): vilka relationer draget skulle försämra. world = tillståndet
// eller spelarens vy; current(other) ger relationen nu. Ger [{ other, to }], bara där relationen blir sämre än den är
// (samma regler som applyMove och applyAttack: in i en annans gräns → krig; anfall inom den anfallnas gräns → krig,
// annars fientlig).
export function relationRisks(changes, current) {
  const worst = new Map();
  for (const { other, to } of changes) if (!worst.has(other) || RELATIONS.indexOf(to) < RELATIONS.indexOf(worst.get(other))) worst.set(other, to);
  return [...worst].filter(([o, to]) => RELATIONS.indexOf(to) < RELATIONS.indexOf(current(o) ?? START_RELATION)).map(([other, to]) => ({ other, to }));
}
// path: förflyttningens rutor [[q, r], …] med startrutan först
export function moveRelationRisks(world, seat, path, current) {
  const owners = borderOwners(world), grid = gridOf(world.map);
  // att gå in i någon annans boning (ta över/rasera) är krig, även med fri passage eller allians
  const [lq, lr] = path.at(-1) ?? [];
  const city = lq != null ? (world.cities ?? []).find(c => c.owner !== seat && grid.index(c.q, c.r) === grid.index(lq, lr)) : null;
  return relationRisks([...path.slice(1).map(([q, r]) => owners.get(grid.index(q, r)))
    .filter(o => o != null && o !== seat && !hasPassage(world, seat, o)).map(other => ({ other, to: "war" })),
    ...(city ? [{ other: city.owner, to: "war" }] : [])], current);
}
export function attackRelationRisks(world, seat, q, r, current) {
  const grid = gridOf(world.map), i = grid.index(q, r);
  const victim = (world.units ?? []).find(u => u.owner !== seat && grid.index(u.q, u.r) === i)?.owner
    ?? (world.cities ?? []).find(c => c.owner !== seat && grid.index(c.q, c.r) === i && wallStands(c))?.owner   // en mur utan någon innanför
    ?? closedForts(world, seat).filter(k => k === i).map(k => fortsOf(world)[k].owner)[0];   // eller en tom fästning
  if (victim == null) return [];
  return relationRisks([{ other: victim, to: borderOwners(world).get(i) === victim ? "war" : "hostile" }], current);
}
// Rykte (Gustafs önskemål 2026-12-25): titlar som en civilisation får av det den gör och som alla som har mött den ser i dialogen.
// state.reputation = { plats: [id, …] }, varje titel en gång. Påverkar inga regler, så alla spel har det (ingen ny regelversion).
//   traitor      har anfallit en enhet som tillhör en allierad (applyAttack i combat.js)
//   falseFriend  har gjort något annat som tar en vänlig eller allierad till fientlig eller krig (Gustafs önskemål 2026-12-26):
//                worsenRelation och gemensamt krig
export const REPUTATIONS = { traitor: "Förrädare", falseFriend: "Falsk vän" };
export const REPUTATION_WHY = { traitor: "Angrep en allierad.", falseFriend: "Vände sig mot en vän." };   // bakom titelns infosymbol
export const reputationOf = (state, seat) => state.reputation?.[seat] ?? [];
export const addReputation = (state, seat, id) => (reputationOf(state, seat).includes(id) ? state
  : { ...state, reputation: { ...(state.reputation ?? {}), [seat]: [...reputationOf(state, seat), id] } });

// Försämrar relationen mellan a och b till rel om den är bättre än så (blir aldrig bättre härav); de har då
// också träffats. Gustafs beslut 2026-12-04: anfall utanför den anfallnas gränser → fientlig; att gå in
// på en annan spelares område eller anfalla inom dennes gränser → krig.
// a är den som gör något. betrayed: det har redan gett ryktet Förrädare, så det ger inte också Falsk vän.
export function worsenRelation(state, a, b, rel, { betrayed = false } = {}) {
  if (a === b || a == null || b == null) return state;
  const cur = relationBetween(state, a, b);
  const met = Array.from({ length: state.settings.players }, (_, s) => [...(state.met?.[s] ?? [])]);
  if (!met[a].includes(b)) met[a].push(b);
  if (!met[b].includes(a)) met[b].push(a);
  const next = { ...state, met: met.map(m => m.sort((x, y) => x - y)) };
  if (RELATIONS.indexOf(rel) >= RELATIONS.indexOf(cur)) return next;
  const out = dropPassage({ ...next, relations: { ...(state.relations ?? {}), [pairKey(a, b)]: rel } }, a, b, rel);
  const named = !betrayed && turnsOnFriend(cur, rel) ? addReputation(out, a, "falseFriend") : out;
  return rel === "war" ? addCalls(named, a, b) : named;
}
const turnsOnFriend = (from, to) => ["friendly", "allied"].includes(from) && ["hostile", "war"].includes(to);
// Allianskallelse (Gustafs önskemål 2026-12-11, ersätter att kriget spreds av sig självt): hamnar a och b i krig får a:s
// allierade (och b:s) en fråga när deras tur börjar – hedra alliansen och förklara krig mot den andra sidan, eller avstå.
// state.calls = [{ id, to, ally, enemy }]. Frågan gäller bara så länge to och ally är allierade, ally och enemy är i krig
// och to varken är i krig eller allierad med enemy (Claudes val: den som är allierad med båda får ingen fråga).
export const openCalls = state => (state.calls ?? []).filter(c => relationBetween(state, c.to, c.ally) === "allied"
  && relationBetween(state, c.ally, c.enemy) === "war" && !["war", "allied"].includes(relationBetween(state, c.to, c.enemy))
  && !state.eliminated?.includes(c.enemy));
function addCalls(state, a, b) {
  let calls = openCalls(state), id = (state.calls ?? []).reduce((m, c) => Math.max(m, c.id), 0);
  for (const [ally, enemy] of [[a, b], [b, a]])
    for (let z = 0; z < (state.settings?.players ?? 0); z++) {
      if (z === a || z === b || relationBetween(state, ally, z) !== "allied") continue;
      if (["war", "allied"].includes(relationBetween(state, z, enemy)) || calls.some(c => c.to === z && c.enemy === enemy)) continue;
      calls = [...calls, { id: ++id, to: z, ally, enemy }];
    }
  return { ...state, calls };
}
// Svar på en allianskallelse (på den egna turen, måste ges innan turen avslutas): Ja = krig mot fienden (som i sin tur kallar
// på allierade); Nej = inget krig, men alliansen upphör och relationen till den allierade blir Vänlig (Gustafs önskemål 2026-12-11)
export function answerCall(state, seat, callId, accept) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const call = openCalls(state).find(c => c.id === callId && c.to === seat);
  if (!call) throw new Error("Frågan gäller inte längre");
  let next = { ...state, calls: openCalls(state).filter(c => c.id !== callId) };
  if (!accept) {
    next = { ...next, relations: { ...(next.relations ?? {}), [pairKey(seat, call.ally)]: "friendly" } };
    next = { ...next, calls: openCalls(next) };   // andra frågor från samma allians gäller inte längre
    return { state: next, event: { type: "diplomacy", seat, payload: { other: call.ally, choice: "declineCall", relation: "friendly" } } };
  }
  next = worsenRelation(next, seat, call.enemy, "war");
  return { state: next, event: { type: "diplomacy", seat, payload: { other: call.enemy, choice: "declareWar", relation: "war" } } };
}
// Fri passage (Gustafs önskemål 2026-12-11): state.passage["a>b"] = true betyder att a får flytta sina enheter inom b:s
// gräns utan att det blir krig. Inte ömsesidigt; båda måste begära. Gäller bara vid Neutral eller bättre – blir relationen
// fientlig eller krig försvinner den åt båda hållen (Claudes val).
// Allierade har fri passage hos varandra (ömsesidigt, Gustafs önskemål 2026-12-11). world: tillståndet eller spelarens vy.
export const hasPassage = (state, a, b) => !!state.passage?.[`${a}>${b}`] || relationOf(state, a, b) === "allied";
// relationen mellan a och b: ur tillståndet, eller i spelarens vy ur contacts (där a eller b är spelaren själv)
function relationOf(world, a, b) {
  if (world.relations !== undefined || !world.contacts) return relationBetween(world, a, b);
  const other = a === world.seat ? b : b === world.seat ? a : null;
  return world.contacts.find(c => c.seat === other)?.relation ?? START_RELATION;
}
// Allians (Gustafs önskemål 2026-12-11): går inte om den andra är i krig med någon man själv är allierad med, eller
// tvärtom. Ger { kind: "theirWar" | "myWar", third } eller null.
export function allianceBlock(state, a, b) {
  for (let x = 0; x < (state.settings?.players ?? 0); x++) {
    if (x === a || x === b) continue;
    if (relationBetween(state, a, x) === "allied" && relationBetween(state, b, x) === "war") return { kind: "theirWar", third: x };
    if (relationBetween(state, b, x) === "allied" && relationBetween(state, a, x) === "war") return { kind: "myWar", third: x };
  }
  return null;
}
// Pakter (Gustafs beslut 2026-12-24): allians och gemensamt krig kräver att båda har teknologin.
// Ger platserna som saknar den (tom lista: det går, eller äldre regler)
export const pactsMissing = (state, a, b) => [a, b].filter(s => !playerTechs(state, s).includes("pacts"));
const needPacts = (state, a, b) => { if (pactsMissing(state, a, b).length) throw new Error("Båda måste ha forskat fram Pakter"); };
// Vilka a kan be b förklara krig mot tillsammans: spelare båda har träffat, som ingen av dem är allierad med och som b inte redan är
// i krig med. a får redan vara i krig med dem (Gustafs val): då är det bara b som förklarar krig.
export const jointTargets = (state, a, b) => Array.from({ length: state.settings?.players ?? 0 }, (_, x) => x)
  .filter(x => x !== a && x !== b && !state.eliminated?.includes(x) && hasMet(state, a, x) && hasMet(state, b, x)
    && relationBetween(state, a, x) !== "allied" && !["war", "allied"].includes(relationBetween(state, b, x)));
function dropPassage(state, a, b, rel) {
  if (RELATIONS.indexOf(rel) >= RELATIONS.indexOf("neutral") || !state.passage) return state;
  const { [`${a}>${b}`]: _x, [`${b}>${a}`]: _y, ...rest } = state.passage;
  return { ...state, passage: rest };
}

// Återkalla fri passage (Gustafs önskemål 2026-12-12): seat tar bort others fria passage inom sin gräns. Vid Vänlig blir
// relationen Neutral (to), vid Neutral ändras den inte. others enheter inom seats gräns flyttas direkt ut (expelUnits).
export function revokePassage(state, seat, other, to) {
  const { [`${other}>${seat}`]: _x, ...passage } = state.passage ?? {};
  const next = { ...state, passage, ...(to ? { relations: { ...(state.relations ?? {}), [pairKey(seat, other)]: to } } : {}) };
  return expelUnits(next, seat, u => u.owner === other);
}
// Flyttar andra spelares enheter som står inom seats gräns (bara på rutorna tiles, om de ges) och som who(enhet) väljer
// till närmaste ruta utanför där de kan stå: inte inom seats gräns, inte inom en annan gräns de saknar passage till, inte
// på en annans boning eller enhet. Förskansning och arbete avbryts. Finns ingen sådan ruta står enheten kvar.
function expelUnits(state, seat, who, tiles = null) {
  const grid = gridOf(state.map), owners = borderOwners(state);
  const cities = new Set((state.cities ?? []).map(c => grid.index(c.q, c.r)));
  const only = tiles ? new Set(tiles) : null;
  let units = state.units, moved = new Set();
  for (const unit of state.units) {
    const at = grid.index(unit.q, unit.r);
    if (unit.owner === seat || owners.get(at) !== seat || (only && !only.has(at)) || !who(unit)) continue;
    const civilian = !!UNIT_TYPES[unit.type]?.civilian;
    const free = i => {
      const o = owners.get(i);
      if (o === seat || (o != null && o !== unit.owner && !hasPassage(state, unit.owner, o))) return false;
      if (unitMoveCost(state, unit, i) == null || cities.has(i)) return false;
      return !units.some(u => u.id !== unit.id && grid.index(u.q, u.r) === i && (u.owner !== unit.owner || !!UNIT_TYPES[u.type]?.civilian === civilian));
    };
    // närmaste först: bredden först ut från enheten över alla rutor
    const seen = new Set([at]);
    let ring = [at], target = null;
    while (ring.length && target == null) {
      const nextRing = [];
      for (const i of ring) for (const { j } of grid.neighbors(i)) if (j !== undefined && !seen.has(j)) { seen.add(j); nextRing.push(j); }
      target = nextRing.find(free) ?? null;
      ring = nextRing;
    }
    if (target == null) continue;
    const { work: _w, fortify: _f, ...rest } = unit;
    units = units.map(u => (u.id === unit.id ? { ...rest, ...grid.coord(target) } : u));
    moved.add(unit.owner);
  }
  if (!moved.size) return state;
  const next = { ...state, units };
  if (state.explored) next.explored = state.explored.map((e, s) => {
    if (!moved.has(s)) return e;
    const explored = new Set(e);
    for (const i of visibleTiles(next, s)) explored.add(i);
    return [...explored].sort((a, b) => a - b);
  });
  return next;
}
// Ny gräns (Gustafs önskemål 2026-12-12): anlägger eller utökar seat sin gräns så att en annan spelares
// enhet hamnar inom den flyttas enheten ut, om spelaren inte har fri passage hos seat. Claudes val: inte vid krig.
export const expelFromNewBorder = (state, seat, tiles) => expelUnits(state, seat, u => !hasPassage(state, u.owner, seat) && relationBetween(state, seat, u.owner) !== "war", tiles);

// Diplomati (Gustafs beslut 2026-12-04): ingen chatt, bara val i dialogrutan, och vilka val som finns beror
// på relationen. Fylls på över tid. to: relationen valet leder till.
// joint: gäller en tredje spelare (third); accepteras det är båda i krig med den direkt (Gustafs beslut 2026-12-24)
const JOINT_WAR = { id: "requestWar", name: "Förklara krig tillsammans", to: null, ask: true, joint: true };
export const DIPLOMACY = {
  neutral: [
    { id: "compliment", name: "Komplimang", to: "friendly" },   // som förolämpningen men åt andra hållet (Gustafs önskemål 2026-12-11)
    // fri passage: accepteras den får den som begär gå inom den andras gräns (passage, se hasPassage), och relationen blir Vänlig
    { id: "requestPassage", name: "Begär fri passage", to: null, passage: true, ask: true },
    { id: "revokePassage", name: "Återkalla fri passage", to: null, revoke: true },   // se revokePassage
    { id: "insult", name: "Förolämpning", to: "hostile" },
    { id: "declareWar", name: "Förklara krig", to: "war" },
  ],
  // ask: den andra spelaren måste acceptera (en begäran, state.proposals)
  hostile: [
    { id: "requestPeace", name: "Begär slut på fientligheter", to: "neutral", ask: true },
    { id: "declareWar", name: "Förklara krig", to: "war" },
  ],
  // krig: bara en begäran om fred, som leder till neutral (Gustafs beslut 2026-12-04)
  war: [
    { id: "makePeace", name: "Begär fred", to: "neutral", ask: true },
  ],
  friendly: [
    { id: "requestPassage", name: "Begär fri passage", to: null, passage: true, ask: true },
    { id: "requestAlliance", name: "Begär allians", to: "allied", ask: true, alliance: true },   // allianceBlock
    JOINT_WAR,
    { id: "revokePassage", name: "Återkalla fri passage", to: "neutral", revoke: true },   // Vänlig → Neutral
    // avbryt vänligheten på egen hand: relationen blir Neutral (Gustafs önskemål 2026-12-14)
    { id: "endFriendship", name: "Avbryt vänlighet", to: "neutral" },
  ],
  // avsluta alliansen på egen hand: relationen blir Vänlig (Gustafs önskemål 2026-12-11)
  allied: [
    JOINT_WAR,
    { id: "endAlliance", name: "Avsluta allians", to: "friendly" },
  ],
};
// world och seat/other (valfria): utan fri passage som man redan har
// återkalla: bara när den andra har fri passage hos en genom en accepterad begäran (inte genom alliansen)
// Ensidiga val (inte begäran eller återkallelse) börjar gälla när den som valde avslutar sin tur
// (state.pendingDiplomacy, endTurn; Gustafs beslut 2026-12-14): den andra ser den nya relationen på sin tur, den som
// valde på sin nästa. Medan valet väntar finns inga andra val mot samma spelare.
// Återkallad fri passage likaså (Gustafs beslut 2026-12-14): enheterna flyttas ut när den som återkallade avslutar sin tur.
export const diplomacyDelayed = choice => !!choice && !choice.ask && !choice.passage;
export const pendingDiplomacy = (world, a, b) => (world?.pendingDiplomacy ?? [])
  .find(d => (d.from === a && d.to === b) || (d.from === b && d.to === a)) ?? null;
export const diplomacyChoices = (relation, world = null, seat = null, other = null) =>
  (DIPLOMACY[relation] ?? []).filter(c => !(world && pendingDiplomacy(world, seat, other)?.from === seat)
    && !(c.passage && world && hasPassage(world, seat, other))
    && !(c.joint && !world)
    && !(c.revoke && !(world && world.passage?.[`${other}>${seat}`])));
export const diplomacyChoice = id => Object.values(DIPLOMACY).flat().find(c => c.id === id) ?? null;
// Begäran som väntar på svar: state.proposals = [{ id, from, to, choice, at }] (at: relationen när den gjordes;
// ändras relationen på annat sätt gäller begäran inte längre)
// (gemensamt krig: inte heller om den tredje inte längre går att förklara krig)
export const openProposals = state => (state.proposals ?? []).filter(p => relationBetween(state, p.from, p.to) === p.at
  && (p.third == null || jointTargets(state, p.from, p.to).includes(p.third)));
export function applyDiplomacy(state, seat, other, choiceId, third = null) {   // third: den tredje spelaren vid gemensamt krig
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (other === seat || !hasMet(state, seat, other)) throw new Error("Ni har inte träffats");
  const relation = relationBetween(state, seat, other);
  const choice = diplomacyChoices(relation, state, seat, other).find(c => c.id === choiceId);
  if (!choice) throw new Error("Det valet finns inte just nu");
  if (choice.alliance || choice.joint) needPacts(state, seat, other);
  if (choice.joint && !jointTargets(state, seat, other).includes(third)) throw new Error("Ni kan inte förklara den spelaren krig tillsammans");
  if (choice.alliance && allianceBlock(state, seat, other)) throw new Error("Allians går inte: någon av er är i krig med den andras allierade");
  if (choice.ask) {
    if (openProposals(state).some(p => p.from === seat && p.to === other && p.choice === choice.id)) throw new Error("Begäran väntar redan på svar");
    const id = (state.proposals ?? []).reduce((m, p) => Math.max(m, p.id), 0) + 1;
    const proposals = [...openProposals(state), { id, from: seat, to: other, choice: choice.id, at: relation, ...(choice.joint ? { third } : {}) }];
    return { state: { ...state, proposals }, event: { type: "diplomacy", seat, payload: { other, choice: choice.id, proposal: id, ...(choice.joint ? { third } : {}) } } };
  }
  if (diplomacyDelayed(choice)) {   // gäller när seat avslutar sin tur (endTurn); den andra får beskedet då
    // rel: relationen valet leder till (samma id kan leda olika långt beroende på relationen, t.ex. Återkalla fri passage)
    const pendingDiplomacy = [...(state.pendingDiplomacy ?? []), { from: seat, to: other, choice: choice.id, at: relation, rel: choice.to ?? null }];
    return { state: { ...state, pendingDiplomacy }, event: { type: "diplomacy", seat, payload: { other, choice: choice.id, relation: choice.to ?? relation } } };
  }
  if (choice.revoke) {
    const next = revokePassage(state, seat, other, choice.to);
    return { state: next, event: { type: "diplomacy", seat, payload: { other, choice: choice.id, relation: relationBetween(next, seat, other) } } };
  }
  return { state: setRelation(state, seat, other, choice.to), event: { type: "diplomacy", seat, payload: { other, choice: choice.id, relation: choice.to } } };
}
// Ny relation från ett ensidigt val: fri passage försvinner vid fientlig relation och krig; vid krig får allierade frågan
// om de hedrar alliansen
export function setRelation(state, seat, other, to) {
  const set = dropPassage({ ...state, relations: { ...(state.relations ?? {}), [pairKey(seat, other)]: to } }, seat, other, to);
  return to === "war" ? addCalls(set, seat, other) : set;
}
// Svar på begäran om gemensamt krig: Ja = båda är i krig med den tredje direkt, och bådas och den tredjes allierade får frågan om de hedrar
// alliansen (inte de två själva, de är redan i krig). Nej = inget händer, relationen är oförändrad (Claudes val).
function respondJointWar(state, seat, p, accept) {
  let next = { ...state, proposals: openProposals(state).filter(x => x.id !== p.id) };
  if (accept) {
    const joining = [p.from, p.to].filter(s => relationBetween(state, s, p.third) !== "war");
    for (const s of joining) if (turnsOnFriend(relationBetween(state, s, p.third), "war")) next = addReputation(next, s, "falseFriend");
    for (const s of joining) next = dropPassage({ ...next, relations: { ...(next.relations ?? {}), [pairKey(s, p.third)]: "war" } }, s, p.third, "war");
    for (const s of joining) next = addCalls(next, s, p.third);
  }
  return { state: next, event: { type: "diplomacy", seat, payload: { other: p.from, choice: p.choice, answer: accept ? "accepted" : "declined", relation: p.at, third: p.third } } };
}
// Svar på en begäran (på den egnas tur): accepteras den blir relationen vad valet leder till
export function respondProposal(state, seat, proposalId, accept) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const p = openProposals(state).find(x => x.id === proposalId && x.to === seat);
  if (!p) throw new Error("Begäran gäller inte längre");
  const choice = diplomacyChoice(p.choice);
  if (accept && (choice.alliance || choice.joint)) needPacts(state, p.from, p.to);
  if (choice.joint) return respondJointWar(state, seat, p, accept);
  if (accept && choice.alliance && allianceBlock(state, p.from, p.to)) throw new Error("Allians går inte: någon av er är i krig med den andras allierade");
  // accepterad fri passage vid Neutral gör relationen Vänlig (Gustafs önskemål 2026-12-11)
  const to = choice.passage ? (p.at === "neutral" ? "friendly" : null) : choice.to;
  // avböjd fri passage vid Vänlig: relationen blir Neutral (Gustafs önskemål 2026-12-12)
  const declineTo = !accept && choice.passage && p.at === "friendly" ? "neutral" : null;
  const relation = accept && to ? to : declineTo ?? p.at;
  const next = { ...state, proposals: openProposals(state).filter(x => x.id !== proposalId),
    ...((accept && to) || declineTo ? { relations: { ...(state.relations ?? {}), [pairKey(p.from, p.to)]: relation } } : {}),
    // fri passage: den som begärde får gå inom den andras gräns
    ...(accept && choice.passage ? { passage: { ...(state.passage ?? {}), [`${p.from}>${p.to}`]: true } } : {}) };
  return { state: next, event: { type: "diplomacy", seat, payload: { other: p.from, choice: p.choice, answer: accept ? "accepted" : "declined", relation } } };
}

export function updateContacts(state) {
  const players = state.settings.players;
  const met = Array.from({ length: players }, (_, s) => [...(state.met?.[s] ?? [])]);
  let changed = false;
  for (let s = 0; s < players; s++) {
    const vis = visibleTiles(state, s), grid = gridOf(state.map);
    for (const o of [...state.units, ...state.cities]) {
      if (o.owner === s || met[s].includes(o.owner) || !vis.has(grid.index(o.q, o.r))) continue;
      met[s].push(o.owner);
      if (!met[o.owner].includes(s)) met[o.owner].push(s);
      changed = true;
    }
  }
  return changed ? { ...state, met: met.map(m => [...m].sort((a, b) => a - b)) } : state;
}
