// Översikten över alla relationer (Gustafs önskemål 2026-12-25): civilisationerna i en ring med dig längst ner, och en streckad linje
// med smiley mellan dem som har mött varandra. Den man inte har mött är en tom plats. Ett tryck på en civilisation lyfter fram dess linjer.
// places: [{ seat, name, player, flag, color, you?, out? } | { seat, empty: true }], du först. pairs: [{ a, b, relation }].
const W = 360, CX = W / 2, CY = 194, R = 122, NODE = 25, FACE = 25;
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function relationsRing({ places, pairs, focus = null, moodFace, moodColor }) {
  const n = places.length;
  const spots = new Map(places.map((p, k) => { const v = Math.PI / 2 + k * 2 * Math.PI / n; return [p.seat, { x: CX + R * Math.cos(v), y: CY + R * Math.sin(v), k }]; }));
  const ys = [...spots.values()].map(s => s.y), top = Math.min(...ys) - NODE - 42, bottom = Math.max(...ys) + NODE + 42;
  const faces = [];   // ovanpå alla linjer
  const lines = pairs.map(({ a, b, relation }) => {
    const p = spots.get(a), q = spots.get(b);
    // linjer genom mitten skulle få smileysarna på samma ställe: de flyttas mot var sin ände
    const across = n > 2 && Math.abs(p.k - q.k) * 2 === n;
    const from = across && n === 6 && p.k % 2 ? q : p, to = from === p ? q : p, t = across ? 0.38 : 0.5;
    const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t;
    faces.push(`<g class="rr-pair" data-a="${a}" data-b="${b}"><svg x="${x - FACE / 2}" y="${y - FACE / 2}" width="${FACE}" height="${FACE}">${moodFace(relation)}</svg></g>`);
    return `<g class="rr-pair" data-a="${a}" data-b="${b}"><line class="rr-edge" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/><line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${moodColor(relation)}"/></g>`;
  });
  const nodes = places.map(p => {
    const { x, y } = spots.get(p.seat);
    if (p.empty) return `<g class="rr-empty"><circle cx="${x}" cy="${y}" r="${NODE}"/></g>`;
    const above = y < CY - 5, ty = above ? y - NODE - 25 : y + NODE + 21, tx = x + Math.sign(Math.round(x - CX)) * 11;   // namnen utåt, så att linjerna inte går genom dem
    return `<g class="rr-node${p.out ? " out" : ""}" data-seat="${p.seat}" role="button" tabindex="0" aria-label="${esc(p.name)}">
      <circle class="rr-glow" cx="${x}" cy="${y}" r="${NODE + 5}"/><circle cx="${x}" cy="${y}" r="${NODE}" fill="${p.color}"/>
      <svg x="${x - NODE + 3}" y="${y - NODE + 3}" width="${2 * NODE - 6}" height="${2 * NODE - 6}" viewBox="0 0 24 24"><g clip-path="url(#rr-round)">${p.flag ?? ""}</g></svg>
      <text x="${tx}" y="${ty}">${esc(short(p.name, 15))}</text><text class="rr-player" x="${tx}" y="${ty + 15}">${esc(p.you ? "du" : short(p.player ?? "", 15))}</text></g>`;
  });
  const box = Object.assign(document.createElement("div"), { className: "rr" });
  box.innerHTML = `<svg class="rr-map" viewBox="0 ${top} ${W} ${bottom - top}"><defs><clipPath id="rr-round"><circle cx="12" cy="12" r="12"/></clipPath></defs>${lines.join("")}${faces.join("")}${nodes.join("")}</svg>`;
  const show = seat => {
    focus = seat;
    box.classList.toggle("focused", seat != null);
    for (const g of box.querySelectorAll(".rr-pair")) {
      const on = seat != null && (Number(g.dataset.a) === seat || Number(g.dataset.b) === seat);
      g.classList.toggle("on", on);
    }
    for (const g of box.querySelectorAll(".rr-node")) g.classList.toggle("on", Number(g.dataset.seat) === seat);
  };
  box.addEventListener("click", e => { const g = e.target.closest(".rr-node"); const s = g ? Number(g.dataset.seat) : null; show(s === focus ? null : s); });
  box.addEventListener("keydown", e => { const g = e.target.closest(".rr-node"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const s = Number(g.dataset.seat); show(s === focus ? null : s); } });
  show(focus);
  return box;
}
