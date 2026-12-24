// Den lilla jordgloben nere till höger (Gustafs önskemål 2026-12-24): en levande karta på ett klot som vrids när man flyttar sig över spelplanen.
// Visar den kända världen, riken i ägarens färg med gränser, och boningar som vita prickar. Kartan målas platt på en duk när något har ändrats,
// och varje bildpunkt på klotet hämtas därifrån. Ingen egen 3D-yta: telefonen har få att dela på.
import { gridOf } from "../shared/grid.js";
import { CAP, projection, terrainPicture } from "./globewindow.js";

const SIZE = Math.round(74 * Math.min(3, Math.max(2, globalThis.devicePixelRatio || 2))), TEX_W = 1024, TEX_H = 512, SPAN = Math.PI - 2 * CAP;   // klotets bildpunkter (lika fina som skärmens), den platta kartan
let tex = null, P = null, key = null, last = "", shade = null;

// Den platta kartan: x = längd, y = bredd. Terrängen fotas från det riktiga 3D-klotet när den kända världen har ändrats, resten målas ovanpå
// (väntar tills enheten har gått klart, så att inget hackar). I ett annat spel stämmer inte de kända rutorna: då fotas det direkt
let ground = null, groundOf = null, later = null;
const same = (a, b) => a.length === b.length && a.every((t, i) => t === b[i]), otherWorld = (a, b) => a.length !== b.length || a.some((t, i) => t != null && t !== b[i]);
function shoot({ map, renderer }) {
  clearTimeout(later); later = null;
  ground = new ImageData(terrainPicture(renderer, map, TEX_W, TEX_H), TEX_W, TEX_H);
  groundOf = [...map.terrain];
}
function paint({ map, cities, colorOf, visible, renderer }) {
  const grid = gridOf(map), W = grid.wrapWidth, canvas = document.createElement("canvas"), c = canvas.getContext("2d", { willReadFrequently: true });
  P = projection(grid);
  canvas.width = TEX_W; canvas.height = TEX_H;
  clearTimeout(later);
  if (!ground || otherWorld(groundOf, map.terrain)) shoot({ map, renderer });
  else if (!same(groundOf, map.terrain)) later = setTimeout(() => { shoot({ map, renderer }); key = null; }, 1200);
  c.putImageData(ground, 0, 0);
  const at = (x, z) => [(x / W + 0.5) * TEX_W, (0.5 - P.lat(z) / SPAN) * TEX_H], k = TEX_W / W;
  const owner = new Map(cities.flatMap(t => (t.territory ?? []).map(i => [i, t.owner]))), corner = n => [Math.sin(n * Math.PI / 3), -Math.cos(n * Math.PI / 3)];
  const place = i => { const h = grid.coord(i); return grid.pos(h.q, h.r); };
  const twice = (x, f) => { for (const off of [-W, 0, W]) if (Math.abs(x + off) < W / 2 + 2) f(x + off); };   // kartan går runt: rita även på andra sidan skarven
  const hex = (to, x, z, s) => { for (let n = 0; n < 6; n++) { const [dx, dz] = corner(n), p = at(x + dx * s, z + dz * s); n ? to.lineTo(...p) : to.moveTo(...p); } to.closePath(); };
  // rikena: en ton av ägarens färg över marken
  for (const seat of new Set(owner.values())) {
    c.beginPath();
    for (const [i, s] of owner) if (s === seat && map.terrain[i] != null) { const p = place(i); twice(p.x, x => hex(c, x, p.z, 1.01)); }
    c.globalAlpha = 0.34; c.fillStyle = colorOf(seat); c.fill(); c.globalAlpha = 1;
  }
  // rutor man inte ser just nu ligger i dunkel, som på spelplanen (Gustafs önskemål 2026-12-24). Målas litet och dras upp, så att kanten blir mjuk
  if (visible) {
    const seen = new Set(visible), small = document.createElement("canvas"), d = small.getContext("2d"), part = 0.2;
    small.width = Math.round(TEX_W * part); small.height = Math.round(TEX_H * part);
    d.scale(small.width / TEX_W, small.height / TEX_H);
    d.beginPath();
    for (let i = 0; i < grid.count; i++) if (map.terrain[i] != null && map.terrain[i] !== "ice" && !seen.has(i)) { const p = place(i); twice(p.x, x => hex(d, x, p.z, 1.03)); }
    d.fillStyle = `rgb(12, 18, 26)`; d.fill();
    c.globalAlpha = 0.5; c.imageSmoothingEnabled = true; c.drawImage(small, 0, 0, TEX_W, TEX_H); c.globalAlpha = 1;
  }
  // gränserna: mot rutor som någon annan eller ingen äger
  c.lineCap = "round"; c.lineWidth = 0.26 * k;
  for (const [i, seat] of owner) {
    if (map.terrain[i] == null) continue;
    const p = place(i);
    for (const { j } of grid.neighbors(i)) {
      if (owner.get(j) === seat) continue;
      const q = place(j), dx = q.x - p.x - Math.round((q.x - p.x) / W) * W, dz = q.z - p.z, n = Math.round(Math.atan2(dx, -dz) / (Math.PI / 3) - 0.5), [ax, az] = corner(n), [bx, bz] = corner(n + 1);
      c.strokeStyle = colorOf(seat);
      twice(p.x, x => { c.beginPath(); c.moveTo(...at(x + ax * 0.93, p.z + az * 0.93)); c.lineTo(...at(x + bx * 0.93, p.z + bz * 0.93)); c.stroke(); });
    }
  }
  for (const t of cities) { const p = grid.pos(t.q, t.r); twice(p.x, x => { const [px, py] = at(x, p.z); c.fillStyle = "#fff"; c.beginPath(); c.arc(px, py, 0.46 * k, 0, 7); c.fill(); c.fillStyle = colorOf(t.owner); c.beginPath(); c.arc(px, py, 0.27 * k, 0, 7); c.fill(); }); }
  tex = c.getImageData(0, 0, TEX_W, TEX_H).data;
}

