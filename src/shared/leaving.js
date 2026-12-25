// Att ge upp, och omröstningen om att kicka en spelare.
import { gridOf } from "./grid.js";
import { isBot } from "./rules.js";
import { ruinOf, eliminate, activeSeats } from "./conquest.js";
import { endTurn } from "./turn.js";

// Ge upp (Gustafs beslut 2026-12-05): samma som att förlora sin sista boning – spelaren är ute, enheterna
// försvinner och boningarna blir ruiner (Claudes val). Går även när det inte är spelarens tur; är det hens
// tur går turen vidare till nästa spelare som är kvar.
export function resign(state, seat) {
  if (state.winner != null) throw new Error("Spelet är slut");
  if (state.eliminated?.includes(seat)) throw new Error("Du är redan ute");
  const grid = gridOf(state.map);
  const mine = state.cities.filter(c => c.owner === seat);
  const ruins = { ...(state.ruins ?? {}) };
  for (const c of mine) ruins[grid.index(c.q, c.r)] = ruinOf(state, c);
  const gone = new Set(mine.map(c => c.id));
  // vilka som gett upp (Gustafs önskemål 2026-12-09: vinstrutan säger om alla andra gett upp; saknas i spel från före v0.262)
  const resigned = [...new Set([...(state.resigned ?? []), seat])].sort((a, b) => a - b);
  let next = { ...state, cities: state.cities.filter(c => c.owner !== seat), ruins, resigned,
    units: state.units.map(u => (gone.has(u.home) && u.owner !== seat ? (({ home, ...r }) => r)(u) : u)) };
  // ett val ta över/rasera som gällde en av boningarna har inget kvar att välja; ett eget val försvinner
  const pc = state.pendingCapture;
  if (pc && (pc.seat === seat || !next.cities.some(c => grid.index(c.q, c.r) === pc.tile))) delete next.pendingCapture;
  next = eliminate(next, seat);
  if (next.winner == null && state.currentSeat === seat) next = endTurn(next, seat).state;   // turen går vidare
  return { state: next, event: { type: "resign", seat, payload: { cities: mine.map(c => c.name), ...(next.winner != null ? { winner: next.winner } : {}) } } };
}

// ---- Omröstning om att kicka en spelare (Gustafs önskemål 2026-12-18) ----
// Kräver mer än två spelare kvar. Alla kvarvarande utom den det gäller röstar; först när alla röstat avgörs det. Röstar mer än
// hälften ja är spelaren ute, som om hen gett upp; annars är hen kvar (lika antal räcker inte). Den som startar röstar ja.
// state.kickVotes = { plats: { by, votes: { röstande: true|false } } }; kickKept = { plats: { yes, no } } från senaste nejet.
// Datorspelare räknas inte: de röstar inte och kan inte kickas
const votingSeats = state => activeSeats(state).filter(s => !isBot(state, s));
export function voteKick(state, seat, target, yes) {
  if (state.winner != null) throw new Error("Spelet är slut");
  if (isBot(state, target)) throw new Error("Det går inte att kicka en datorspelare");
  const active = votingSeats(state);
  if (!active.includes(seat)) throw new Error("Du är ute ur spelet och kan inte rösta");
  if (active.length < 3) throw new Error("Det krävs mer än två spelare för att kicka någon");
  if (target === seat) throw new Error("Du kan inte kicka dig själv");
  if (!active.includes(target)) throw new Error("Spelaren är inte kvar i spelet");
  const vote = state.kickVotes?.[target];
  if (!vote && !yes) throw new Error("Det finns ingen sådan omröstning");
  if (vote && vote.votes[seat] != null) throw new Error("Du har redan röstat");
  const { [target]: _old, ...kept } = state.kickKept ?? {};
  return {
    state: { ...state, kickKept: kept, kickVotes: { ...(state.kickVotes ?? {}),
      [target]: { by: vote?.by ?? seat, votes: { ...(vote?.votes ?? {}), [seat]: !!yes } } } },
    event: { type: "kick_vote", seat, payload: { target, yes: !!yes, started: !vote } },
  };
}
// Avgör omröstningar där alla röstat. Körs efter varje drag: antalet röstande ändras också när någon åker ut.
// Ger { state, events, kicked: [platser] }
export function settleKicks(state) {
  let next = state;
  const events = [], kicked = [];
  for (const t of Object.keys(state.kickVotes ?? {}).map(Number)) {
    const active = votingSeats(next), vote = next.kickVotes[t];
    const voters = active.filter(s => s !== t), dropped = next.winner != null || !active.includes(t) || active.length < 3;
    if (!dropped && voters.some(s => vote.votes[s] == null)) continue;   // någon har inte röstat än
    const { [t]: _done, ...rest } = next.kickVotes;
    next = { ...next, kickVotes: rest };
    if (dropped) continue;
    const yes = voters.filter(s => vote.votes[s]).length;
    if (yes * 2 <= voters.length) { next = { ...next, kickKept: { ...(next.kickKept ?? {}), [t]: { yes, no: voters.length - yes } } }; continue; }
    const out = resign(next, t);
    next = out.state;
    events.push({ ...out.event, payload: { ...out.event.payload, kicked: true } });
    kicked.push(t);
  }
  return { state: next, events, kicked };
}
// Omröstningarna i spelarens vy: bara antalet röster och den egna rösten. Den det gäller ser inget, inte heller den som är ute.
export function kickVotesFor(state, seat) {
  const active = votingSeats(state);
  if (!active.includes(seat)) return { votes: [], kept: [] };
  return {
    votes: Object.entries(state.kickVotes ?? {}).filter(([t]) => Number(t) !== seat).map(([t, v]) => {
      const voters = active.filter(s => s !== Number(t));
      return { seat: Number(t), by: v.by, voted: voters.filter(s => v.votes[s] != null).length, voters: voters.length, mine: v.votes[seat] ?? null };
    }),
    kept: Object.entries(state.kickKept ?? {}).filter(([t]) => Number(t) !== seat).map(([t, k]) => ({ seat: Number(t), ...k })),
  };
}
