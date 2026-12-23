// Handelsöversikten (Gustafs önskemål 2026-12-23), steg 1: en förenklad karta över hela skärmen med spelarens boningar. Skylten visar boningens resurser som i
// fliken Resurser: lediga/alla, rött när inget är ledigt. Tryck på en boning öppnar dess flik Handel. Öppnas med knappen under forskningen.
// Bara i spel med handel (regelversion 94). Steg 2: handelsvägarna ritade på kartan.
import { cityResourceBalance } from "../shared/game.js";
import { resourceInfo } from "../shared/resources.js";
import { gridOf } from "../shared/grid.js";
import { RESOURCE_ICONS } from "./resourceicons.js";

const el = (tag, cls = "", text = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
// Dova färger, så att skyltarna syns tydligt ovanpå
const GROUND = { water: "#1b3f5a", coast: "#275a78", lake: "#33708c", mountain: "#55585c", ice: "#8d9aa0", hill: "#5b5b50", tundra: "#66705c", forest: "#2f5136", desert: "#80714a", field: "#4a6b3c" };
const CELL = 52, ROW = 28;   // en resurs på skylten, i px

/**
 * @param {HTMLElement} root
 * @param {object} o  { world (map, units, cities, rulesVersion, links), techs, seat, color, onCity(id), onClose }
 */
export function renderTradeWindow(root, o) {
  const { world, techs } = o, own = world.cities.filter(c => c.owner === o.seat);
  const box = el("div", "cw-box tw-box"), head = el("div", "tw-head"), title = el("div", "cw-title"), close = el("button", "cw-close", "×");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Handel");
  title.append(el("h2", "", "Handel"));
  close.type = "button";
  close.setAttribute("aria-label", "Stäng");
  close.addEventListener("click", o.onClose);
  head.append(title, close);
  // kartan går ut i kanterna; skyltarna hålls innanför kamerautskärningen (fönstrets padding) och under rubriken
  const css = getComputedStyle(root), side = k => parseFloat(css[`padding${k}`]) || 0;
  box.append(mapPart(root.clientWidth || innerWidth, root.clientHeight || innerHeight, { t: side("Top") + 62, r: side("Right") + 6, b: side("Bottom") + 8, l: side("Left") + 6 }), head);
  root.replaceChildren(box);

  function mapPart(width, H, edge) {
    // boningarnas läge på den riktiga kartan; runt jorden: det varv som ligger närmast den första
    const grid = gridOf(world.map), wrap = grid.wrapWidth || 0, first = grid.pos(own[0].q, own[0].r);
    const at = new Map(own.map(c => { const p = grid.pos(c.q, c.r); return [c.id, { x: p.x + (wrap ? wrap * Math.round((first.x - p.x) / wrap) : 0), z: p.z }]; }));
    const xs = [...at.values()].map(p => p.x), zs = [...at.values()].map(p => p.z), mid = a => (Math.max(...a) + Math.min(...a)) / 2, span = a => Math.max(0.1, Math.max(...a) - Math.min(...a));
    const scale = Math.max(5, Math.min(64, (width - edge.l - edge.r - 130) / span(xs), (H - edge.t - edge.b - 130) / span(zs)));
    const X = x => (width + edge.l - edge.r) / 2 + (x - mid(xs)) * scale, top = (H + edge.t - edge.b) / 2 - 35;   // skyltarna hänger under
    // den kända kartan ska fylla skärmen: är det tomt nedtill men mer karta upptill (eller tvärtom) flyttas utsnittet dit, så långt
    // boningarna fortfarande får plats
    const known = world.map.terrain.flatMap((t, i) => { if (t == null) return []; const c = grid.coord(i); return [grid.pos(c.q, c.r).z]; });
    const low = top + (Math.min(...known) - mid(zs) - 1) * scale, high = top + (Math.max(...known) - mid(zs) + 1) * scale, half = span(zs) / 2 * scale;
    const shift = high < H && low < 0 ? Math.min(H - high, -low, H - edge.b - 110 - (top + half)) : low > 0 && high > H ? -Math.min(low, high - H, top - half - edge.t - 12) : 0;
    const Y = z => top + (shift > 0 === high < H ? shift : 0) + (z - mid(zs)) * scale;
    const hex = [0, 1, 2, 3, 4, 5].map(k => [Math.sin(k * Math.PI / 3) * scale * 1.01, -Math.cos(k * Math.PI / 3) * scale * 1.01]);
    const land = new Set(own.flatMap(c => c.territory ?? [])), svg = [];
    for (let i = 0; i < grid.count; i++) {
      const t = world.map.terrain[i];
      if (t == null) continue;   // outforskat
      const c = grid.coord(i), p = grid.pos(c.q, c.r);
      for (const off of wrap ? [-wrap, 0, wrap] : [0]) {
        const x = X(p.x + off), y = Y(p.z);
        if (x < -scale || x > width + scale || y < -scale || y > H + scale) continue;
        const points = hex.map(([a, b]) => `${(x + a).toFixed(1)},${(y + b).toFixed(1)}`).join(" ");
        svg.push(`<polygon points="${points}" fill="${GROUND[t] ?? "#4a5a50"}"/>`, ...(land.has(i) ? [`<polygon points="${points}" fill="${o.color}" opacity=".22"/>`] : []));
      }
    }
    // skyltarna: under boningen, men de skjuts isär så att de inte täcker varandra eller någon boning
    const plates = own.map(c => {
      const stock = Object.entries(cityResourceBalance(world, c, techs)).filter(([, b]) => b.total > 0), cols = stock.length === 4 ? 2 : Math.min(3, stock.length);
      const w = Math.max(c.name.length * 8.6 + 24, cols * CELL + 12), h = 30 + (cols ? Math.ceil(stock.length / cols) * ROW + 4 : 0), p = at.get(c.id);
      return { c, stock, cols, w, h, tx: X(p.x), ty: Y(p.z) + 13 + h / 2 };
    });
    const items = [...plates, ...own.map(c => ({ dot: true, w: 20, h: 20, tx: X(at.get(c.id).x), ty: Y(at.get(c.id).z) }))];
    for (const t of items) { t.x = t.tx; t.y = t.ty; }
    for (let round = 0; round < 500; round++) {
      if (round < 300) for (const t of plates) { t.x += (t.tx - t.x) * 0.04; t.y += (t.ty - t.y) * 0.04; }
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j], ox = (a.w + b.w) / 2 + 5 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 4 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0 || a.dot) continue;
        const share = b.dot ? 1 : 0.5;   // boningen står still
        if (ox < oy) { const s = a.x < b.x || (a.x === b.x && i % 2) ? -1 : 1; a.x += s * ox * share; b.x -= s * ox * (1 - share); }
        else { const s = a.y < b.y ? -1 : 1; a.y += s * oy * share; b.y -= s * oy * (1 - share); }
      }
      for (const t of plates) { t.x = Math.max(t.w / 2 + edge.l, Math.min(width - t.w / 2 - edge.r, t.x)); t.y = Math.max(t.h / 2 + edge.t, Math.min(H - t.h / 2 - edge.b, t.y)); }
    }
    for (const t of plates) {
      const p = at.get(t.c.id), x = X(p.x).toFixed(1), y = Y(p.z).toFixed(1);
      if (Math.hypot(t.x - t.tx, t.y - t.ty) > 14) svg.push(`<path d="M${x} ${y}L${t.x.toFixed(1)} ${t.y.toFixed(1)}" class="tw-lead"/>`);
    }
    for (const c of own) svg.push(`<circle cx="${X(at.get(c.id).x).toFixed(1)}" cy="${Y(at.get(c.id).z).toFixed(1)}" r="7" fill="${o.color}" stroke="#fff" stroke-width="2"/>`);
    const map = el("div", "tw-map");
    map.innerHTML = `<svg viewBox="0 0 ${width} ${H}" width="100%" height="${H}" aria-hidden="true">${svg.join("")}</svg>`;
    for (const t of plates) {
      const b = el("button", "tw-plate"), res = el("span", "tw-res");
      b.type = "button";
      b.title = `Handla från ${t.c.name}`;
      b.style.cssText = `left:${(100 * t.x / width).toFixed(2)}%;top:${t.y.toFixed(1)}px;width:${t.w}px;height:${t.h}px`;
      if (t.cols) res.style.width = `${t.cols * CELL}px`;
      for (const [r, x] of t.stock) {
        const s = el("span"), pic = el("span", "cw-claim-icon");
        pic.innerHTML = RESOURCE_ICONS[r] ?? "";
        s.append(pic, el("b", x.free ? "cw-res-free" : "cw-res-full", `${x.free}/${x.total}`));
        s.title = `${resourceInfo(r)?.name ?? r}: ${x.free} av ${x.total} lediga`;
        res.append(s);
      }
      b.append(el("span", "", t.c.name), ...(t.stock.length ? [res] : []));
      b.addEventListener("click", () => o.onCity(t.c.id));
      map.append(b);
    }
    return map;
  }
}
