// Ny version när spelet öppnas igen (Gustafs önskemål 2026-12-19): ligger sidan i bakgrunden på mobilen laddas den inte om när man
// växlar tillbaka, och då kör man vidare på en gammal version. Här jämförs sidans version med den som ligger ute, och sidan laddas
// om. Bara direkt när man kommit tillbaka: aldrig om man hunnit trycka på något, har en ruta öppen eller ett drag på gång. Inget i
// partiet går förlorat, eftersom varje drag redan är sparat på servern; adressen (och därmed spelet) är densamma.
export const versionIn = html => /id="version">\s*v?([\d.]+)\s*</.exec(html)?.[1] ?? null;

const MIN_AWAY = 20000, MAX_WAIT = 6000;   // ms borta innan det är värt att kolla; så länge får svaret dröja
const TRIED = "civalite-reload";           // versionen vi redan laddat om för, så att sidan aldrig laddas om i en slinga

// env: { version(), fetchPage(), canReload(), reload(), now(), tried: { get(), set(v) } } – utbytbart i testet
export function makeUpdateCheck(env) {
  let hiddenAt = null, touched = false, running = false;
  return {
    hidden() { hiddenAt ??= env.now(); },
    touch() { touched = true; },
    async visible() {
      const away = hiddenAt == null ? 0 : env.now() - hiddenAt;
      hiddenAt = null;
      if (running || away < MIN_AWAY) return false;
      running = true;
      touched = false;
      const start = env.now();
      try {
        const latest = versionIn(await env.fetchPage());
        if (!latest || latest === env.version() || env.tried.get() === latest) return false;
        if (touched || env.now() - start > MAX_WAIT || !env.canReload()) return false;   // nästa gång i stället
        if (!env.tried.set(latest)) return false;
        env.reload();
        return true;
      } catch { return false; }   // utan nät: fortsätt som vanligt
      finally { running = false; }
    },
  };
}

let leaving = false;   // sidan håller på att laddas om: inga nya rutor ska hinna visas och räknas som sedda
export const isReloading = () => leaving;
const pageVersion = () => versionIn(document.getElementById("version")?.outerHTML ?? "");
const fetchPage = async () => { const r = await fetch("./index.html", { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return r.text(); };
const reloadPage = () => { leaving = true; location.reload(); setTimeout(() => { leaving = false; }, 8000); };

// Spelvyn hämtas först när ett spel öppnas. Har en ny version lagts upp sedan sidan laddades blandas gamla och nya filer, och
// spelet går inte att ladda (fel rättat 2026-12-19). Då laddas sidan om, högst en gång i minuten så att det aldrig blir en slinga.
// load: hämtar spelvyn. env är utbytbart i testet.
const MIXED = "civalite-mixed", MIXED_WAIT = 60000, PAGE_WAIT = 4000;
export async function loadMatching(load, env = {
  version: pageVersion, fetchPage, reload: reloadPage, now: () => Date.now(), wait: PAGE_WAIT,
  last: {
    get: () => { try { return Number(sessionStorage.getItem(MIXED)) || 0; } catch { return 0; } },
    set: v => { try { sessionStorage.setItem(MIXED, String(v)); return true; } catch { return false; } },
  },
}) {
  let timer;
  const late = new Promise(resolve => { timer = setTimeout(resolve, env.wait, null); });
  const [got, latest] = await Promise.all([
    load().then(module => ({ module }), error => ({ error })),
    Promise.race([env.fetchPage().then(versionIn).catch(() => null), late]),   // null: inget nät eller för långsamt, ladda inte om
  ]);
  clearTimeout(timer);
  if (latest && (got.error || latest !== env.version())) {
    if (env.now() - env.last.get() > MIXED_WAIT && env.last.set(env.now())) {
      env.reload();
      return new Promise(() => {});   // sidan är på väg bort: visa varken spel eller fel
    }
    if (got.error) { console.error(got.error); throw new Error("en ny version har just lagts upp. Ladda om sidan om en liten stund."); }
  }
  if (got.error) throw got.error;
  return got.module;
}
export function startUpdateCheck(canReload) {
  const check = makeUpdateCheck({
    version: pageVersion,
    fetchPage,
    canReload,
    reload: reloadPage,
    now: () => Date.now(),
    tried: {
      get: () => { try { return sessionStorage.getItem(TRIED); } catch { return null; } },
      set: v => { try { sessionStorage.setItem(TRIED, v); return true; } catch { return false; } },
    },
  });
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => check.touch(), { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? check.hidden() : check.visible()));
}
