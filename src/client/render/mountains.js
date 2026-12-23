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
export function mountainFaces(i, { salt = 0, neighbor, form = null, fall = null, low = 0, fallOf = () => null }) {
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
  if (fall != null) out.water = waterfall(EDGE[fall], { rng, R, peak, low, add: (p, more) => out.push({ p, snow: Infinity, ...more }) });
  else if (kind === "topp") {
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
    // rinner ett vattenfall ut genom kanten bredvid: bara en smal topp, skjuten bort från det
    const spill = [fall, fallOf(near[d])].map(f => (f == null ? null : EDGE[f].nx * tx + EDGE[f].nz * tz)).filter(t => t != null && Math.abs(t) > 0.5);
    if (spill.length) { const away = spill.every(t => t > 0) ? -0.17 : spill.every(t => t < 0) ? 0.17 : 0; at(e.x + tx * away, e.z + tz * away, R(0.55, 0.85), 0.29); continue; }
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
  for (const f of out) { if (f.both) continue; const [a, b, c] = f.p; if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) f.p = [a, c, b]; }
  return out;
}

// En flod som börjar på ett berg (Gustafs önskemål 2026-12-23): vattnet kommer ut ur en liten grotta och forsar ned för terrasser, eller
// ibland rakt ned för en bergsvägg, med skum där det slår ned. e = kanten floden går ut genom, low = vattenytans höjd i floden (0 = marken).
// Ger vattnets fyrhörningar och skummets platser; klippan och topparna läggs till som bergets andra ytor (both: syns från båda håll).
export const FALL_END = 0.3;   // så långt från rutans mitt fallet slår ned
const FALL_W = 0.1;            // halva vattnets bredd, som floden
function waterfall(e, { rng, R, peak, low, add }) {
  const wall = rng() < 0.35;
  const P = (o, w, y) => [e.nx * o - e.nz * w, y, e.nz * o + e.nx * w];   // o: ut mot kanten, w: åt sidan
  const quad = (a, b, c, d, more = { both: true }) => { add([a, b, c], more); add([a, c, d], more); };
  // vattnets väg: [ut, höjd], från grottans inre till floden. shelf: vilken avsats punkten hör till
  const mouth = -0.1, line = [], steps = wall ? 1 : 2, top = wall ? R(0.38, 0.48) : R(0.32, 0.4);   // högst två terrasser (Gustafs beslut 2026-12-23)
  line.push([mouth - 0.09, top, 0], [mouth, top, 0]);
  for (let k = 0; k < steps; k++) {
    const h = top * (1 - k / steps) + (k ? R(-0.02, 0.02) : 0), o = mouth + (FALL_END - 0.035 - mouth) * (k + 1) / steps + (k + 1 < steps ? R(-0.025, 0.025) : 0);
    if (k) line.push([line.at(-1)[0] + 0.03, h, k]);
    line.push([o, h - 0.008, k]);
  }
  line.push([FALL_END, low, steps]);
  // avsatserna: klippor på båda sidor om vattnet, bredare längre ned, med rak framkant
  const wide = Array.from({ length: steps + 1 }, (_, k) => [0, 1].map(() => 0.2 + 0.05 * k + R(0, 0.07) + (wall ? 0.08 : 0)));
  const lip = Array.from({ length: steps + 1 }, () => [0, 1].map(() => R(0.012, 0.05)));
  const skew = Array.from({ length: steps + 1 }, () => [0, 1].map(() => R(0.01, 0.07)));   // hyllornas ytterhörn, indragna så att framkanten blir sned
  for (const m of [0, 1]) {
    const sgn = m ? 1 : -1, sec = line.slice(1).map(([o, h, k], n) => {
      const last = k === steps, kk = last ? steps - 1 : k, y = last ? 0 : h + lip[k][m], w = sgn * wide[kk][m], back = n === 0 ? 0 : skew[Math.floor((n - 1) / 2)][m];   // n = 1, 2: första hyllans framkant och nästa hyllas början
      return [P(o, sgn * FALL_W, last ? low - 0.02 : h - 0.03), P(o, sgn * FALL_W, y), P(o - back, w, y), P(o - back, w + sgn * 0.07, -0.06)];
    });
    for (let n = 0; n + 1 < sec.length; n++) for (let c = 0; c < 3; c++) quad(sec[n][c], sec[n][c + 1], sec[n + 1][c + 1], sec[n + 1][c], { both: true, shade: c === 0 ? 0.8 : 1 });
  }
  // grottan: en bergssida som lutar bakåt, med ett valv i; bakom den reser sig den högsta toppen
  const face = (w, y) => P(mouth - (y - top) * 0.32, w, y), cw = FALL_W + 0.012, c = R(-0.05, 0.05);
  const rim = [[-0.4, -0.02], [-0.3, top + 0.12], [-0.14 + c, top + 0.36], [0.1 + c, top + 0.4], [0.28, top + 0.14], [0.4, -0.02]].map(([w, y]) => face(w, y));
  const hole = [[-cw, top - 0.04], [-cw, top + 0.09], [-cw * 0.5, top + 0.16], [cw * 0.5, top + 0.16], [cw, top + 0.09], [cw, top - 0.04]];
  const arch = hole.map(([w, y]) => face(w, y)), deep = hole.map(([w, y]) => P(mouth - (y - top) * 0.32 - 0.07, w, y)), apex = P(mouth - 0.36, R(-0.04, 0.04), R(1.12, 1.28));
  for (let k = 0; k < 5; k++) {
    quad(rim[k], rim[k + 1], arch[k + 1], arch[k]);
    quad(arch[k], arch[k + 1], deep[k + 1], deep[k], { both: true, shade: 0.12 });
    add([rim[k], rim[k + 1], apex], { snow: 0.76 });
  }
  // baksidan, så att grottan inte syns bakifrån
  const b0 = P(mouth - 0.72, -0.26, -0.02), b1 = P(mouth - 0.72, 0.26, -0.02);
  for (const [a, b] of [[rim[0], b0], [b0, b1], [b1, rim[5]]]) add([a, b, apex], { snow: 0.76, both: true });
  for (let k = 1; k < 5; k++) add([deep[0], deep[k], deep[k + 1]], { both: true, shade: 0.03 });   // svart strax innanför mynningen, så att man inte ser in
  const back = P(mouth - 0.52, 0, 0);   // långt nog bakom för att inte sticka in i grottan
  peak(back[0], back[2], R(0.95, 1.08), 0.42);
  for (const sgn of [-1, 1]) { const [x, , z] = P(-0.16 + R(-0.06, 0.04), sgn * R(0.5, 0.56), 0); peak(x, z, R(0.62, 0.95), 0.32, { n: 5, slim: 0.48 }); }
  // vattnet: [fyra hörn, hur vitt]
  const quads = [], foam = [], COLS = 5, streak = Array.from({ length: COLS }, () => rng());
  for (let n = 0; n + 1 < line.length; n++) {
    const [o0, h0] = line[n], [o1, h1] = line[n + 1], drop = h0 - h1 > 0.05, rows = drop ? Math.max(2, Math.round((h0 - h1) / 0.07)) : 1;
    for (let q = 0; q < rows; q++) for (let k = 0; k < COLS; k++) {
      const at = (t, w) => P(o0 + (o1 - o0) * t, (w / COLS * 2 - 1) * FALL_W, h0 + (h1 - h0) * t);
      const white = !drop ? 0.03 : 0.22 + (streak[k] > 0.5 ? 0.35 : 0.08) + 0.3 * (q + 1) / rows + rng() * 0.1;
      quads.push([[at(q / rows, k), at(q / rows, k + 1), at((q + 1) / rows, k + 1), at((q + 1) / rows, k)], white]);
    }
    if (drop) for (const w of [-0.075, -0.035, 0.005, 0.045, 0.08]) foam.push([...P(o1 + 0.005 + rng() * 0.03, w, h1), 0.02 + rng() * 0.016]);
  }
  return { quads, foam };
}

