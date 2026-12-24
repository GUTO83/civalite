// Den lilla jordgloben nere till höger (Gustafs önskemål 2026-12-24): en levande karta på ett klot som vrids när man flyttar sig över spelplanen.
// Visar den kända världen, riken i ägarens färg med gränser, och boningar som vita prickar. Kartan målas platt på en duk när något har ändrats,
// och varje bildpunkt på klotet hämtas därifrån. Ingen egen 3D-yta: telefonen har få att dela på.
import { gridOf } from "../shared/grid.js";
import { COLOR, WET, UNKNOWN, CAP, projection } from "./globewindow.js";

const SIZE = 148, TEX_W = 512, TEX_H = 256, SPAN = Math.PI - 2 * CAP;   // klotets bildpunkter (två per css-punkt), den platta kartan
const css = n => `#${n.toString(16).padStart(6, "0")}`;
let tex = null, P = null, key = null, last = "", shade = null;

// Den platta kartan: x = längd, y = bredd
function paint({ map, cities, colorOf, visible }) {
  const grid = gridOf(map), W = grid.wrapWidth, canvas = document.createElement("canvas"), c = canvas.getContext("2d", { willReadFrequently: true });
  P = projection(grid);
  canvas.width = TEX_W; canvas.height = TEX_H;
  const at = (x, z) => [(x / W + 0.5) * TEX_W, (0.5 - P.lat(z) / SPAN) * TEX_H], k = TEX_W / W;
  const owner = new Map(cities.flatMap(t => (t.territory ?? []).map(i => [i, t.owner]))), corner = n => [Math.sin(n * Math.PI / 3), -Math.cos(n * Math.PI / 3)];
  const place = i => { const h = grid.coord(i); return grid.pos(h.q, h.r); };
  const twice = (x, f) => { for (const off of [-W, 0, W]) if (Math.abs(x + off) < W / 2 + 2) f(x + off); };   // kartan går runt: rita även på andra sidan skarven
  const hex = (x, z, s = 1.04) => { c.beginPath(); for (let n = 0; n < 6; n++) { const [dx, dz] = corner(n); c.lineTo(...at(x + dx * s, z + dz * s)); } c.closePath(); };
  c.fillStyle = css(UNKNOWN);
  c.fillRect(0, 0, TEX_W, TEX_H);
  for (let i = 0; i < grid.count; i++) {
    const t = map.terrain[i], p = place(i);
    twice(p.x, x => {
      hex(x, p.z);
      c.fillStyle = css(t == null ? UNKNOWN : COLOR[t] ?? COLOR.field);
      c.fill();
      if (t == null) { c.fillStyle = `rgba(120, 95, 50, ${(i * 7919 % 13) / 130})`; c.fill(); }
      if (owner.has(i) && t != null) { c.globalAlpha = WET.has(t) ? 0.3 : 0.5; c.fillStyle = colorOf(owner.get(i)); c.fill(); c.globalAlpha = 1; }
      const [px, py] = at(x, p.z);
      if (t === "mountain") { c.fillStyle = "#f4f6f7"; c.beginPath(); c.moveTo(px, py - 0.7 * k); c.lineTo(px + 0.35 * k, py); c.lineTo(px - 0.35 * k, py); c.fill(); }
      if (t === "forest") { c.fillStyle = "rgba(28, 78, 38, .6)"; for (const [dx, dy] of [[-0.35, -0.2], [0.35, -0.3], [0, 0.35]]) { c.beginPath(); c.arc(px + dx * k, py + dy * k, 0.26 * k, 0, 7); c.fill(); } }
    });
  }
  // rutor man inte ser just nu ligger i dunkel, som på spelplanen (Gustafs önskemål 2026-12-24)
  if (visible) {
    const seen = new Set(visible);
    c.fillStyle = "rgba(14, 18, 22, .62)";
    for (let i = 0; i < grid.count; i++) if (map.terrain[i] != null && map.terrain[i] !== "ice" && !seen.has(i)) { const p = place(i); twice(p.x, x => { hex(x, p.z, 1); c.fill(); }); }
  }
  // gränserna: mot rutor som någon annan eller ingen äger
  c.lineCap = "round";
  for (const [i, seat] of owner) {
    if (map.terrain[i] == null) continue;
    const p = place(i);
    for (const { j } of grid.neighbors(i)) {
      if (owner.get(j) === seat) continue;
      const q = place(j), dx = q.x - p.x - Math.round((q.x - p.x) / W) * W, dz = q.z - p.z, n = Math.round(Math.atan2(dx, -dz) / (Math.PI / 3) - 0.5), [ax, az] = corner(n), [bx, bz] = corner(n + 1);
      twice(p.x, x => {
        for (const [color, width] of [["rgba(8, 20, 32, .55)", 0.62], [colorOf(seat), 0.42]]) {
          c.strokeStyle = color; c.lineWidth = width * k;
          c.beginPath(); c.moveTo(...at(x + ax * 0.86, p.z + az * 0.86)); c.lineTo(...at(x + bx * 0.86, p.z + bz * 0.86)); c.stroke();
        }
      });
    }
  }
  for (const t of cities) { const p = grid.pos(t.q, t.r); twice(p.x, x => { const [px, py] = at(x, p.z); c.fillStyle = "#fff"; c.beginPath(); c.arc(px, py, 0.62 * k, 0, 7); c.fill(); c.fillStyle = colorOf(t.owner); c.beginPath(); c.arc(px, py, 0.34 * k, 0, 7); c.fill(); }); }
  tex = c.getImageData(0, 0, TEX_W, TEX_H).data;
}

