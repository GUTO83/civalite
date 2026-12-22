// Mjuk mark: den trampade jorden under boningar och utvinningar, som tonar ut i terrängen med en ojämn kant.
import * as THREE from "three";
import { COLORS, material, tone } from "./palette.js";

const C = COLORS.city;
export const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const groundNoise = (x, z) => 0.5 * Math.sin(x * 7.1 + z * 3.3 + 1) + 0.3 * Math.sin(z * 11.3 - x * 5.2) + 0.2 * Math.sin(x * 17 + z * 13.7 + 2);
const CHARRED = new THREE.Color(0x231d19), SOOT = new THREE.Color(0x3d3630);
const mixed = (c, to, k) => new THREE.Color(tone(new THREE.Color(c).lerp(to, k).getHex()));
let groundMat = null;   // delas av all mjuk mark

// Sexkant (spetsen åt +z som rutorna) delad i små trianglar där varje hörn får markens höjd + lift (som hexSurface i markers.js)
// skip(x, z): trianglar vars mitt ska utelämnas (där en flod rinner genom byn)
// keep(x, z): > 0 där ytan ska finnas (null: överallt). Trianglar som korsar gränsen klipps längs den (punkten letas fram
// på kanten), så att kanten mot t.ex. floden blir jämn i stället för taggig (Gustafs önskemål 2026-12-16).
export function conformedHex(r, rings, heightAt, lift, keep = null, perEdge = 4) {
  const around = 6 * perEdge, xz = [[0, 0]];
  const pt = (rad, t) => {
    const k = Math.floor(t) % 6, f = t - Math.floor(t), a0 = Math.PI / 2 + k * Math.PI / 3, a1 = a0 + Math.PI / 3;
    return [(Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * rad, (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * rad];
  };
  for (let ring = 1; ring <= rings; ring++)
    for (let n = 0; n < around; n++) xz.push(pt(r * ring / rings, n / perEdge));
  const v = (ring, n) => (ring === 0 ? 0 : 1 + (ring - 1) * around + (n % around));
  const val = xz.map(([x, z]) => (keep ? keep(x, z) : 1));
  const pos = [];
  const put = ([x, z]) => pos.push(x, heightAt(x, z) + lift, z);
  // gränspunkten mellan en punkt som finns (a) och en som inte gör det (b)
  const cut = (a, b) => {
    let lo = a, hi = b;
    for (let k = 0; k < 10; k++) {
      const m = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
      if (keep(m[0], m[1]) > 0) lo = m; else hi = m;
    }
    return lo;
  };
  const tri = (p, q, s) => {
    const ids = [p, q, s], inside = ids.map(i => val[i] > 0), n = inside.filter(Boolean).length;
    if (n === 3) { ids.forEach(i => put(xz[i])); return; }
    if (n === 0) return;
    // vrid så att hörnen behåller sin ordning (samma framsida)
    const ok = () => (n === 1 ? inside[0] : !inside[2]);   // n 1: A finns; n 2: C finns inte
    while (!ok()) { ids.push(ids.shift()); inside.push(inside.shift()); }
    const [A, B, C] = ids.map(i => xz[i]);
    if (n === 1) { [A, cut(A, B), cut(A, C)].forEach(put); return; }   // bara A finns
    const ab = cut(A, C), bc = cut(B, C);   // A och B finns, C inte
    [A, B, bc].forEach(put); [A, bc, ab].forEach(put);
  };
  for (let ring = 0; ring < rings; ring++)
    for (let n = 0; n < around; n++) {
      if (ring === 0) { tri(0, v(1, n + 1), v(1, n)); continue; }
      const a = v(ring, n), b = v(ring, n + 1), c = v(ring + 1, n), d = v(ring + 1, n + 1);
      tri(a, b, c); tri(b, d, c);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

// at(x, z): markens höjd. keep(x, z) > 0: där marken får finnas (null: överallt). cover(x, z, brus): hur tät jorden är, 0–1.
// lightAt(x, z): hur ljus och upptrampad den är, 0–1. ruined: sot runt det som brunnit, sootAt = [[x, z, radie]].
// seed flyttar mönstret, så att rutorna inte ser likadana ut. Genomskinligheten ligger i hörnens färg (r, g, b, a).
export function softGround({ at, cover, lift, keep = null, lightAt, ruined = false, sootAt = [], fine = false, seed = 0 }) {
  const geo = conformedHex(0.98, fine ? 20 : 16, at, lift, keep, fine ? 12 : 8);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 4), c = new THREE.Color();
  const base = mixed(C.trampled, SOOT, ruined ? 0.2 : 0), light = new THREE.Color(tone(C.path)), soot = mixed(C.trampled, CHARRED, 0.75);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), n = groundNoise(x + seed, z - seed);
    c.copy(base).multiplyScalar(0.94 + 0.1 * n);
    if (ruined) c.lerp(soot, 0.6 * (1 - step(-0.1, 0.14, Math.min(...sootAt.map(([hx, hz, r]) => Math.hypot(x - hx, z - hz) - r)) + n * 0.06)));
    else c.lerp(light, 0.35 * (0.5 + 0.5 * groundNoise(x * 1.7 + 3 + seed, z * 1.7)) * lightAt(x, z));
    col.set([c.r, c.g, c.b, 0.96 * cover(x, z, n)], i * 4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  groundMat ??= material(0xffffff, "ground", { vertexColors: true, transparent: true, depthWrite: false });
  const m = new THREE.Mesh(geo, groundMat);
  m.renderOrder = 1;   // efter terrängen, före gränser, sken och markeringar
  m.receiveShadow = true;
  return m;
}
