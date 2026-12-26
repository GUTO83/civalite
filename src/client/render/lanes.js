// Sjövägen på en vattenruta (Gustafs val C 2026-12-26, efter provbild): en ljus farled med bojar längs kanterna, och en träbrygga där den når land.
// Två former per ruta: farleden (genomskinlig) och det fasta (bojar och bryggor) i ett stycke.
import * as THREE from "three";
import { shape } from "./traffic.js";
import { material, overlayMaterial, PIECE_STENCIL } from "./palette.js";

const EDGE = Math.sqrt(3) / 2, HALF = 0.13, SIDE = 0.17, LIFT = 0.012, SHORE = 0.8;   // rutans kant från mitten, halva farledens bredd, bojarna från mittlinjen
let solid = null, water = null;

// Böjen från kant till kant (samma som båtarna följer, traffic.js)
const bend = (a, b, t) => { const u = 1 - t; return [u * u * a[0] + t * t * b[0], u * u * a[1] + t * t * b[1]]; };
function ribbon(points) {
  const pos = [], idx = [];
  points.forEach(([x, z], k) => {
    const p = points[Math.max(0, k - 1)], n = points[Math.min(points.length - 1, k + 1)], l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, sx = -(n[1] - p[1]) / l * HALF, sz = (n[0] - p[0]) / l * HALF;
    pos.push(x + sx, LIFT, z + sz, x - sx, LIFT, z - sz);
    if (k) idx.push(2 * k - 2, 2 * k, 2 * k - 1, 2 * k - 1, 2 * k, 2 * k + 1);
  });
  return [pos, idx];
}
// Ett kors av armar från rutans mitt, som en enda yta så att det genomskinliga inte dubbleras där de möts
function star(arms) {
  const dirs = arms.map(a => ({ at: Math.atan2(a.z, a.x), far: a.far })), full = 2 * Math.PI, turn = v => ((v % full) + full) % full;
  const angles = Array.from({ length: 36 }, (_, k) => k * full / 36);
  for (const d of dirs) { const w = Math.atan(HALF / d.far); angles.push(d.at - w, d.at + w, d.at - Math.PI / 2, d.at + Math.PI / 2); for (const e of dirs) angles.push((d.at + e.at) / 2, (d.at + e.at) / 2 + Math.PI); }
  const list = [...new Set(angles.map(a => Math.round(turn(a) * 1e6) / 1e6))].sort((a, b) => a - b), pos = [0, LIFT, 0], idx = [];
  list.forEach((a, k) => {
    let r = HALF;
    for (const d of dirs) { const off = Math.abs(Math.atan2(Math.sin(a - d.at), Math.cos(a - d.at))); if (off < Math.PI / 2) r = Math.max(r, Math.min(d.far / Math.cos(off), HALF / Math.max(1e-6, Math.sin(off)))); }
    pos.push(Math.cos(a) * r, LIFT, Math.sin(a) * r);
    idx.push(0, 1 + (k + 1) % list.length, 1 + k);
  });
  return [pos, idx];
}
// arms: [{ x, z (riktningen, längd 1), shore: mot land }]. jetty false: ingen brygga (där hamnen redan har en)
export function makeLane(arms, { jetty = true } = {}) {
  const g = new THREE.Group(), ways = arms.map(a => ({ ...a, far: a.shore ? SHORE : EDGE })), ends = ways.map(a => [a.x * a.far, a.z * a.far]);
  const [pos, idx] = ways.length === 2 ? ribbon(Array.from({ length: 17 }, (_, k) => bend(ends[0], ends[1], k / 16))) : star(ways);
  const flat = new THREE.BufferGeometry();
  flat.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  flat.setIndex(idx);
  water ??= overlayMaterial(0xe6f7ff, 0.42, { side: THREE.DoubleSide });
  g.add(new THREE.Mesh(flat, water));
  // bojparen: ett på var arm, vid sidan av figuren som kan stå på rutan
  const pairs = ways.length === 2 ? [0.24, 0.76].map(t => { const [x, z] = bend(ends[0], ends[1], t), [x2, z2] = bend(ends[0], ends[1], t + 0.01), l = Math.hypot(x2 - x, z2 - z); return [x, z, (x2 - x) / l, (z2 - z) / l]; })
    : ways.length ? ways.map(a => [a.x * 0.46, a.z * 0.46, a.x, a.z]) : [[-0.42, 0, 1, 0], [0.42, 0, 1, 0]];
  const body = new THREE.Mesh(shape(put => {
    for (const [x, z, dx, dz] of pairs) for (const s of [-SIDE, SIDE]) {
      const bx = x - dz * s, bz = z + dx * s;
      put(new THREE.CylinderGeometry(0.036, 0.05, 0.05, 8), "#8a5a2e", bx, 0.018, bz);
      put(new THREE.ConeGeometry(0.036, 0.105, 8), "#d8452f", bx, 0.095, bz);
      put(new THREE.IcosahedronGeometry(0.022, 0), "#fff6e0", bx, 0.152, bz);
    }
    for (const a of jetty ? ways.filter(w => w.shore) : []) {   // plankor från stranden ut till ett tvärstycke, på pålar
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
