// Den lilla jordgloben nere till höger (Gustafs önskemål 2026-12-24): en levande karta på ett klot som vrids när man flyttar sig över spelplanen.
// Visar den kända världen, riken i ägarens färg med gränser, och boningar som vita prickar. Kartan målas platt på en duk när något har ändrats,
// och varje bildpunkt på klotet hämtas därifrån. Ingen egen 3D-yta: telefonen har få att dela på.
import { gridOf } from "../shared/grid.js";
import { COLOR, WET, UNKNOWN, CAP, projection } from "./globewindow.js";

const CSS = 74, SIZE = Math.round(CSS * Math.min(3, Math.max(2, globalThis.devicePixelRatio || 2)));   // klotets bildpunkter: lika fina som skärmens, annars blir den suddig
const TEX_W = 1024, TEX_H = 512, SPAN = Math.PI - 2 * CAP;   // den platta kartan
const css = n => `#${n.toString(16).padStart(6, "0")}`;
let tex = null, P = null, key = null, last = "", shade = null;

// Den platta kartan: x = längd, y = bredd
function paint({ map, cities, colorOf }) {
  const grid = gridOf(map), W = grid.wrapWidth, canvas = document.createElement("canvas"), c = canvas.getContext("2d", { willReadFrequently: true });
  P = projection(grid);
  canvas.width = TEX_W; canvas.height = TEX_H;
  const at = (x, z) => [(x / W + 0.5) * TEX_W, (0.5 - P.lat(z) / SPAN) * TEX_H], k = TEX_W / W;
  const owner = new Map(cities.flatMap(t => (t.territory ?? []).map(i => [i, t.owner]))), corner = n => [Math.sin(n * Math.PI / 3), -Math.cos(n * Math.PI / 3)];
  const place = i => { const h = grid.coord(i); return grid.pos(h.q, h.r); };
  const twice = (x, f) => { for (const off of [-W, 0, W]) if (Math.abs(x + off) < W / 2 + 2) f(x + off); };   // kartan går runt: rita även på andra sidan skarven
  const hex = (x, z, s = 1.04) => { c.beginPath(); for (let n = 0; n < 6; n++) { const [dx, dz] = corner(n); c.lineTo(...at(x + dx * s, z + dz * s)); } c.closePath(); };
  const side = (p, j, s, f) => {   // sidan av rutan vid p som vetter mot rutan j
    const q = place(j), dx = q.x - p.x - Math.round((q.x - p.x) / W) * W, n = Math.round(Math.atan2(dx, -(q.z - p.z)) / (Math.PI / 3) - 0.5), [ax, az] = corner(n), [bx, bz] = corner(n + 1);
    twice(p.x, x => f(at(x + ax * s, p.z + az * s), at(x + bx * s, p.z + bz * s)));
  };
  c.fillStyle = css(UNKNOWN);
  c.fillRect(0, 0, TEX_W, TEX_H);
  for (let i = 0; i < grid.count; i++) {
    const t = map.terrain[i], p = place(i);
    twice(p.x, x => {
      hex(x, p.z);
      c.fillStyle = css(t == null ? UNKNOWN : COLOR[t] ?? COLOR.field);
      c.fill();
      if (owner.has(i) && t != null) { c.globalAlpha = WET.has(t) ? 0.3 : 0.5; c.fillStyle = colorOf(owner.get(i)); c.fill(); c.globalAlpha = 1; }
      const [px, py] = at(x, p.z);
      if (t === "mountain") for (const [color, a, b] of [["#5e5a55", 0.72, 0.62], ["#ffffff", 0.72, 0.16]]) {   // ett berg med snötopp
        c.fillStyle = color; c.beginPath(); c.moveTo(px, py - a * k); c.lineTo(px + b * k, py + (b > 0.5 ? 0.42 : -0.38) * k); c.lineTo(px - b * k, py + (b > 0.5 ? 0.42 : -0.38) * k); c.fill();
      }
      if (t === "forest") { c.fillStyle = "#2c6b38"; for (const [dx, dy] of [[-0.36, 0.28], [0.36, 0.28], [0, -0.36]]) { c.beginPath(); c.arc(px + dx * k, py + dy * k, 0.3 * k, 0, 7); c.fill(); } }
    });
  }
  // ljus strandlinje mellan vatten och land, som på det stora klotet
  c.lineCap = "round"; c.strokeStyle = "#eef8fa"; c.lineWidth = 0.24 * k;
  for (let i = 0; i < grid.count; i++) {
    if (!WET.has(map.terrain[i])) continue;
    const p = place(i);
    for (const { j } of grid.neighbors(i)) if (map.terrain[j] != null && !WET.has(map.terrain[j])) side(p, j, 1, (a, b) => { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); });
  }
  // gränserna mot rutor som någon annan eller ingen äger: först alla mörka kantlinjer, sedan färgen, så att de blir hela
  for (const [width, dark] of [[0.74, true], [0.48, false]]) for (const [i, seat] of owner) {
    if (map.terrain[i] == null) continue;
    for (const { j } of grid.neighbors(i)) if (owner.get(j) !== seat) side(place(i), j, 0.84, (a, b) => {
      c.strokeStyle = dark ? "#0d1c2a" : colorOf(seat); c.lineWidth = width * k;
      c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
    });
  }
  for (const t of cities) { const p = grid.pos(t.q, t.r); twice(p.x, x => { const [px, py] = at(x, p.z); c.fillStyle = "#fff"; c.beginPath(); c.arc(px, py, 0.72 * k, 0, 7); c.fill(); c.fillStyle = colorOf(t.owner); c.beginPath(); c.arc(px, py, 0.4 * k, 0, 7); c.fill(); }); }
  tex = c.getImageData(0, 0, TEX_W, TEX_H).data;
}

