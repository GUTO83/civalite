// Markeringar på kartan: rutor en pjäs kan gå till (ljus ram), rutor den kan anfalla (röd ram)
// och den pulserande guldringen runt den markerade pjäsens fot.
import * as THREE from "three";
import { LAND_TOP } from "./terrain.js";
import { COLORS } from "./palette.js";

const K = COLORS.marker;

const hexShape = (rad, holeRad = 0) => {
  const pts = r => Array.from({ length: 7 }, (_, k) => { const a = Math.PI / 2 + k * Math.PI / 3; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const shape = new THREE.Shape();
  pts(rad).forEach(([x, z], k) => (k ? shape.lineTo(x, z) : shape.moveTo(x, z)));
  if (holeRad) { const hole = new THREE.Path(); pts(holeRad).forEach(([x, z], k) => (k ? hole.lineTo(x, z) : hole.moveTo(x, z))); shape.holes.push(hole); }
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(Math.PI / 2);
  return g;
};
// På kullar följer markeringarna marken (Gustafs beslut 2026-12-05): en sexkant (eller sexkantsram) delad i
// små trianglar, där varje hörn får markens höjd. heightAt(x, z) ger höjden i markeringens egna koordinater.
function hexSurface(rIn, rOut, rings, heightAt, lift) {
  const perEdge = 4, around = 6 * perEdge, pos = [], idx = [];
  const at = (r, t) => {   // punkt på sexkanten med radie r, t = 0…6 runt om
    const k = Math.floor(t) % 6, f = t - Math.floor(t);
    const a0 = Math.PI / 2 + k * Math.PI / 3, a1 = a0 + Math.PI / 3;
    return [(Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * r, (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * r];
  };
  for (let ring = 0; ring <= rings; ring++) {
    const r = rIn + (rOut - rIn) * ring / rings;
    for (let n = 0; n < around; n++) { const [x, z] = at(r, n / perEdge); pos.push(x, (heightAt(x, z) ?? 0) + lift, z); }
  }
  for (let ring = 0; ring < rings; ring++)
    for (let n = 0; n < around; n++) {
      const a = ring * around + n, b = ring * around + (n + 1) % around, c = a + around, d = b + around;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
// Lägger en platt (vågrät) geometri på marken: varje hörn får markens höjd + lift
function conform(geo, heightAt, lift) {
  const p = geo.attributes.position;
  for (let v = 0; v < p.count; v++) p.setY(v, (heightAt(p.getX(v), p.getZ(v)) ?? 0) + lift);
  p.needsUpdate = true;
  return geo;
}
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const FILL = hexShape(0.94), EDGE = hexShape(0.94, 0.84);
// streckad ram (kontrollzon): fyra streck per kant mellan radierna 0,84 och 0,94
const DASHED = (() => {
  const pos = [];
  const at = (r, t) => { const k = Math.floor(t) % 6, f = t - Math.floor(t), a0 = Math.PI / 2 + k * Math.PI / 3, a1 = a0 + Math.PI / 3;
    return [(Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * r, (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * r]; };
  for (let e = 0; e < 6; e++) for (let d = 0; d < 4; d++) {
    const t0 = e + (d + 0.2) / 4, t1 = e + (d + 0.75) / 4;
    const [ax, az] = at(0.84, t0), [bx, bz] = at(0.94, t0), [cx, cz] = at(0.84, t1), [dx, dz] = at(0.94, t1);
    pos.push(ax, 0, az, bx, 0, bz, cx, 0, cz, bx, 0, bz, dx, 0, dz, cx, 0, cz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
})();
// svag fyllning och tydlig ram per sorts markering
const MARKS = {
  reach: { fill: flat(K.reach, 0.22), edge: flat(K.reach, 0.85), y: 0.012 },
  attack: { fill: flat(K.attack, 0.2), edge: flat(K.attack, 0.95), y: 0.014 },
  // rutor man kan gå till inom en fientlig figurs kontrollzon: gul streckad ram (Gustafs önskemål 2026-12-13)
  zoc: { fill: flat(K.reach, 0.22), edge: flat(0xf2c230, 1), y: 0.012, dashed: true },
};

// En markerad ruta ("reach" eller "attack") med mitten i (x, z). heightAt(lx, lz): markens höjd på en kulle
// (från rutans mitt), annars null; då följer markeringen kullen.
export function makeTileMark(kind, x, z, heightAt = null) {
  const k = MARKS[kind];
  const g = new THREE.Group();
  const hill = heightAt && heightAt(0, 0) != null;
  const geos = k.dashed ? [hill ? hexSurface(0, 0.94, 6, heightAt, k.y) : FILL, hill ? conform(DASHED.clone(), heightAt, k.y + 0.002) : DASHED]
    : hill ? [hexSurface(0, 0.94, 6, heightAt, k.y), hexSurface(0.84, 0.94, 1, heightAt, k.y + 0.002)] : [FILL, EDGE];
  geos.forEach((geo, n) => {
    const m = Object.assign(new THREE.Mesh(geo, n ? k.edge : k.fill), { renderOrder: 3 });   // ovanpå gränserna
    if (hill) m.userData.ownGeometry = true;
    g.add(m);
  });
  g.position.set(x, hill ? 0 : LAND_TOP + k.y, z);
  return g;
}

// Landsättning (Gustafs önskemål 2026-12-17): en böjd pil som går från galärens sida av rutan upp i en båge och ner
// mot rutans mitt. (x, z): rutans mitt; (dx, dz): riktningen mot galären; heightAt som för makeTileMark.
const ARROW_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false });
export function makeLandingArrow(x, z, dx, dz, heightAt = null) {
  const len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len;
  const ground = (lx, lz) => (heightAt?.(lx, lz) ?? LAND_TOP) + 0.03;
  const a = new THREE.Vector3(ux * 0.62, ground(ux * 0.62, uz * 0.62), uz * 0.62);
  const b = new THREE.Vector3(ux * 0.08, ground(ux * 0.08, uz * 0.08) + 0.06, uz * 0.08);
  const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.32, 0));
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.028, 6), ARROW_MAT);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 10), ARROW_MAT);
  const tip = curve.getPoint(1), dir = curve.getTangent(1).normalize();
  head.position.copy(tip).addScaledVector(dir, 0.05);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  for (const m of [tube, head]) { m.renderOrder = 5; m.userData.ownGeometry = true; g.add(m); }
  g.position.set(x, 0, z);
  return g;
}

// Guldskenet runt den markerade pjäsens fot (sätts på modellen, så det följer med när den går). Ett helt varv i starkt guld med en ljus
// linje i mitten, som pulserar mjukt (Gustafs beslut 2026-12-24; ett ljus som löpte runt låg ute i v0.836–0.837). Målat på en duk
const RING_R = 0.86, RING_PX = 512;
function ringTexture() {
  const c = Object.assign(document.createElement("canvas"), { width: RING_PX, height: RING_PX }), x = c.getContext("2d"), m = RING_PX / 2, px = r => r / RING_R * m;
  const halo = (r, wide, strength, rgb = "255, 186, 30") => {   // sken som tonar ut från radien r, wide inåt och utåt
    const [a, b] = wide, g = x.createRadialGradient(m, m, px(r - a), m, m, px(r + b)), mid = a / (a + b);
    for (let n = 0; n <= 20; n++) { const t = n / 20, d = t < mid ? (mid - t) / mid : (t - mid) / (1 - mid); g.addColorStop(t, `rgba(${rgb}, ${strength * (1 - d) ** 1.8})`); }
    x.fillStyle = g; x.beginPath(); x.arc(m, m, px(r + b), 0, Math.PI * 2); x.moveTo(m + px(r - a), m); x.arc(m, m, px(r - a), 0, Math.PI * 2); x.fill("evenodd");
  };
  const line = (r, w, color) => { x.strokeStyle = color; x.lineWidth = px(w); x.beginPath(); x.arc(m, m, px(r), 0, Math.PI * 2); x.stroke(); };
  halo(0.41, [0.13, 0.44], 1, "255, 188, 14"); halo(0.41, [0.12, 0.3], 0.8, "255, 188, 14"); line(0.415, 0.105, "#ffb400"); line(0.415, 0.062, "#ffd94d"); line(0.415, 0.026, "#fffbe6");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const footRingGeo = () => new THREE.RingGeometry(0.28, RING_R, 64, 10).rotateX(-Math.PI / 2);
const RING_GEO = footRingGeo();
const RING_MAT = new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide,
  toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// groundAt(lx, lz): markens höjd i figurens egna koordinater på en kulle, annars null (då platt som förut)
export function makeFootRing(groundAt = null) {
  const hill = groundAt && groundAt(0, 0) != null;
  const ring = new THREE.Mesh(hill ? conform(footRingGeo(), groundAt, 0.046) : RING_GEO, RING_MAT);
  ring.position.y = hill ? 0 : 0.046;   // över boningens mark och över det gröna skenet (Gustafs beslut 2026-12-04)
  ring.renderOrder = 4;
  return ring;
}
// Markerad terrängruta (Gustafs önskemål 2026-12-24): samma guldsken som runt en markerad enhet, som en sexkant längs rutans kant. Bandet är delat i
// små trianglar som följer marken, som gränslinjerna. heightAt(lx, lz): markens höjd i en punkt, från rutans mitt, även strax utanför rutan
const TILE_IN = 0.56, TILE_LINE = 0.9, TILE_OUT = 1.1;
const TILE_MAT = (() => {
  const N = 256, c = Object.assign(document.createElement("canvas"), { width: 2, height: N }), x = c.getContext("2d"), y = r => (TILE_OUT - r) / (TILE_OUT - TILE_IN) * N;
  const halo = (strength, inward, outward) => {
    const g = x.createLinearGradient(0, y(TILE_LINE + outward), 0, y(TILE_LINE - inward)), mid = outward / (inward + outward);
    for (let n = 0; n <= 20; n++) { const t = n / 20, d = t < mid ? (mid - t) / mid : (t - mid) / (1 - mid); g.addColorStop(t, `rgba(255, 188, 14, ${strength * (1 - d) ** 1.8})`); }
    x.fillStyle = g; x.fillRect(0, y(TILE_LINE + outward), 2, y(TILE_LINE - inward) - y(TILE_LINE + outward));
  };
  const line = (w, color) => { x.fillStyle = color; x.fillRect(0, y(TILE_LINE + w / 2), 2, y(TILE_LINE - w / 2) - y(TILE_LINE + w / 2)); };
  halo(1, 0.33, 0.19); halo(0.8, 0.22, 0.13); line(0.105, "#ffb400"); line(0.062, "#ffd94d"); line(0.026, "#fffbe6");
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
})();
export function makeTileGlow(heightAt) {
  const RINGS = 9, EDGE_PARTS = 12, around = 6 * EDGE_PARTS, pos = [], uv = [], idx = [];
  for (let ring = 0; ring <= RINGS; ring++) for (let n = 0; n <= around; n++) {
    const v = ring / RINGS, r = TILE_IN + (TILE_OUT - TILE_IN) * v, t = n / EDGE_PARTS, k = Math.floor(t), f = t - k, a0 = Math.PI / 2 + k * Math.PI / 3, a1 = a0 + Math.PI / 3;
    const lx = (Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * r, lz = (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * r;
    pos.push(lx, heightAt(lx, lz) + 0.025, lz); uv.push(0.5, v);
    if (ring < RINGS && n < around) { const a = ring * (around + 1) + n, c = a + around + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const glow = new THREE.Mesh(g, TILE_MAT);
  glow.renderOrder = 10;
  glow.userData.ownGeometry = true;
  return glow;
}
// Skenet pulserar på 2,4 s, i samma takt som ljuset på knapparna (t = tid i sekunder). Aldrig svagt
export function pulseFootRing(t) { RING_MAT.opacity = TILE_MAT.opacity = 0.88 + 0.12 * Math.sin(t / 2.4 * Math.PI * 2); }

// Grönt sken under en egen figur som har minst 1 förflyttningspoäng kvar (Gustafs beslut 2026-12-04):
// en mjuk skiva som pulserar lätt (pulseMoveGlow varje bildruta)
const GLOW_GEO = new THREE.CircleGeometry(0.42, 40).rotateX(-Math.PI / 2);   // foten har radie 0,32: skenet sticker precis ut runt den
const GLOW_TEX = (() => {
  const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.78, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");   // fullt ut till fotens kant, sedan mjukt ut
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const GLOW_MAT = new THREE.MeshBasicMaterial({ color: K.moveGlow, map: GLOW_TEX, transparent: true, opacity: 0.6, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// groundAt som för guldringen: på en kulle följer skenet marken
export function makeMoveGlow(groundAt = null) {
  const hill = groundAt && groundAt(0, 0) != null;
  const m = new THREE.Mesh(hill ? conform(new THREE.RingGeometry(0, 0.42, 40, 6).rotateX(-Math.PI / 2), groundAt, 0.04) : GLOW_GEO, GLOW_MAT);
  m.position.y = hill ? 0 : 0.04;   // över boningens nertrampade mark (0,04 hög), så att det syns även på en boning
  m.renderOrder = 2;
  m.name = "moveGlow";
  return m;
}
export function pulseMoveGlow(t) {
  GLOW_MAT.opacity = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.2));
}
