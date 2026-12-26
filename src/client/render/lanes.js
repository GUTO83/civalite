// Sjövägen på en vattenruta (Gustafs val C 2026-12-26, efter provbild): en ljus farled med bojar längs kanterna, och en träbrygga där den når land.
// Två former per ruta: farleden (genomskinlig) och det fasta (bojar och bryggor) i ett stycke.
import * as THREE from "three";
import { shape } from "./traffic.js";
import { lanesOf, roadsOf } from "../../shared/game.js";
import { DIRS as HEX_DIRS } from "../../shared/hex.js";
import { makeRng } from "../../shared/rng.js";
import { material, overlayMaterial, PIECE_STENCIL } from "./palette.js";

const EDGE = Math.sqrt(3) / 2, HALF = 0.07, SIDE = 0.11, LIFT = 0.012, SHORE = 0.8;   // rutans kant från mitten, halva farledens bredd, bojarna från mittlinjen
let solid = null, water = null;

// Farleden går som landsvägen (Gustafs önskemål 2026-12-26): lika smal, från en punkt nära mitten ut till varje kant i mjuka krökar.
// Mellan två sjövägsrutor flyttas skarven och vinklas lite, lika från båda håll. Samma linjer följer båtarna (traffic.js).
const cubic = (a, b, c, d, t) => [0, 1].map(k => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k]);
const seeded = (a, b) => makeRng((Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 83492791)) >>> 0);

// Armarna på ruta i: [{ x, z (riktningen, längd 1), shore: mot land, line: punkter från mitten och ut }]. Till grannar med sjöväg, väg eller boning
export function laneArms(world, grid, i) {
  const lanes = lanesOf(world), roads = roadsOf(world), towns = new Set(world.cities.map(c => grid.index(c.q, c.r)));
  const own = seeded(i, i), mid = [(own() - 0.5) * 0.12, (own() - 0.5) * 0.12];
  const arms = grid.neighbors(i).filter(({ j }) => j !== undefined && (lanes[j] || roads[j] || towns.has(j))).map(({ j, d }) => {
    const [dq, dr] = HEX_DIRS[d], v = [Math.sqrt(3) * (dq + dr / 2), 1.5 * dr], l = Math.hypot(...v), x = v[0] / l, z = v[1] / l;
    const shore = !lanes[j];
    let out = [x, z], end = [x * (shore ? SHORE : EDGE), z * (shore ? SHORE : EDGE)];
    if (!shore) {
      let t = [-z, x];
      if (t[0] < -1e-6 || (Math.abs(t[0]) <= 1e-6 && t[1] < 0)) t = [z, -x];
      const rnd = seeded(Math.min(i, j), Math.max(i, j)), off = (rnd() - 0.5) * 0.24, a = (rnd() - 0.5) * 0.45, co = Math.cos(a), si = Math.sin(a);
      end = [end[0] + t[0] * off, end[1] + t[1] * off];
      out = [x * co - z * si, x * si + z * co];
    }
    return { x, z, shore, end, out };
  });
  // de två armar som ligger mest mitt emot varandra går igenom utan knyck i mitten
  let through = null;
  for (let a = 0; a < arms.length; a++) for (let b = a + 1; b < arms.length; b++) {
    const dot = arms[a].x * arms[b].x + arms[a].z * arms[b].z;
    if (!through || dot < through.dot) through = { a, b, dot };
  }
  arms.forEach((arm, n) => {
    const rnd = seeded(i, n + 7), { end: p, out } = arm, k = 0.26 + rnd() * 0.08, amp = (0.01 + rnd() * 0.012) * (rnd() < 0.5 ? -1 : 1);
    let t = [p[0] - mid[0], p[1] - mid[1]];
    if (through && (n === through.a || n === through.b)) {
      const A = arms[through.a].end, B = arms[through.b].end, s = n === through.b ? 1 : -1;
      t = [(B[0] - A[0]) * s, (B[1] - A[1]) * s];
    }
    const tl = Math.hypot(...t) || 1, nl = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1, side = [-(p[1] - mid[1]) / nl, (p[0] - mid[0]) / nl];
    arm.line = Array.from({ length: 19 }, (_, q) => {
      const u = q / 18, c = cubic(mid, [mid[0] + t[0] / tl * k, mid[1] + t[1] / tl * k], [p[0] - out[0] * k, p[1] - out[1] * k], p, u);
      const w = amp * Math.sin(Math.PI * u) ** 2 * Math.sin(2 * Math.PI * 0.65 * u);
      return [c[0] + side[0] * w, c[1] + side[1] * w];
    });
  });
  return arms;
}

