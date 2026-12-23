// Bergen (Gustafs önskemål 2026-12-23): fyra formationer som slumpas per ruta. Bergsrutor intill varandra går in i varandra: toppar av samma
// slag står på skarven mellan dem och i hörnen där tre möts. Allt är kantiga ytor (trianglar) med vassa snögränser.
// Bara utseende: slumpen kommer från rutans läge, så att kartan ser likadan ut varje gång och för alla spelare.
import { DIRS, toWorld } from "../../shared/hex.js";
import { makeRng } from "../../shared/rng.js";

export const FORMS = ["topp", "tvillingar", "kam", "nålar"];
const AP = Math.sqrt(3) / 2;
const OPEN = 0.75;         // så långt ut mot en kant utan berg på andra sidan (gränslinjens band ligger utanför)
const EDGE = DIRS.map(([q, r]) => { const w = toWorld(q, r), l = Math.hypot(w.x, w.z); return { x: w.x / 2, z: w.z / 2, nx: w.x / l, nz: w.z / l }; });
const seed = (a, b, salt) => (Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663) ^ salt ^ 0x51ab3) >>> 0;

// Rutans berg som trianglar i lokala koordinater: [{ p: [[x, y, z] × 3], snow: snögränsens höjd eller Infinity }].
// neighbor(d): bergsgrannens index åt riktning d, eller null. form: en viss formation (för prov)
export function mountainFaces(i, { salt = 0, neighbor, form = null }) {
  const rng = makeRng(seed(i, i * 7 + 3, salt)), out = [], near = DIRS.map((_, d) => neighbor(d));   // near[d]: grannens index, eller null
  const R = (a, b) => a + (b - a) * rng();
  const clamp = ([x, z]) => {   // håll foten innanför kanterna mot annan terräng
    for (let d = 0; d < 6; d++) { const e = EDGE[d], lim = near[d] == null ? OPEN : AP + 0.15, s = x * e.nx + z * e.nz; if (s > lim) { x -= e.nx * (s - lim); z -= e.nz * (s - lim); } }
    return [x, z];
  };
  const tri = (a, b, c, snow) => out.push({ p: [a, b, c], snow });
  // En oregelbunden, kantig topp: ringar av hörn från foten och upp. slim och waist: hur smal den är upptill och på mitten; free: får stå över rutans kant
  const peak = (cx, cz, h, r, { n = 6, slim = 0.42, waist = 0.6, turn = R(0, 6), snow = 0.66, free = false } = {}) => {
    const line = h > 0.62 ? Math.max(0.5, h * snow) : Infinity;
    const wob = Array.from({ length: n }, () => [R(-0.22, 0.22), R(0.84, 1.14)]);
    const ring = (y, k, jit, lim) => wob.map(([da, dr], v) => {
      const a = turn + (v + da * (1 + jit)) / n * Math.PI * 2, rr = r * k * (dr + R(-jit, jit)), lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
      const [x, z] = lim && !free ? clamp([cx + lx, cz + lz]) : [cx + lx, cz + lz];
      return [x, y * (lim ? 1 : R(0.94, 1.06)), z];
    });
    const rings = [ring(0, 1, 0, true), ring(h * 0.34, waist, 0.06), ring(h * 0.68, slim * 0.72, 0.05)];
    const top = [cx + R(-0.03, 0.03), h, cz + R(-0.03, 0.03)];
    for (let k = 0; k + 1 < rings.length; k++) for (let v = 0; v < n; v++) {
      const a = rings[k][v], b = rings[k][(v + 1) % n], c = rings[k + 1][(v + 1) % n], d = rings[k + 1][v];
      if ((v + k) % 2) { tri(a, d, b, line); tri(b, d, c, line); } else { tri(a, d, c, line); tri(a, c, b, line); }
    }
    const last = rings.at(-1);
    for (let v = 0; v < n; v++) tri(last[v], top, last[(v + 1) % n], line);
  };
  const kind = form ?? FORMS[Math.floor(rng() * FORMS.length)], open = near.map((j, d) => (j == null ? null : d)).filter(d => d != null);
  // formationen riktas mot ett av grannbergen, annars åt vilket håll som helst
  const lean = open.length ? EDGE[open[Math.floor(rng() * open.length)]] : null, a = lean ? Math.atan2(lean.nz, lean.nx) + R(-0.3, 0.3) : R(0, Math.PI * 2), ax = Math.cos(a), az = Math.sin(a);
  const along = (s, t) => [ax * s - az * t, az * s + ax * t];
  if (kind === "topp") {
    peak(R(-0.06, 0.06), R(-0.06, 0.06), R(1.2, 1.38), 0.72, { n: 7 });
    peak(...along(0.4, 0.12), R(0.45, 0.6), 0.34, { n: 5 });
    if (rng() < 0.6) peak(...along(-0.36, -0.24), R(0.32, 0.45), 0.3, { n: 5 });
  } else if (kind === "tvillingar") {
    peak(...along(0.27, 0.03), R(1.02, 1.18), 0.52);
    peak(...along(-0.27, -0.03), R(0.8, 0.95), 0.5);
    peak(...along(0, 0), R(0.5, 0.6), 0.45, { n: 5 });
  } else if (kind === "kam") {
    peak(...along(0.04, 0), R(0.95, 1.1), 0.44);
    peak(...along(0.46, 0.1), R(0.66, 0.85), 0.34, { n: 5 });
    peak(...along(-0.44, -0.1), R(0.72, 0.9), 0.36, { n: 5 });
    peak(...along(0.25, 0.04), R(0.5, 0.6), 0.32, { n: 5 });
    peak(...along(-0.2, -0.04), R(0.5, 0.62), 0.32, { n: 5 });
  } else {
    peak(0, 0, R(1.12, 1.28), 0.36, { n: 5, slim: 0.5 });
    const m = 4 + Math.floor(rng() * 2);
    for (let k = 0; k < m; k++) { const b = a + (k + R(-0.2, 0.2)) / m * Math.PI * 2, d = R(0.32, 0.42); peak(Math.cos(b) * d, Math.sin(b) * d, R(0.5, 0.95), R(0.26, 0.33), { n: 5, slim: 0.5 }); }
    peak(0, 0, 0.3, 0.6, { n: 7 });
  }
  // På skarven mot ett grannberg: en eller två toppar mitt på kanten, som går in i båda rutornas formationer. Rutan med lägst index ritar dem
  const at = (x, z, h, rad) => peak(x, z, h, rad, { n: rng() < 0.5 ? 5 : 6, slim: R(0.42, 0.5), free: true });
  for (const d of open) {
    if (i > near[d]) continue;
    const e = EDGE[d], tx = -e.nz, tz = e.nx, both = [(d + 5) % 6, (d + 1) % 6].every(k => near[k] != null), rad = both ? 0.48 : 0.41;
    const o = R(-0.1, 0.1), w = R(-0.12, 0.12);
    at(e.x + e.nx * o + tx * w, e.z + e.nz * o + tz * w, R(0.7, 1.08), rad - Math.abs(w) * 0.6);
    const s = rng() < 0.5 ? 1 : -1;   // och en lägre bredvid, in mot den ena rutan
    at(e.x - e.nx * R(0.2, 0.32) * s + tx * R(-0.16, 0.16), e.z - e.nz * R(0.2, 0.32) * s + tz * R(-0.16, 0.16), R(0.45, 0.75), 0.33);
  }
  // Där tre bergsrutor möts i ett hörn
  for (let d = 0; d < 6; d++) for (let e = d + 1; e < 6; e++) {
    if (near[d] == null || near[e] == null || EDGE[d].nx * EDGE[e].nx + EDGE[d].nz * EDGE[e].nz < 0.4 || i > near[d] || i > near[e]) continue;
    at((EDGE[d].x + EDGE[e].x) * 2 / 3 + R(-0.06, 0.06), (EDGE[d].z + EDGE[e].z) * 2 / 3 + R(-0.06, 0.06), R(0.55, 1.0), R(0.4, 0.48));
  }
  // alla ytor vända uppåt
  for (const f of out) { const [a, b, c] = f.p; if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) f.p = [a, c, b]; }
  return out;
}