// Ljuset är alltid detsamma: räknas ut en gång. Per punkt: riktningen på klotet, ljus och sken i kanten. Inget solblänk (Gustafs önskemål 2026-12-24)
function light() {
  shade = [];
  const R = SIZE / 2 - 1, L = [-0.5, 0.62, 0.6], len = Math.hypot(...L);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = (x + 0.5 - SIZE / 2) / R, v = (SIZE / 2 - y - 0.5) / R, r = Math.hypot(u, v), a = Math.max(0, Math.min(1, (1 - r) * R + 0.5));
    if (!a) continue;
    const w = Math.sqrt(Math.max(0, 1 - r * r)), d = Math.max(0, (u * L[0] + v * L[1] + w * L[2]) / len);
    const rim = 0.45 * Math.max(0, (r - 0.86) / 0.14) ** 2 * Math.max(0, 0.35 + 0.65 * (v - u) / 1.4);
    shade.push([(y * SIZE + x) * 4, u, v, w, 0.4 + 0.78 * d, rim, a * 255]);
  }
}

/** Ritar om den lilla globen om något har ändrats.
 * @param {HTMLCanvasElement} canvas
 * @param {object} o  { map, cities, colorOf, visible }
 * @param {object} spot  { x, z, azimuth }: dit kameran tittar och hur den är vriden */
export function drawMiniGlobe(canvas, o, { x, z, azimuth }) {
  if (key?.map !== o.map || key.cities !== o.cities || key.visible !== o.visible) { paint(o); key = { map: o.map, cities: o.cities, visible: o.visible }; last = ""; }
  const now = `${x.toFixed(2)} ${z.toFixed(2)} ${azimuth.toFixed(3)}`;
  if (now === last) return;
  last = now;
  if (!shade) { canvas.width = canvas.height = SIZE; light(); }
  const c = canvas.getContext("2d"), image = c.createImageData(SIZE, SIZE), out = image.data;
  const lon = P.lon(x), lat = P.lat(z), sl = Math.sin(lon), cl = Math.cos(lon), sb = Math.sin(lat), cb = Math.cos(lat), sa = Math.sin(azimuth), ca = Math.cos(azimuth);
  // öster, norr och utåt på platsen i mitten; bildens höger och uppåt följer kamerans vridning
  const E = [cl, 0, -sl], N = [-sb * sl, cb, -sb * cl], F = [cb * sl, sb, cb * cl];
  const X = [0, 1, 2].map(i => E[i] * ca + N[i] * sa), Y = [0, 1, 2].map(i => N[i] * ca - E[i] * sa);
  for (const [at, u, v, w, bright, rim, alpha] of shade) {
    const a = X[0] * u + Y[0] * v + F[0] * w, b = X[1] * u + Y[1] * v + F[1] * w, d = X[2] * u + Y[2] * v + F[2] * w;
    const tx = (Math.atan2(a, d) / (2 * Math.PI) + 0.5) * TEX_W - 0.5, ty = Math.max(0, Math.min(TEX_H - 1.001, (0.5 - Math.asin(Math.max(-1, Math.min(1, b))) / SPAN) * TEX_H - 0.5));
    const x0 = Math.floor(tx), y0 = Math.floor(ty), fx = tx - x0, fy = ty - y0, l = (x0 + TEX_W) % TEX_W, r = (l + 1) % TEX_W;
    const p = (y0 * TEX_W + l) * 4, q = (y0 * TEX_W + r) * 4, low = TEX_W * 4;
    for (let i = 0; i < 3; i++) {
      const s = ((tex[p + i] * (1 - fx) + tex[q + i] * fx) * (1 - fy) + (tex[p + low + i] * (1 - fx) + tex[q + low + i] * fx) * fy) * bright;
      out[at + i] = s + ([170, 220, 255][i] - s) * rim;
    }
    out[at + 3] = alpha;
  }
  c.putImageData(image, 0, 0);
}