// Alla armar som en yta. Stencilen gör att det genomskinliga inte dubbleras där de möts.
function ribbons(lines) {
  const pos = [], idx = [];
  for (const points of lines) points.forEach(([x, z], k) => {
    const p = points[Math.max(0, k - 1)], n = points[Math.min(points.length - 1, k + 1)], l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, sx = -(n[1] - p[1]) / l * HALF, sz = (n[0] - p[0]) / l * HALF, at = pos.length / 3;
    pos.push(x + sx, LIFT, z + sz, x - sx, LIFT, z - sz);
    if (k) idx.push(at - 2, at, at - 1, at - 1, at, at + 1);
  });
  return [pos, idx];
}
// en rund plan i mitten, så att det inte blir hack där armar möts
function disc([cx, cz], pos, idx) {
  const at = pos.length / 3, N = 16;
  pos.push(cx, LIFT, cz);
  for (let k = 0; k < N; k++) pos.push(cx + Math.cos(k / N * 2 * Math.PI) * HALF, LIFT, cz + Math.sin(k / N * 2 * Math.PI) * HALF);
  for (let k = 0; k < N; k++) idx.push(at, at + 1 + (k + 1) % N, at + 1 + k);
}
// arms från laneArms. jetty false: ingen brygga (där hamnen redan har en)
export function makeLane(arms, { jetty = true } = {}) {
  const g = new THREE.Group();
  const lines = arms.length ? arms.map(a => a.line) : [[[-0.42, 0], [0.42, 0]]];
  const [pos, idx] = ribbons(lines);
  if (arms.length) disc(lines[0][0], pos, idx);
  const flat = new THREE.BufferGeometry();
  flat.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  flat.setIndex(idx);
  water ??= overlayMaterial(0xe6f7ff, 0.42, { side: THREE.DoubleSide, stencilWrite: true, stencilRef: 2, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  g.add(new THREE.Mesh(flat, water));
  // bojparen: ett på var arm, vid sidan av figuren som kan stå på rutan
  const beside = line => { const k = Math.max(1, line.findIndex(p => Math.hypot(...p) >= 0.45)), [x, z] = line[k], [px, pz] = line[k - 1], l = Math.hypot(x - px, z - pz) || 1; return [x, z, (x - px) / l, (z - pz) / l]; };
  const pairs = arms.length ? lines.map(beside) : [[-0.42, 0, 1, 0], [0.42, 0, 1, 0]];
  const body = new THREE.Mesh(shape(put => {
    for (const [x, z, dx, dz] of pairs) for (const s of [-SIDE, SIDE]) {
      const bx = x - dz * s, bz = z + dx * s;
      put(new THREE.CylinderGeometry(0.036, 0.05, 0.05, 8), "#8a5a2e", bx, 0.018, bz);
      put(new THREE.ConeGeometry(0.036, 0.105, 8), "#d8452f", bx, 0.095, bz);
      put(new THREE.IcosahedronGeometry(0.022, 0), "#fff6e0", bx, 0.152, bz);
    }
    for (const a of jetty ? arms.filter(w => w.shore) : []) {   // plankor från stranden ut till ett tvärstycke, på pålar
      const turn = -Math.atan2(a.z, a.x), at = (u, v) => [a.x * u - a.z * v, a.z * u + a.x * v], box = (w, h, d, u, v, y, c) => { const [x, z] = at(u, v); put(new THREE.BoxGeometry(w, h, d), c, x, y, z, 0, turn, 0); };
      for (let k = 0; k < 9; k++) box(0.0225, 0.014, 0.075, 0.68 + k * 0.024, 0, 0.045, k % 2 ? "#9a6b3f" : "#8a5d35");
      for (let k = -2; k <= 2; k++) box(0.062, 0.014, 0.026, 0.65, k * 0.028, 0.046, k % 2 ? "#9a6b3f" : "#8a5d35");
      for (const [u, v] of [[0.62, -0.07], [0.62, 0.07], [0.75, -0.042], [0.75, 0.042]]) box(0.018, 0.12, 0.018, u, v, 0.025, "#5e4128");
    }
  }), solid ??= Object.assign(material(0xffffff, "figure", { vertexColors: true }), PIECE_STENCIL));
  body.castShadow = true;
  g.add(body);
  return g;
}
