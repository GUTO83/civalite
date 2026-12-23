// Handelsöversikten (Gustafs önskemål 2026-12-23), steg 1: en förenklad karta över hela skärmen med spelarens boningar. Skylten visar boningens resurser som i
// fliken Resurser: lediga/alla, rött när inget är ledigt. Tryck på en boning öppnar dess flik Handel. Öppnas med knappen under forskningen.
// Bara i spel med handel (regelversion 94). Steg 2: en streckad linje per handel mellan två boningar, med resurserna på linjen och en pil i
// den riktning de går; strecken rör sig åt samma håll. Rött: står still. Blekt: på väg (första rundan).
// Dra flyttar kartan; nyp, hjul eller styrplatta zoomar.
import { cityTrades, cityResourceBalance } from "../shared/game.js";
import { resourceInfo } from "../shared/resources.js";
import { gridOf } from "../shared/grid.js";
import { RESOURCE_ICONS } from "./resourceicons.js";

const el = (tag, cls = "", text = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
// Dova färger, så att skyltarna syns tydligt ovanpå
const GROUND = { water: "#1b3f5a", coast: "#275a78", lake: "#33708c", mountain: "#55585c", ice: "#8d9aa0", hill: "#5b5b50", tundra: "#66705c", forest: "#2f5136", desert: "#80714a", field: "#4a6b3c" };
const CELL = 52, ROW = 28;   // en resurs på skylten, i px

// Handeln samlad per avsändare och mottagare: { from, to, goods: [{ resource, n, state }], state }; state "on" | "new" | "stuck"
function tradeLines(world, own, techs) {
  const out = new Map();
  for (const c of own) for (const t of cityTrades(world, c, techs)) {
    if (t.from !== c.id || !own.some(d => d.id === t.to)) continue;
    const state = !t.taken ? "stuck" : t.pending ? "new" : "on", k = `${t.from}>${t.to}`, line = out.get(k) ?? { from: t.from, to: t.to, goods: [] };
    const same = line.goods.find(g => g.resource === t.resource && g.state === state);
    if (same) same.n++; else line.goods.push({ resource: t.resource, n: 1, state });
    out.set(k, line);
  }
  return [...out.values()].map(l => ({ ...l, state: ["on", "new", "stuck"].find(x => l.goods.some(g => g.state === x)) }));
}

// Kameran: flyttningen i px och zoomen (1 = alla boningar får plats). Fingrarna följs på fönstret självt, som finns kvar när innehållet ritas om.
let cam = { x: 0, y: 0, zoom: 1 }, last = null, geo = null;
export const resetTradeView = () => { cam = { x: 0, y: 0, zoom: 1 }; };
const fingers = new Map();
let moved = 0, waiting = false;
const applyCam = root => { const layer = root.querySelector(".tw-layer"); if (layer) layer.style.transform = `translate(${cam.x}px, ${cam.y}px)`; };
const limit = () => {   // boningarna får inte dras helt ur bild
  if (!geo) return;
  const mx = geo.halfX * cam.zoom + geo.width / 2 - 60, my = geo.halfY * cam.zoom + geo.height / 2 - 90;
  cam.x = Math.max(-mx, Math.min(mx, cam.x)); cam.y = Math.max(-my, Math.min(my, cam.y));
};
function zoomBy(root, factor, px, py) {
  const next = Math.max(0.6, Math.min(5, cam.zoom * factor)), k = next / cam.zoom;
  if (!geo || k === 1) return;
  cam = { zoom: next, x: px - geo.cx - (px - geo.cx - cam.x) * k, y: py - geo.cy - (py - geo.cy - cam.y) * k };
  limit();
  if (waiting) return;
  waiting = true;   // rita om högst en gång per bildruta
  requestAnimationFrame(() => { waiting = false; if (last && !root.hidden) renderTradeWindow(root, last); });
}
function follow(root) {
  if (root.dataset.follow) return;
  root.dataset.follow = "1";
  const middle = () => { const p = [...fingers.values()]; return { x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length, apart: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }; };
  root.addEventListener("pointerdown", e => { if (e.isPrimary) { fingers.clear(); moved = 0; } if (fingers.size < 2) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  root.addEventListener("pointermove", e => {
    if (!fingers.has(e.pointerId)) return;
    const was = middle();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = middle();
    moved += Math.hypot(now.x - was.x, now.y - was.y) + Math.abs(now.apart - was.apart);
    if (moved < 8) return;   // ett tryck, inte ett drag
    try { root.setPointerCapture(e.pointerId); } catch {}
    cam.x += now.x - was.x; cam.y += now.y - was.y;
    limit();
    applyCam(root);
    if (was.apart > 10 && now.apart > 10) zoomBy(root, now.apart / was.apart, now.x, now.y);
  });
  for (const type of ["pointerup", "pointercancel"]) root.addEventListener(type, e => fingers.delete(e.pointerId));
  root.addEventListener("click", e => { if (moved >= 8) { e.stopPropagation(); e.preventDefault(); } moved = 0; }, true);   // ett drag som slutar på en skylt öppnar den inte
  root.addEventListener("wheel", e => { e.preventDefault(); zoomBy(root, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.clientX, e.clientY); }, { passive: false });
}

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
  last = o;
  follow(root);
  applyCam(root);

  function mapPart(width, H, edge) {
    // boningarnas läge på den riktiga kartan; runt jorden: det varv som ligger närmast den första
    const grid = gridOf(world.map), wrap = grid.wrapWidth || 0, first = grid.pos(own[0].q, own[0].r);
    const at = new Map(own.map(c => { const p = grid.pos(c.q, c.r); return [c.id, { x: p.x + (wrap ? wrap * Math.round((first.x - p.x) / wrap) : 0), z: p.z }]; }));
    const xs = [...at.values()].map(p => p.x), zs = [...at.values()].map(p => p.z), mid = a => (Math.max(...a) + Math.min(...a)) / 2, span = a => Math.max(0.1, Math.max(...a) - Math.min(...a));
    const fit = Math.max(5, Math.min(64, (width - edge.l - edge.r - 130) / span(xs), (H - edge.t - edge.b - 150) / span(zs))), scale = fit * cam.zoom;
    const midX = (width + edge.l - edge.r) / 2, X = x => midX + (x - mid(xs)) * scale, top = (H + edge.t - edge.b) / 2 - 35;   // skyltarna hänger under
    // den kända kartan ska fylla skärmen: är det tomt nedtill men mer karta upptill (eller tvärtom) flyttas utsnittet dit, så långt
    // boningarna fortfarande får plats
    const known = world.map.terrain.flatMap((t, i) => { if (t == null) return []; const c = grid.coord(i); return [grid.pos(c.q, c.r).z]; });
    const low = top + (Math.min(...known) - mid(zs) - 1) * fit, high = top + (Math.max(...known) - mid(zs) + 1) * fit, half = span(zs) / 2 * fit;
    const shift = high < H && low < 0 ? Math.min(H - high, -low, H - edge.b - 110 - (top + half)) : low > 0 && high > H ? -Math.min(low, high - H, top - half - edge.t - 12) : 0;
    const midY = top + (shift > 0 === high < H ? shift : 0), Y = z => midY + (z - mid(zs)) * scale;
    geo = { cx: midX, cy: midY, width, height: H, halfX: span(xs) / 2 * fit, halfY: half };
    const hex = [0, 1, 2, 3, 4, 5].map(k => [Math.sin(k * Math.PI / 3) * scale * 1.01, -Math.cos(k * Math.PI / 3) * scale * 1.01]);
    const land = new Set(own.flatMap(c => c.territory ?? [])), svg = [];
    for (let i = 0; i < grid.count; i++) {
      const t = world.map.terrain[i];
      if (t == null) continue;   // outforskat
      const c = grid.coord(i), p = grid.pos(c.q, c.r);
      for (const off of wrap ? [-wrap, 0, wrap] : [0]) {
        const x = X(p.x + off), y = Y(p.z);
        if (Math.abs(x - midX) > width + geo.halfX * cam.zoom || Math.abs(y - midY) > H + geo.halfY * cam.zoom) continue;   // långt utanför
        const points = hex.map(([a, b]) => `${(x + a).toFixed(1)},${(y + b).toFixed(1)}`).join(" ");
        svg.push(`<polygon points="${points}" fill="${GROUND[t] ?? "#4a5a50"}"/>`, ...(land.has(i) ? [`<polygon points="${points}" fill="${o.color}" opacity=".22"/>`] : []));
      }
    }
    // linjerna: raka, men finns det flera mellan samma två boningar (åt båda håll) böjs de åt var sitt håll
    const lines = tradeLines(world, own, techs), same = l => lines.filter(m => Math.min(m.from, m.to) === Math.min(l.from, l.to) && Math.max(m.from, m.to) === Math.max(l.from, l.to));
    for (const l of lines) {
      const a = at.get(l.from), b = at.get(l.to), x1 = X(a.x), y1 = Y(a.z), x2 = X(b.x), y2 = Y(b.z), len = Math.hypot(x2 - x1, y2 - y1) || 1, group = same(l), k = group.indexOf(l);
      // sidan räknas från boningen med lägst id, så att olika riktningar inte hamnar ovanpå varandra
      const bow = group.length < 2 ? 0 : (k - (group.length - 1) / 2) * Math.max(56, Math.min(110, len * 0.45)) * (l.from < l.to ? 1 : -1);
      const cx = (x1 + x2) / 2 - (y2 - y1) / len * bow, cy = (y1 + y2) / 2 + (x2 - x1) / len * bow;
      l.point = t => [(1 - t) ** 2 * x1 + 2 * t * (1 - t) * cx + t * t * x2, (1 - t) ** 2 * y1 + 2 * t * (1 - t) * cy + t * t * y2];
      l.len = len;
    }
    // hänger skylten i vägen för linjerna läggs den ovanför boningen
    const above = new Map(own.map(c => {
      const down = lines.filter(l => l.from === c.id || l.to === c.id).map(l => { const [x, y] = l.point(l.from === c.id ? 0.25 : 0.75), p = at.get(c.id); return (y - Y(p.z)) / (Math.hypot(x - X(p.x), y - Y(p.z)) || 1); });
      return [c.id, down.length > 0 && Math.max(...down) > 0.2 && Math.min(...down) > -0.45];
    }));
    // skyltarna: under boningen, men de skjuts isär så att de inte täcker varandra eller någon boning
    const plates = own.map(c => {
      const stock = Object.entries(cityResourceBalance(world, c, techs)).filter(([, b]) => b.total > 0), cols = stock.length === 4 ? 2 : Math.min(3, stock.length);
      const w = Math.max(c.name.length * 8.6 + 24, cols * CELL + 12), h = 30 + (cols ? Math.ceil(stock.length / cols) * ROW + 4 : 0), p = at.get(c.id);
      return { c, stock, cols, w, h, tx: X(p.x), ty: Y(p.z) + (above.get(c.id) ? -1 : 1) * (13 + h / 2) };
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
      // hela kartan i bild: skyltarna hålls innanför kanterna
      if (cam.zoom === 1) for (const t of plates) { t.x = Math.max(t.w / 2 + edge.l, Math.min(width - t.w / 2 - edge.r, t.x)); t.y = Math.max(t.h / 2 + edge.t, Math.min(H - t.h / 2 - edge.b, t.y)); }
    }
    for (const t of plates) {
      const p = at.get(t.c.id), x = X(p.x).toFixed(1), y = Y(p.z).toFixed(1);
      if (Math.hypot(t.x - t.tx, t.y - t.ty) > 14) svg.push(`<path d="M${x} ${y}L${t.x.toFixed(1)} ${t.y.toFixed(1)}" class="tw-lead"/>`);
    }
    // resurserna sitter mitt på linjen, eller så nära mitten det går utan att täcka något; pilen sitter framför mottagaren. Får inte alla
    // gott om plats visas bara linjerna, och man zoomar in för att se vilka resurser det är (Gustafs önskemål 2026-12-23)
    let roomy = true;
    const taken = items.map(t => ({ ...t })), marks = [];
    for (const l of lines) {
      const goods = l.goods, w = goods.length * 44 + 10, h = 32, t0 = Math.min(0.3, 15 / l.len), t1 = 1 - Math.min(0.3, 15 / l.len);
      const spots = [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2, 0.25, -0.25].map(d => l.point(0.5 + d));
      const free = ([x, y]) => taken.every(b => Math.abs(b.x - x) > (b.w + w) / 2 + 8 || Math.abs(b.y - y) > (b.h + h) / 2 + 5);
      const spot = spots.find(free), [x, y] = spot ?? spots[0];
      if (!spot || w > l.len * 0.55) roomy = false;   // minst hälften av linjen ska synas
      taken.push({ x, y, w, h });
      marks.push({ l, goods, x, y, w, h });
      const path = Array.from({ length: 25 }, (_, k) => l.point(t0 + (t1 - t0) * k / 24).map(v => v.toFixed(1)).join(" ")), [px, py] = l.point(t1), [qx, qy] = l.point(t1 - 0.04);
      svg.push(`<path d="M${path.join("L")}" class="tw-under"/><path d="M${path.join("L")}" class="tw-line ${l.state}"/>`,
        `<path d="M3 0L-13 -9L-9 0L-13 9z" class="tw-arrow ${l.state}" transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(Math.atan2(py - qy, px - qx) * 180 / Math.PI).toFixed(1)})"/>`);
    }
    for (const c of own) svg.push(`<circle cx="${X(at.get(c.id).x).toFixed(1)}" cy="${Y(at.get(c.id).z).toFixed(1)}" r="7" fill="${o.color}" stroke="#fff" stroke-width="2"/>`);
    const map = el("div", "tw-map"), layer = el("div", "tw-layer");
    layer.innerHTML = `<svg viewBox="0 0 ${width} ${H}" width="100%" height="${H}" aria-hidden="true">${svg.join("")}</svg>`;
    const name = id => own.find(c => c.id === id)?.name ?? "", say = { on: "", new: ", på väg, framme nästa runda", stuck: ", står still" };
    if (marks.length && !roomy) map.append(el("div", "tw-hint", "Zooma in för att se vilka resurser som byts"));
    for (const { l, goods, x, y, w, h } of roomy ? marks : []) {
      const m = el("span", `tw-goods ${l.state}`);
      m.style.cssText = `left:${(100 * x / width).toFixed(2)}%;top:${y.toFixed(1)}px;width:${w}px;height:${h}px`;
      m.title = `${name(l.from)} till ${name(l.to)}: ${goods.map(g => `${g.n} ${(resourceInfo(g.resource)?.name ?? g.resource).toLowerCase()}${say[g.state]}`).join("; ")}`;
      m.setAttribute("role", "img");
      m.setAttribute("aria-label", m.title);
      for (const g of goods) { const one = el("span", g.state === l.state ? "" : g.state), pic = el("span", "cw-claim-icon"); pic.innerHTML = RESOURCE_ICONS[g.resource] ?? ""; one.append(pic, el("b", "", String(g.n))); m.append(one); }
      layer.append(m);
    }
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
      layer.append(b);
    }
    map.append(layer);
    return map;
  }
}
