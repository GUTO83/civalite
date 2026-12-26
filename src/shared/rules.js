// Regelversionen, spelets hastighet och andra grundvärden som alla moduler använder.

// Regelversion (Gustafs beslut 2026-12-09): ett spel får versionen när det skapas och behåller den. Regeländringar som
// inte får störa pågående spel gäller bara från en viss version (rulesAtLeast); äldre spel spelar vidare som förut.
// Höj RULES_VERSION, skriv här vad versionen innebär och skydda det nya med rulesAtLeast(state, N). Nytt i en tabell får i stället ett
// fält med versionen: rules (enheter i units.js, byggnader i buildings.js, civilisationernas enheter i civunits.js) eller fromRules (teknologier i techs.js).
//  111: grunden. Alla spel har minst den här versionen, och koden för äldre versioner är borttagen (Gustafs beslut 2026-12-25);
//      vad version 1–111 innebar står i docs/beslut/regelversioner.md
//  112: utrustning, broar och fästningar tar sin resurs från boningen på platsen eller en boning med förbindelse dit, inte bara från
//      hemboningen; en enhet utrustas inom vilken egen gräns som helst (resourceSource i claims.js; Gustafs beslut 2026-12-25)
//  113: krigaren till fots får +50 % mot spjutmän (112: +25 %; bonuses i units.js; Gustafs beslut 2026-12-26)
//  114: långsammare tillväxt: varje ny storlek kostar allt mer mat (growthNeeded), och invånare från den fjärde och uppåt äter 3 mat
//      i stället för 2 (peopleEat i cities.js; Gustafs beslut 2026-12-26)
//  115: en skillnad i styrka märks tydligare i skadan (DAMAGE_POWER i combat.js; Gustafs beslut 2026-12-26)
//  116: det som kräver en teknologi från tidiga antiken är dyrare (costWas i units.js och buildings.js),
//      och skott räknas som före 115 (expectedDamage; Gustafs beslut 2026-12-26)
//  117: en boning håller en enhet färre, men aldrig under 3 (maxUnits i cities.js; Gustafs beslut 2026-12-26)
export const RULES_VERSION = 117;
export const rulesAtLeast = (state, v) => (state?.rulesVersion ?? 1) >= v;
export const SIGHT = 3;   // hur många rutor pjäser och boningar ser åt alla håll
export const UNIT_SIGHT = 2;   // pjäser (Gustafs beslut 2026-12-18); boningar ser fortfarande SIGHT
export const PLAYER_COLORS = ["#d8453d", "#3a7bd5", "#e9b824", "#8e5cc9", "#2fa36b", "#e27b2e"];

// Spelets hastighet, vald när spelet skapas. factor multipliceras med det som driver spelet
// framåt (än så länge produktionen; senare t.ex. forskning). available: går att välja nu.
export const GAME_SPEEDS = {
  slow: { name: "Långsam", factor: 0.6, available: false },
  medium: { name: "Medel", factor: 1, available: true },
  fast: { name: "Snabb", factor: 1.4, available: false },
};
export const DEFAULT_SPEED = "medium";
export const speedFactor = settings => GAME_SPEEDS[settings?.speed ?? DEFAULT_SPEED]?.factor ?? 1;
// Avrundar till en decimal, så att faktorer som 0,6 inte ger långa decimaler i förrådet
export const round1 = x => Math.round(x * 10) / 10;

// bots: platserna som datorn spelar (state.bots, Gustafs beslut 2026-12-25; bot.js). Reglerna är desamma för dem, så ingen ny regelversion
export const isBot = (state, seat) => !!state?.bots?.includes(seat);
