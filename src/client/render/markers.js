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
  ring.position.y = 0.012;
  ring.renderOrder = 3;
  return ring;
}
// Pulsen (t = tid i sekunder)
export function pulseFootRing(ring, t) {
  const k = 0.5 + 0.5 * Math.sin(t * 3.2);
  ring.scale.setScalar(1 + 0.07 * k);
  RING_MAT.opacity = 0.55 + 0.4 * k;
}
