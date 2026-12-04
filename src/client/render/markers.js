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
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const FILL = hexShape(0.94), EDGE = hexShape(0.94, 0.84);
// svag fyllning och tydlig ram per sorts markering
const MARKS = {
  reach: { fill: flat(K.reach, 0.22), edge: flat(K.reach, 0.85), y: 0.012 },
  attack: { fill: flat(K.attack, 0.2), edge: flat(K.attack, 0.95), y: 0.014 },
  expand: { fill: flat(K.expand, 0.28), edge: flat(K.expand, 0.95), y: 0.016 },   // rutor boningen kan utöka gränsen med
};

// En markerad ruta ("reach" eller "attack") med mitten i (x, z)
export function makeTileMark(kind, x, z) {
  const k = MARKS[kind];
  const g = new THREE.Group();
  for (const [geo, mat] of [[FILL, k.fill], [EDGE, k.edge]]) g.add(Object.assign(new THREE.Mesh(geo, mat), { renderOrder: 3 }));   // ovanpå gränserna
  g.position.set(x, LAND_TOP + k.y, z);
  return g;
}

// Guldringen runt den markerade pjäsens fot (sätts på modellen, så den följer med när den går)
const RING_GEO = new THREE.RingGeometry(0.31, 0.39, 40).rotateX(-Math.PI / 2);
const RING_MAT = new THREE.MeshBasicMaterial({ color: K.footRing, transparent: true, opacity: 0.85, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export function makeFootRing() {
  const ring = new THREE.Mesh(RING_GEO, RING_MAT);
  ring.position.y = 0.046;   // över boningens mark och över det gröna skenet (Gustafs beslut 2026-12-04)
  ring.renderOrder = 4;
  return ring;
}
// Pulsen (t = tid i sekunder)
export function pulseFootRing(ring, t) {
  const k = 0.5 + 0.5 * Math.sin(t * 3.2);
  ring.scale.setScalar(1 + 0.07 * k);
  RING_MAT.opacity = 0.55 + 0.4 * k;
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
export function makeMoveGlow() {
  const m = new THREE.Mesh(GLOW_GEO, GLOW_MAT);
  m.position.y = 0.04;   // över boningens nertrampade mark (0,04 hög), så att det syns även på en boning
  m.renderOrder = 2;
  m.name = "moveGlow";
  return m;
}
export function pulseMoveGlow(t) {
  GLOW_MAT.opacity = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.2));
}