// Öppningen där en flod börjar på en kulle (Gustafs önskemål 2026-12-23): en bergvägg tvärs över flodens fåra med en mörk öppning i, och kullens
// ovansida som tak. Kanten böjer sig runt fåran (caveEdge) och är ojämn. dir: åt vilket håll floden rinner; top(o, w): kullens höjd över vattnet,
// o utåt längs floden och w åt sidan från källan.
export const CAVE_DEEP = 0.19;   // så djupt under kullen vattnet ligger i öppningen
export const caveEdge = w => 0.05 + 1.5 * w * w;   // hur långt ut väggen står, w åt sidan
export function springCave([dx, dz], top, seedOf) {
  const rng = makeRng(seedOf >>> 0), R = (a, b) => a + (b - a) * rng(), out = [];
  const P = (o, w, y) => [dx * o - dz * w, y, dz * o + dx * w], add = (p, more) => out.push({ p, ...more });
  const quad = (a, b, c, d, more) => { add([a, b, c], more); add([a, c, d], more); };
  const cw = 0.115, ws = [-0.27, -0.2 + R(-0.02, 0.02), -0.12 + R(-0.02, 0.02), -0.04 + R(-0.02, 0.02), 0.05 + R(-0.02, 0.02), 0.13 + R(-0.02, 0.02), 0.2 + R(-0.02, 0.02), 0.27], last = ws.length - 1;
  // kanten: ojämn utåt och i höjd, och ytterst nere i marken så att den inte slutar tvärt
  const lip = ws.map((w, k) => { const end = k === 0 || k === last, o = caveEdge(w) + (end ? 0 : R(-0.022, 0.022)); return { w, o, y: top(o - 0.08, w) + (end ? -0.03 : R(0.002, 0.024)) }; });
  const edge = lip.map(({ w, o, y }) => P(o, w, y));
  const hole = [[-cw, -0.05], [-cw, 0.06], [-cw * 0.8, 0.11], [-cw * 0.3, 0.145], [cw * 0.35, 0.14], [cw * 0.8, 0.105], [cw, 0.055], [cw, -0.05]];
  const arch = hole.map(([w, y]) => P(caveEdge(w) - 0.004, w, y)), deep = hole.map(([w, y]) => P(caveEdge(w) - 0.05, w, y));
  for (let k = 0; k < last; k++) {
    quad(edge[k], edge[k + 1], arch[k + 1], arch[k], { shade: R(0.74, 0.92) });
    quad(arch[k], arch[k + 1], deep[k + 1], deep[k], { shade: 0.3 });
    const back = ({ w, o }) => P(o - 0.16, w, top(o - 0.16, w) - 0.004);
    quad(edge[k], edge[k + 1], back(lip[k + 1]), back(lip[k]), { roof: true });
  }
  for (const [k, w] of [[0, -0.27], [last, 0.27]]) add([edge[k], arch[k], P(caveEdge(w), w, -0.05)], { shade: 0.8 });
  for (let k = 1; k < last; k++) add([deep[0], deep[k], deep[k + 1]], { shade: 0.13 });
  out.stones = [1, 3, 5, 6].filter(() => rng() < 0.6).map(k => ({ at: P(lip[k].o - R(0, 0.05), lip[k].w, lip[k].y), size: R(0.35, 0.65) }));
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
