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
export function startUpdateCheck(canReload) {
  const check = makeUpdateCheck({
    version: () => versionIn(document.getElementById("version")?.outerHTML ?? ""),
    fetchPage: async () => { const r = await fetch("./index.html", { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return r.text(); },
    canReload,
    reload: () => { leaving = true; location.reload(); setTimeout(() => { leaving = false; }, 8000); },
    now: () => Date.now(),
    tried: {
      get: () => { try { return sessionStorage.getItem(TRIED); } catch { return null; } },
      set: v => { try { sessionStorage.setItem(TRIED, v); return true; } catch { return false; } },
    },
  });
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => check.touch(), { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? check.hidden() : check.visible()));
}
