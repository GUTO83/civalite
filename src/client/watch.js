// Rundor kvar som ett runt fickur med siffran i tavlan; streck när inget går framåt (Gustafs beslut
// 2026-12-03). Används i forsknings- och boningsfönstret (stil: .cw-watch i index.html).
export function watch(n, none = "går inte framåt") {
  const w = document.createElement("span");
  w.className = "cw-watch";
  w.setAttribute("aria-label", n == null ? none : n === 1 ? "klar när din nästa tur börjar" : `klar om ${n} rundor`);
  w.title = w.getAttribute("aria-label");
  w.innerHTML = `<svg viewBox="0 0 40 46" aria-hidden="true">
    <circle cx="20" cy="4.5" r="3" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="17" y="7" width="6" height="5" rx="1.5" fill="currentColor"/>
    <circle cx="20" cy="28" r="16.5" fill="none" stroke="currentColor" stroke-width="2.5"/>
    <circle cx="20" cy="28" r="13.5" class="face"/></svg>`;
  const b = document.createElement("b");
  b.textContent = n == null ? "–" : String(n);
  w.append(b);
  return w;
}
