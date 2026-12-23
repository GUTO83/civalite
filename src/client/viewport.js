// iPhone: när telefonen vridits på tvären och tillbaka slutade boningens fönster svara på tryck (Gustafs felrapport 2026-12-23).
// På höjden börjar sidan under statusraden, på tvären går den ända ut i kanterna. Trolig orsak (omräkningen hjälpte på hans iPhone): Safari
// ritar rätt efteråt men läser av trycken efter det gamla läget. Här tvingas skärmens mått och alla rutors läge att räknas om.
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// Räknar om allt: visningsytan (viewport-fit av och på), sidans rullning och rutornas läge. Det man rullat till i en ruta står kvar.
export function refreshViewport() {
  if (document.activeElement?.matches?.("input, textarea, select")) return;   // skriver man något får tangentbordet vara
  const meta = document.querySelector("meta[name=viewport]"), content = meta?.content;
  const layout = () => {
    const scrolled = [...document.querySelectorAll("body *")].filter(e => e.scrollTop || e.scrollLeft).map(e => [e, e.scrollTop, e.scrollLeft]);
    document.body.style.display = "none";
    void document.body.offsetHeight;   // tvingar fram en ny layout
    document.body.style.display = "";
    for (const [e, top, left] of scrolled) { e.scrollTop = top; e.scrollLeft = left; }
    scrollTo(0, 0);
  };
  if (!content?.includes("viewport-fit=cover")) return layout();
  meta.content = content.replace("viewport-fit=cover", "viewport-fit=auto");
  requestAnimationFrame(() => { meta.content = content; requestAnimationFrame(layout); });
}

export function watchRotation() {
  if (!isIOS()) return;
  let timer = null;
  // när vridningen är klar (animationen tar ungefär en halv sekund)
  matchMedia("(orientation: portrait)").addEventListener("change", () => { clearTimeout(timer); timer = setTimeout(refreshViewport, 700); });
}