// Delar en triangel vid snögränsen: [[tre punkter, är det snö]]. Gränsen går i sicksack: wave ger skillnaden i höjd per punkt
export function splitSnow({ p, snow }) {
  if (snow === Infinity) return [[p, false]];
  const f = ([x, y, z]) => y - snow - 0.045 * Math.sin(x * 19 + z * 13) - 0.02 * Math.sin(z * 31);
  const v = p.map(f), up = v.map(s => s > 0), n = up.filter(Boolean).length;
  if (n === 0 || n === 3) return [[p, n === 3]];
  const k = up.findIndex(u => u === (n === 1)), [a, b, c] = [p[k], p[(k + 1) % 3], p[(k + 2) % 3]], [va, vb, vc] = [v[k], v[(k + 1) % 3], v[(k + 2) % 3]];
  const mix = (q, r, t) => q.map((s, m) => s + (r[m] - s) * t), ab = mix(a, b, va / (va - vb)), ac = mix(a, c, va / (va - vc));
  return [[[a, ab, ac], n === 1], [[ab, b, c], n !== 1], [[ab, c, ac], n !== 1]];
}

// Bergens höjd i en punkt på rutan (0 = marken), för gränslinjer
export function facesHeight(faces, x, z) {
  let best = 0;
  for (const { p: [a, b, c] } of faces) {
    if ((a[0] < x && b[0] < x && c[0] < x) || (a[0] > x && b[0] > x && c[0] > x) || (a[2] < z && b[2] < z && c[2] < z) || (a[2] > z && b[2] > z && c[2] > z)) continue;
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
    if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) best = Math.max(best, u * a[1] + v * b[1] + w * c[1]);
  }
  return best;
}