// Ljuset är alltid detsamma: räknas ut en gång. Per punkt: riktningen på klotet, ljus och sken i kanten. Inget solblänk (Gustafs önskemål 2026-12-24).
// Allt ligger i raka talfält: globen räknas om i varje bild när kameran rör sig, och på mobilen hackade det (Gustaf 2026-12-24, prestanda.md)
let image = null, out = null, count = 0, rest = false;
const PARTS = 5;   // u, v, w, ljus, sken
function light() {
  image = new ImageData(SIZE, SIZE); out = image.data;
  const at = [], parts = [];
  const R = SIZE / 2 - 1, L = [-0.5, 0.62, 0.6], len = Math.hypot(...L);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = (x + 0.5 - SIZE / 2) / R, v = (SIZE / 2 - y - 0.5) / R, r = Math.hypot(u, v), a = Math.max(0, Math.min(1, (1 - r) * R + 0.5));
    if (!a) continue;
    const w = Math.sqrt(Math.max(0, 1 - r * r)), d = Math.max(0, (u * L[0] + v * L[1] + w * L[2]) / len);
    const rim = 0.45 * Math.max(0, (r - 0.86) / 0.14) ** 2 * Math.max(0, 0.35 + 0.65 * (v - u) / 1.4);
    at.push((y * SIZE + x) * 4); parts.push(u, v, w, 0.34 + 0.82 * d, rim);
    out[at.at(-1) + 3] = a * 255;
  }
  shade = { at: Int32Array.from(at), parts: Float64Array.from(parts) };
  count = at.length;
}
// Vinklarna ur tabell i stället för Math.atan2 och Math.asin: bråkdelar av en bildpunkt fel, flera gånger snabbare
const STEPS = 2048, ATAN = Float64Array.from({ length: STEPS + 2 }, (_, i) => Math.atan(i / STEPS));
const angle = t => { const f = t * STEPS, i = f | 0; return ATAN[i] + (ATAN[i + 1] - ATAN[i]) * (f - i); };   // atan för 0..1
function atan2(y, x) {
  const ay = y < 0 ? -y : y, ax = x < 0 ? -x : x;
  let r = ax >= ay ? (ax ? angle(ay / ax) : 0) : Math.PI / 2 - angle(ax / ay);
  if (x < 0) r = Math.PI - r;
  return y < 0 ? -r : r;
}