// Per bildpunkt på klotet: var den ligger på duken, riktningen på klotet, täckningen, ljuset och skenet i kanten. Räknas ut en gång.
// Rundad skuggning, men inget solblänk och ingen kantlinje (Gustafs önskemål 2026-12-24)
const SKY = [170, 220, 255];
function shape() {
  const list = [], R = SIZE / 2 - 0.5, L = [-0.5, 0.62, 0.6], len = Math.hypot(...L);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const px = x + 0.5 - SIZE / 2, py = SIZE / 2 - y - 0.5, r = Math.hypot(px, py), a = Math.max(0, Math.min(1, R - r + 0.5));
    if (!a) continue;
    const u = px / R, v = py / R;
    const w = Math.sqrt(Math.max(0, 1 - u * u - v * v)), e = r / R;
    const light = 0.4 + 0.78 * Math.max(0, (u * L[0] + v * L[1] + w * L[2]) / len), rim = 0.45 * Math.max(0, (e - 0.86) / 0.14) ** 2 * Math.max(0, 0.35 + 0.65 * (v - u) / 1.4);
    list.push((y * SIZE + x) * 4, u, v, w, a * 255, light, rim);
  }
  shade = Float32Array.from(list);
}

/** Ritar om den lilla globen om något har ändrats.
 * @param {HTMLCanvasElement} canvas
 * @param {object} o  { map, cities, colorOf }. Utan dunkel, så att den går att läsa (Gustafs önskemål 2026-12-24)
 * @param {object} spot  { x, z, azimuth }: dit kameran tittar och hur den är vriden */
export function drawMiniGlobe(canvas, o, { x, z, azimuth }) {
  if (key?.map !== o.map || key.cities !== o.cities) { paint(o); key = { map: o.map, cities: o.cities }; last = ""; }
  const now = `${x.toFixed(2)} ${z.toFixed(2)} ${azimuth.toFixed(3)}`;
  if (now === last) return;
  last = now;
  if (!shade) { canvas.width = canvas.height = SIZE; shape(); }
  const c = canvas.getContext("2d"), image = c.createImageData(SIZE, SIZE), out = image.data;
  const lon = P.lon(x), lat = P.lat(z), sl = Math.sin(lon), cl = Math.cos(lon), sb = Math.sin(lat), cb = Math.cos(lat), sa = Math.sin(azimuth), ca = Math.cos(azimuth);
  // öster, norr och utåt på platsen i mitten; bildens höger och uppåt följer kamerans vridning
  const E = [cl, 0, -sl], N = [-sb * sl, cb, -sb * cl], F = [cb * sl, sb, cb * cl];
  const X = [0, 1, 2].map(i => E[i] * ca + N[i] * sa), Y = [0, 1, 2].map(i => N[i] * ca - E[i] * sa);
  const low = TEX_W * 4, [x0x, x1x, x2x] = X, [y0y, y1y, y2y] = Y, [f0, f1, f2] = F;
  for (let n = 0; n < shade.length; n += 7) {
    const at = shade[n], u = shade[n + 1], v = shade[n + 2], w = shade[n + 3], light = shade[n + 5], rim = shade[n + 6];
    const a = x0x * u + y0y * v + f0 * w, b = x1x * u + y1y * v + f1 * w, d = x2x * u + y2y * v + f2 * w;
    const tx = (Math.atan2(a, d) / (2 * Math.PI) + 0.5) * TEX_W - 0.5, ty = Math.max(0, Math.min(TEX_H - 1.001, (0.5 - Math.asin(Math.max(-1, Math.min(1, b))) / SPAN) * TEX_H - 0.5));
    const left = Math.floor(tx), top = Math.floor(ty), fx = tx - left, fy = ty - top, l = (left + TEX_W) % TEX_W, p = (top * TEX_W + l) * 4, q = (top * TEX_W + (l + 1) % TEX_W) * 4;
    for (let i = 0; i < 3; i++) {
      const s = ((tex[p + i] * (1 - fx) + tex[q + i] * fx) * (1 - fy) + (tex[p + low + i] * (1 - fx) + tex[q + low + i] * fx) * fy) * light;
      out[at + i] = s + (SKY[i] - s) * rim;
    }
    out[at + 3] = shade[n + 4];
  }
  c.putImageData(image, 0, 0);
}
