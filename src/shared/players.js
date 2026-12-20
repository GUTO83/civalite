// Spelarnas namn i lobbyn (samma regel på servern och i webbläsaren)
export const PLAYER_NAME_MAX = 20;

// Rensar ett namn som spelaren skrivit: inga styrtecken, enkla mellanslag, högst PLAYER_NAME_MAX tecken
export function cleanPlayerName(name) {
  return [...String(name ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").replace(/\s+/g, " ").trim()]
    .slice(0, PLAYER_NAME_MAX).join("").trim();
}

// Natten räknas inte i tiden för ett drag (Gustafs beslut 2026-12-13): 22–07 svensk tid (2026-12-18; förut 00–06).
// Börjar natten senare på dygnet än den slutar går den över midnatt.
export const NIGHT_HOURS = [22, 7];
const TZ = "Europe/Stockholm";
const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23",
  year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
// Svensk lokal tid (år, månad 1–12, dag, timme) → tidpunkt i ms; tar hänsyn till sommartid
function stockholmToUtc(y, m, d, h) {
  const guess = Date.UTC(y, m - 1, d, h);
  const parts = Object.fromEntries(CLOCK.formatToParts(guess).map(x => [x.type, +x.value]));
  const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - guess;
  return guess - offset;
}
// Sekunder mellan två tidpunkter (ms) utan nattens timmar
export function awakeSeconds(start, end) {
  if (!(end > start)) return 0;
  const [from, to] = NIGHT_HOURS;
  const local = DAY.format(start).split("-").map(Number);   // ÅÅÅÅ-MM-DD
  let night = 0;
  // börjar dagen före, vars natt kan sträcka sig in i dagen
  for (let day = Date.UTC(local[0], local[1] - 1, local[2] - 1); ; day += 86400000) {
    const dt = new Date(day), y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    const n0 = stockholmToUtc(y, m, d, from), n1 = stockholmToUtc(y, m, d + (to <= from ? 1 : 0), to);
    if (n0 >= end) break;
    night += Math.max(0, Math.min(end, n1) - Math.max(start, n0));
  }
  return Math.round((end - start - night) / 1000);
}

// Tiden för ett drag i snitten (Gustafs beslut 2026-12-18): utan natten, men i LAN party räknas all tid. Null = draget gjordes
// helt på natten och hoppas över, så att det inte drar ned snittet.
/** @param {string|null|undefined} tempo @param {number} start @param {number} end @returns {number|null} */
export function turnSeconds(tempo, start, end) {
  const all = Math.max(0, Math.round((end - start) / 1000));
  if (tempo === "lan") return all;
  const awake = awakeSeconds(start, end);
  return awake === 0 && all > 0 ? null : awake;
}

// Snittid per drag som text (Gustafs önskemål 2026-12-13): i timmar, men i dygn när den är över ett dygn
export function formatTurnTime(seconds) {
  const hours = seconds / 3600;
  const [value, unit] = hours > 24 ? [hours / 24, "dygn"] : [hours, "timmar"];
  return `${value.toFixed(1).replace(".", ",")} ${unit}`;
}

// Kort snittid på civilisationens knapp (Gustafs önskemål 2026-12-18): minuter, från en timme timmar, från ett dygn dagar
export function shortTurnTime(seconds) {
  const num = x => (x < 10 ? x.toFixed(1).replace(/\.0$/, "").replace(".", ",") : String(Math.round(x)));
  if (Math.round(seconds / 60) < 60) return `${Math.max(1, Math.round(seconds / 60))}m`;
  if (Math.round(seconds / 3600) < 24) return `${num(seconds / 3600)}h`;
  return `${num(seconds / 86400)}d`;
}
// Snittet i ett spel: loggade drag (sekunder utan natten) och den tur som pågår (running, null = ingen). Den pågående räknas
// bara när den höjer snittet, så att det syns att någon dröjer även innan draget är gjort (Claudes val 2026-12-18).
/** @param {number} total @param {number} count @param {number|null} [running] */
export function gameTurnTime(total, count, running = null) {
  const done = count ? total / count : null;
  const withRunning = running == null ? null : (total + running) / (count + 1);
  const avg = done == null ? withRunning : Math.max(done, withRunning ?? 0);
  return avg == null ? null : { seconds: Math.round(avg), count };
}

// Speltempo, i texterna "förväntat turtempo" så att det inte blandas ihop med spelets hastighet (Gustafs önskemål 2026-12-18): väljs när spelet skapas och visar hur snabbt dragen väntas komma.
// desc = texten under valet i Nytt spel; newcomer = rutan för den som går med utan snitt per drag (Gustafs önskemål 2026-12-14); max = högsta snittid per drag (sekunder) som passar; den som går med i ett spel och har längre snitt än så får en varning.
// always = rutan som visas för alla som går med, oavsett snitt (LAN party, Gustafs önskemål 2026-12-18; utan max)
export const GAME_TEMPOS = {
  lan: { name: "LAN party", text: "alla sitter vid sina skärmar",
    desc: "Alla förväntas sitta vid sina skärmar och göra sina drag direkt",
    always: "Det här spelet är ett LAN party. Alla spelare förväntas sitta vid sina skärmar under hela spelet och göra sina drag direkt. Om det inte är i linje med dina förväntningar – ta ingen plats i spelarlobbyn." },
  // Gustafs önskemål 2026-12-20: Var på tå högst 2 timmar, Så snart du kan minst 3 drag om dagen (snitt cirka 5 timmar), Ses imorgon ett drag om dagen
  alert: { name: "Var på tå", text: "ett drag minst varannan timme", max: 7200,
    desc: "Du väntas göra ditt drag åtminstone varannan timme så att andra inte behöver vänta länge",
    newcomer: "Det här spelet har förväntat turtempo ”Var på tå”. Du förväntas göra ditt drag åtminstone varannan timme. Du har ingen genomsnittstid för det här turtempot än. Notera att du kan bli kickad av värden i spelarlobbyn för detta." },
  soon: { name: "Så snart du kan", text: "minst 3 drag om dagen, snitt cirka 5 timmar", max: 18000,
    desc: "Du väntas göra minst 3 drag om dagen, i snitt ett drag på cirka 5 timmar",
    newcomer: "Det här spelet har förväntat turtempo ”Så snart du kan”. Du förväntas göra minst 3 drag om dagen, i snitt ett drag på cirka 5 timmar. Du har ingen genomsnittstid för det här turtempot än. Notera att du kan bli kickad av värden i spelarlobbyn för detta. Om turtempot inte är i linje med dina förväntningar så ta ingen plats i spelarlobbyn." },
  week: { name: "Ses imorgon", text: "ett drag om dagen", max: 86400,
    desc: "Lugnaste tempot: du väntas göra ett drag om dagen",
    newcomer: "Det här spelet har förväntat turtempo ”Ses imorgon”. Du förväntas göra ett drag om dagen. Notera att du kan bli kickad av värden i spelarlobbyn för detta. Du har ingen genomsnittstid för det här turtempot än. Om detta inte är i linje med dina förväntningar så ta ingen plats i spelarlobbyn." },
};
export const DEFAULT_TEMPO = "soon";

// Håller kontots snittid i spel med samma tempo ({ seconds } eller null) det tempot väntar sig? Utan snitt, eller spel utan
// tempo: ja. Snabbare än tempot räknas som att det passar (Gustafs beslut 2026-12-18).
export const tempoFits = (tempo, turnTime) => !turnTime || !(turnTime.seconds > GAME_TEMPOS[tempo]?.max);

// Ett spelarkontos spel och snittid per drag, totalt och per speltempo (Gustafs önskemål 2026-12-18).
// log = raderna i turloggen { game_code, tempo, started_at, ended_at }; games = startade spel som finns kvar { code, tempo }.
// Ger { total: { games, turnTime }, tempos: [{ tempo, games, turnTime }] }. Äldre spel där tempot inte är känt räknas inte alls
// (Gustafs önskemål 2026-12-18).
/** @param {any[]} log @param {any[]} [games] */
export function playerStats(log, games = []) {
  const tempoOfGame = new Map();
  for (const r of log) if (tempoOfGame.get(r.game_code) == null) tempoOfGame.set(r.game_code, r.tempo ?? null);
  for (const g of games) tempoOfGame.set(g.code, g.tempo ?? tempoOfGame.get(g.code) ?? null);
  const sum = (codes, rows) => {
    const times = rows.map(r => turnSeconds(tempoOfGame.get(r.game_code), Date.parse(r.started_at), Date.parse(r.ended_at))).filter(s => s != null);
    const seconds = times.reduce((a, s) => a + s, 0);
    return { games: codes.length, turnTime: times.length ? { seconds: Math.round(seconds / times.length), count: times.length } : null };
  };
  const all = [...tempoOfGame.keys()].filter(c => GAME_TEMPOS[tempoOfGame.get(c)]);
  return {
    total: sum(all, log.filter(r => all.includes(r.game_code))),
    tempos: Object.keys(GAME_TEMPOS).map(tempo => {
      const codes = all.filter(c => tempoOfGame.get(c) === tempo);
      return { tempo, ...sum(codes, log.filter(r => codes.includes(r.game_code))) };
    }).filter(t => t.games),
  };
}

// Vad en spelare redan fått visat i ett spel (Gustafs önskemål 2026-12-19): { techs: [...], diplomacy: id, replay: id }. Sparas på
// servern (game_players.seen), så att samma rutor inte visas igen på en annan enhet. Slår ihop två sådana; okänt innehåll tas bort.
/** @param {any} a @param {any} b @returns {any} */
export function mergeSeen(a, b) {
  const ids = key => Math.max(0, ...[a?.[key], b?.[key]].map(Number).filter(Number.isSafeInteger));
  const techs = [a?.techs, b?.techs].filter(Array.isArray).flat().filter(t => typeof t === "string" && t.length <= 40);
  const out = {};
  if (Array.isArray(a?.techs) || Array.isArray(b?.techs)) out.techs = [...new Set(techs)].slice(0, 300);
  for (const key of ["diplomacy", "replay"]) if (ids(key)) out[key] = ids(key);
  return out;
}