/** Ritar om den lilla globen om något har ändrats.
 * @param {HTMLCanvasElement} canvas
 * @param {object} o  { map, cities, colorOf, visible, renderer }
 * @param {object} spot  { x, z, azimuth }: dit kameran tittar och hur den är vriden */
export function drawMiniGlobe(canvas, o, { x, z, azimuth }) {
  if (key?.map !== o.map || key.cities !== o.cities || key.visible !== o.visible) { paint(o); key = { map: o.map, cities: o.cities, visible: o.visible }; last = ""; }
  const now = `${x.toFixed(2)} ${z.toFixed(2)} ${azimuth.toFixed(3)}`;
  if (now === last || (last && (rest = !rest))) return;   // i rörelse: varannan bild räcker, och den sista platsen kommer alltid med
  last = now;
  if (!shade) { canvas.width = canvas.height = SIZE; light(); }
  const lon = P.lon(x), lat = P.lat(z), sl = Math.sin(lon), cl = Math.cos(lon), sb = Math.sin(lat), cb = Math.cos(lat), sa = Math.sin(azimuth), ca = Math.cos(azimuth);
  // öster, norr och utåt på platsen i mitten; bildens höger och uppåt följer kamerans vridning
  const E = [cl, 0, -sl], N = [-sb * sl, cb, -sb * cl], F = [cb * sl, sb, cb * cl];
  const X = [0, 1, 2].map(i => E[i] * ca + N[i] * sa), Y = [0, 1, 2].map(i => N[i] * ca - E[i] * sa);
  const [X0, X1, X2] = X, [Y0, Y1, Y2] = Y, [F0, F1, F2] = F, { at, parts } = shade, map = tex, low = TEX_W * 4, turn = TEX_W / (2 * Math.PI), rise = TEX_H / SPAN;
  for (let n = 0, k = 0; n < count; n++, k += PARTS) {
    const u = parts[k], v = parts[k + 1], w = parts[k + 2], bright = parts[k + 3], rim = parts[k + 4], keep = bright * (1 - rim), to = at[n];
    const a = X0 * u + Y0 * v + F0 * w, b = X1 * u + Y1 * v + F1 * w, d = X2 * u + Y2 * v + F2 * w;
    const tx = atan2(a, d) * turn + TEX_W / 2 - 0.5;
    let ty = TEX_H / 2 - atan2(b, Math.sqrt(a * a + d * d)) * rise - 0.5;
    ty = ty < 0 ? 0 : ty > TEX_H - 1.001 ? TEX_H - 1.001 : ty;
    const x0 = Math.floor(tx), y0 = ty | 0, fx = tx - x0, fy = ty - y0, l = (x0 + TEX_W) % TEX_W, r = l + 1 === TEX_W ? 0 : l + 1;
    const p = (y0 * TEX_W + l) * 4, q = (y0 * TEX_W + r) * 4, pl = p + low, ql = q + low;
    const wp = (1 - fx) * (1 - fy) * keep, wq = fx * (1 - fy) * keep, wpl = (1 - fx) * fy * keep, wql = fx * fy * keep;
    out[to] = map[p] * wp + map[q] * wq + map[pl] * wpl + map[ql] * wql + 170 * rim;
    out[to + 1] = map[p + 1] * wp + map[q + 1] * wq + map[pl + 1] * wpl + map[ql + 1] * wql + 220 * rim;
    out[to + 2] = map[p + 2] * wp + map[q + 2] * wq + map[pl + 2] * wpl + map[ql + 2] * wql + 255 * rim;
  }
  canvas.getContext("2d").putImageData(image, 0, 0);
}
