// Erövrade boningar, och spelare som är ute.
import { gridOf } from "./grid.js";
import { playerEra, playerTechs } from "./techs.js";
import { citySize, isCapital } from "./territory.js";
import { GEAR_LOSS_ROUNDS } from "./equipment.js";
import { improvementCity } from "./cityresources.js";

// Erövrade boningar (Gustafs beslut 2026-12-04): går en stridande figur in på en annan spelares boning väljer
// spelaren att ta över den (choice "take": boningen blir ens egen) eller rasera den ("raze": bara ruiner
// återstår, state.ruins { rutindex: { name, owner } }).
export const CAPTURE_CHOICES = ["take", "raze"];
// Ruinen efter en boning: utöver namn och ägare hur den såg ut (Gustafs önskemål 2026-12-21: ritas som boningen, men
// utbränd): id (husens vridning), storlek, ägarens era och muren. Ruiner från före v0.684 har bara namn och ägare.
export const ruinOf = (state, c) => ({ name: c.name, owner: c.owner, id: c.id, size: citySize(c),
  era: playerEra(playerTechs(state, c.owner), state.rulesVersion ?? 1),
  ...(c.buildings?.includes("stonewall") ? { wall: "stone" } : c.buildings?.includes("palisade") ? { wall: "wood" } : {}) });

// Boningen på ruta ti blir spelarens (take) eller ruiner (raze); används när en figur går in i den och när
// spelaren valt efter ett vunnet närstridsanfall mot den (chooseCapture). Ger { state, captured } (captured följer med i händelsen).
export function captureCity(state, seat, ti, choice) {
  const grid = gridOf(state.map);
  const city = state.cities.find(c => grid.index(c.q, c.r) === ti);
  const captured = { cityId: city.id, name: city.name, from: city.owner, choice };
  let next = { ...state };
  // Gustafs önskemål 2026-12-13: resurser som boningen gav till den förra ägarens enheter (utrustning),
  // broar och träfästningar upphör, som om ägaren återkallat dem: de räknar ned och försvinner (settleClaims). Pågående
  // bygge av bro eller träfästning med boningens trä avbryts; byggda enheters anspråk (uses) släpps.
  const mark = v => (v.revoked ? v : { ...v, lost: GEAR_LOSS_ROUNDS, revoked: true });
  let n = 0;
  next.units = state.units.map(u => {
    if (u.owner !== city.owner) return u;
    let out = u;
    if (Object.values(u.gear ?? {}).some(v => v?.city === city.id)) {
      out = { ...out, gear: Object.fromEntries(Object.entries(u.gear).map(([g, v]) => [g, v?.city === city.id ? (n++, mark(v)) : v])) };
    }
    if (u.work && (u.work.fort || u.work.bridge) && u.work.city === city.id) { const { work, ...r } = out; out = r; n++; }
    if (u.uses?.city === city.id) { const { uses, ...r } = out; out = r; }
    return out;
  });
  for (const key of ["forts", "bridges"]) if (state[key]) next[key] = Object.fromEntries(Object.entries(state[key])
    .map(([k, v]) => [k, v?.city === city.id && v.owner === city.owner ? (n++, mark(v)) : v]));
  if (n) captured.revoked = n;
  if (choice === "take") {
    next.cities = state.cities.map(c => (c.id !== city.id ? c : (({ capital, capitalPending, buildClaim: _bc, wallHit: _wh, trades: _tr, saved: _sv, ...rest }) => ({ ...rest, owner: seat, build: null, production: 0, expand: 0 }))(c)));
  } else {
    // Gustafs önskemål 2026-12-13: boningens utvinningar förstörs också (ruiner på rutorna, som när en
    // utvinning bränns). Vilka som hörde till den räknas innan den försvinner.
    const gone = Object.keys(state.improvements ?? {}).map(Number).filter(i => improvementCity(state, i) === city.id);
    if (gone.length) {
      const improvements = { ...state.improvements }, improvedFor = { ...(state.improvedFor ?? {}) }, pillaged = { ...(state.pillaged ?? {}) };
      for (const i of gone) { delete improvements[i]; delete improvedFor[i]; pillaged[i] = 1; }
      Object.assign(next, { improvements, improvedFor, pillaged });
      captured.improvements = gone.length;
    }
    next.cities = state.cities.filter(c => c.id !== city.id);
    next.ruins = { ...(state.ruins ?? {}), [ti]: ruinOf(state, city) };
  }
  // den förra ägarens enheter som hörde hemma där får sätet som ny hemboning (Gustafs beslut 2026-12-06; förut
  // blev de utan hemboning). Finns ingen boning kvar blir de utan (och försvinner när spelaren är ute nedan).
  const capital = next.cities.find(c => c.owner === city.owner && isCapital(next.cities, c));
  next.units = next.units.map(u => (u.home !== city.id || u.owner === seat ? u
    : capital ? { ...u, home: capital.id } : (({ home, ...r }) => r)(u)));
  // har den förra ägaren inga boningar kvar är hen ute: Game over, enheterna försvinner och turerna
  // hoppas över (Gustafs beslut 2026-12-04)
  if (!next.cities.some(c => c.owner === city.owner)) {
    Object.assign(next, eliminate(next, city.owner));
    captured.eliminated = true;
    if (next.winner != null) captured.winner = next.winner;
  }
  return { state: next, captured };
}
// Spelaren är ute: enheterna försvinner, turerna hoppas över, och är bara en spelare kvar har hen vunnit
// och spelet är slut (Gustafs beslut 2026-12-04 och 2026-12-05)
export function eliminate(state, seat) {
  const eliminated = [...new Set([...(state.eliminated ?? []), seat])].sort((a, b) => a - b);
  const next = { ...state, eliminated, units: state.units.filter(u => u.owner !== seat) };
  const left = [...Array(state.settings.players).keys()].filter(s => !eliminated.includes(s));
  if (left.length === 1) next.winner = left[0];
  return next;
}
export const activeSeats = state => [...Array(state.settings.players).keys()].filter(s => !state.eliminated?.includes(s));
// Vunnen närstrid mot en boning (Gustafs beslut 2026-12-04): figuren går in och först då väljer spelaren
// att ta över eller rasera. Tills dess står valet i state.pendingCapture { seat, tile } och spelaren kan
// inte göra något annat (servern nekar andra drag, turen kan inte avslutas).
export function chooseCapture(state, seat, choice) {
  const pc = state.pendingCapture;
  if (!pc || pc.seat !== seat) throw new Error("Det finns ingen boning att ta över");
  if (!CAPTURE_CHOICES.includes(choice)) throw new Error("Välj att ta över eller rasera boningen");
  const { pendingCapture: _done, ...rest } = state;
  const { state: next, captured } = captureCity(rest, seat, pc.tile, choice);
  const { q, r } = gridOf(state.map).coord(pc.tile);
  return { state: next, event: { type: "capture", seat, payload: { at: [q, r], captured } } };
}
