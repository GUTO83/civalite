// Jordplattan under boningar och utvinningar: enfärgad, med lite mjuk kant och rundade hörn (Gustafs beslut 2026-12-23).
import * as THREE from "three";
import { COLORS, material, tone } from "./palette.js";

const C = COLORS.city;
export const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const SOOT = new THREE.Color(0x3d3630);
let groundMat = null;   // delas av alla plattor

// Sexkant (spetsen åt +z som rutorna) delad i små trianglar där varje hörn får markens höjd + lift (som hexSurface i markers.js)
// skip(x, z): trianglar vars mitt ska utelämnas (där en flod rinner genom byn)
// keep(x, z): > 0 där ytan ska finnas (null: överallt). Trianglar som korsar gränsen klipps längs den (punkten letas fram
// på kanten), så att kanten mot t.ex. floden blir jämn i stället för taggig (Gustafs önskemål 2026-12-16).
// radii: ringarnas avstånd från mitten (0–1) i stället för jämnt fördelade; bend(x, z): böjer om formen (runda hörn)
export function conformedHex(r, rings, heightAt, lift, keep = null, perEdge = 4, radii = null, bend = null) {
  if (radii) rings = radii.length;
  const around = 6 * perEdge, xz = [[0, 0]];
  const pt = (rad, t) => {
    const k = Math.floor(t) % 6, f = t - Math.floor(t), a0 = Math.PI / 2 + k * Math.PI / 3, a1 = a0 + Math.PI / 3;
    return [(Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * rad, (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * rad];
  };
  for (let ring = 1; ring <= rings; ring++)
    for (let n = 0; n < around; n++) { const p = pt(r * (radii ? radii[ring - 1] : ring / rings), n / perEdge); xz.push(bend ? bend(p) : p); }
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

// Hur bred den mjuka kanten är, och hur kantig plattan är (stort p: sexkant, litet: rund)
export const PLATE_FADE = 0.06;
export const TOWN_R = 0.693;   // boningens platta: från mitten till sidan
const NORMALS = [0, 1, 2, 3, 4, 5].map(k => [Math.cos(k * Math.PI / 3), Math.sin(k * Math.PI / 3)]);
const plateNorm = (x, z, p) => NORMALS.reduce((s, [nx, nz]) => s + Math.max(0, x * nx + z * nz) ** p, 0) ** (1 / p);
// Hur mycket av boningens platta som ligger över punkten (0–1), med samma mjuka kant
export const townCover = (x, z) => 1 - step(TOWN_R - PLATE_FADE / 2, TOWN_R + PLATE_FADE / 2, plateNorm(x, z, 14));
// at(x, z): markens höjd. r: från mitten till sidan. p: formen (plateNorm). keep(x, z) > 0: där plattan får finnas (null: överallt).
// spot: { r, color } en fläck i mitten i en annan färg (stenbrottets grus), också med mjuk kant. dim(x, z): 0–1, tonar bort plattan.
// Genomskinligheten ligger i hörnens färg (r, g, b, a).
export function groundPlate({ at, r, color, lift, p = 14, keep = null, spot = null, dim = null, fine = false }) {
  const fade = PLATE_FADE, outer = r + fade / 2, inner = r - fade / 2;
  const n = Math.max(3, Math.ceil(inner / (fine ? 0.05 : 0.12)));
  const radii = [...Array.from({ length: n }, (_, k) => inner * (k + 1) / n), ...[1, 2, 3, 4].map(k => inner + fade * k / 4),
    ...(spot ? [-0.5, 0, 0.5].map(k => spot.r + k * fade) : [])].sort((a, b) => a - b).map(v => v / outer);
  const bend = ([x, z]) => { const k = plateNorm(x, z, 200) / (plateNorm(x, z, p) || 1); return [x * k, z * k]; };
  // hörnen i conformedHex räknas från spetsen: outer är avståndet till sidan
  const geo = conformedHex(outer / Math.cos(Math.PI / 6), 0, at, lift, keep, fine ? 12 : 8, radii, bend);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 4), c = new THREE.Color(), base = new THREE.Color(tone(color)), mid = spot && new THREE.Color(tone(spot.color));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = plateNorm(x, z, p);
    c.copy(base);
    if (spot) c.lerp(mid, 1 - step(spot.r - fade / 2, spot.r + fade / 2, d));
    col.set([c.r, c.g, c.b, (1 - step(inner, outer, d)) * (dim ? dim(x, z) : 1)], i * 4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  groundMat ??= material(0xffffff, "ground", { vertexColors: true, transparent: true, depthWrite: false });
  const m = new THREE.Mesh(geo, groundMat);
  m.renderOrder = 1;   // efter terrängen, före gränser, sken och markeringar
  m.receiveShadow = true;
  return m;
}
export const plateColor = (kind, ruined) => { const c = new THREE.Color(kind === "camp" ? COLORS.building.plot : kind === "gravel" ? COLORS.building.pit : C.trampled);
  return (ruined ? c.lerp(SOOT, kind === "city" ? 0.35 : 0.45) : c).getHex(); };
