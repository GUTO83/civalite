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
  expand: { fill: flat(K.expand, 0.28), edge: flat(K.expand, 0.95), y: 0.016 },   // rutor boningen kan utöka gränsen med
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

// Guldringen runt den markerade pjäsens fot (sätts på modellen, så den följer med när den går)
// Bred, klar guldring med mörk kant på båda sidor, så att den syns mot all mark (Gustafs önskemål 2026-12-22; förut 0,31–0,39 utan kant)
function footRingGeo() {
  const around = 48, pos = [], col = [], idx = [];
  for (const [r0, r1, hex] of [[0.315, 0.34, K.footRingEdge], [0.34, 0.455, K.footRing], [0.455, 0.485, K.footRingEdge]]) {
    const c = new THREE.Color(hex), base = pos.length / 3;
    for (const r of [r0, r1]) for (let n = 0; n < around; n++) {
      const v = n / around * Math.PI * 2;
      pos.push(Math.cos(v) * r, 0, Math.sin(v) * r); col.push(c.r, c.g, c.b);
    }
    for (let n = 0; n < around; n++) {
      const i = base + n, j = base + (n + 1) % around;
      idx.push(i, j, i + around, j, j + around, i + around);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
const RING_GEO = footRingGeo();
const RING_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide,
  toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// groundAt(lx, lz): markens höjd i figurens egna koordinater på en kulle, annars null (då platt som förut)
export function makeFootRing(groundAt = null) {
  const hill = groundAt && groundAt(0, 0) != null;
  const ring = new THREE.Mesh(hill ? conform(footRingGeo(), groundAt, 0.046) : RING_GEO, RING_MAT);
  ring.position.y = hill ? 0 : 0.046;   // över boningens mark och över det gröna skenet (Gustafs beslut 2026-12-04)
  ring.renderOrder = 4;
  return ring;
}
// Pulsen (t = tid i sekunder)
export function pulseFootRing(ring, t) {
  const k = 0.5 + 0.5 * Math.sin(t * 3.2);
  ring.scale.setScalar(1 + 0.12 * k);
  RING_MAT.opacity = 0.85 + 0.15 * k;   // aldrig svag: pulsen syns mest på storleken
}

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
