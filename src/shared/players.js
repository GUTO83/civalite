// Spelarnas namn i lobbyn (samma regel på servern och i webbläsaren)
export const PLAYER_NAME_MAX = 20;

// Rensar ett namn som spelaren skrivit: inga styrtecken, enkla mellanslag, högst PLAYER_NAME_MAX tecken
export function cleanPlayerName(name) {
  return [...String(name ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").replace(/\s+/g, " ").trim()]
    .slice(0, PLAYER_NAME_MAX).join("").trim();
}

// Natten räknas inte i tiden för ett drag (Gustafs beslut 2026-12-13): 00–06 svensk tid.
export const NIGHT_HOURS = [0, 6];
const TZ = "Europe/Stockholm";
// Svensk lokal tid (år, månad 1–12, dag, timme) → tidpunkt i ms; tar hänsyn till sommartid
function stockholmToUtc(y, m, d, h) {
  const guess = Date.UTC(y, m - 1, d, h);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23",
    year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(guess).map(x => [x.type, +x.value]));
  const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - guess;
  return guess - offset;
}
// Sekunder mellan två tidpunkter (ms) utan nattens timmar
export function awakeSeconds(start, end) {
  if (!(end > start)) return 0;
  const [from, to] = NIGHT_HOURS;
  const local = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(start).split("-").map(Number);   // ÅÅÅÅ-MM-DD
  let night = 0;
  for (let day = Date.UTC(local[0], local[1] - 1, local[2]); ; day += 86400000) {
    const dt = new Date(day), y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    const n0 = stockholmToUtc(y, m, d, from), n1 = stockholmToUtc(y, m, d, to);
    if (n0 >= end) break;
    night += Math.max(0, Math.min(end, n1) - Math.max(start, n0));
  }
  return Math.round((end - start - night) / 1000);
}

// Snittid per drag som text (Gustafs önskemål 2026-12-13): i timmar, men i dygn när den är över ett dygn
export function formatTurnTime(seconds) {
  const hours = seconds / 3600;
  const [value, unit] = hours > 24 ? [hours / 24, "dygn"] : [hours, "timmar"];
  return `${value.toFixed(1).replace(".", ",")} ${unit}`;
}

// Speltempo (Gustafs önskemål 2026-12-13): väljs när spelet skapas och visar hur snabbt dragen väntas komma.
// desc = texten under valet i Nytt spel; newcomer = rutan för den som går med utan snitt per drag (Gustafs önskemål 2026-12-14); max = högsta snittid per drag (sekunder) som passar; den som går med i ett spel där ens snitt inte passar får en varning.
export const GAME_TEMPOS = {
  alert: { name: "Var på tå", text: "snitt per drag högst 1 timme", max: 3600,
    desc: "Du väntas göra ditt drag snabbt så andra inte behöver vänta länge",
    newcomer: "Det här spelet har speltempo ”Var på tå”. Du förväntas göra ditt drag snabbt, på upp till en timma. Du har ingen genomsnittstid än. Notera att du kan bli kickad av värden i spelarlobbyn för detta." },
  soon: { name: "Så snart du kan", text: "snitt per drag 1 timme till 1 dygn", max: 86400,
    desc: "Du väntas göra ditt drag så snart du har möjlighet men max ett dygn",
    newcomer: "Det här spelet har speltempo ”Så snart du kan”. Du förväntas göra ditt drag så snart du har möjlighet, men inom högst ett dygn. Du har ingen genomsnittstid än. Notera att du kan bli kickad av värden i spelarlobbyn för detta. Om speltempot inte är i linje med dina förväntningar så ta ingen plats i spelarlobbyn." },
  week: { name: "Om en dag eller två", text: "snitt per drag över 1 dygn", max: Infinity,
    desc: "Lugnaste tempot, ingen särskild förväntan",
    newcomer: "För kännedom så är detta ett långsamt spel. Du har ingen genomsnittstid än. Om detta inte är i linje med dina förväntningar så ta ingen plats i spelarlobbyn." },
};
export const DEFAULT_TEMPO = "soon";

// Vilket tempo en snittid hör till
export const tempoOf = seconds => Object.keys(GAME_TEMPOS).find(t => seconds <= GAME_TEMPOS[t].max);

// Passar kontots snittid ({ seconds } eller null) spelets tempo? Utan snitt, eller spel utan tempo: passar alltid.
export const tempoFits = (tempo, turnTime) => !GAME_TEMPOS[tempo] || !turnTime || tempoOf(turnTime.seconds) === tempo;
