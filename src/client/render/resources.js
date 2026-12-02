// Lågpolygonmodeller för resurserna på kartan (resources.js). Varje modell är en Group som
// står på y = 0 och är ungefär 0,25 hög; den ställs i ett hörn av rutan så att pjäser i
// mitten syns. Formen väljs med look.model och huvudfärgen med look.color, så att en ny
// resurs kan låna en befintlig form med en annan färg.
import * as THREE from "three";

const mats = new Map();
const mat = color => {
  if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }));
  return mats.get(color);
};
const geos = new Map();
const geo = (k, make) => { if (!geos.has(k)) geos.set(k, make()); return geos.get(k); };
function part(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  return m;
}
const darker = (c, k = 0.7) => new THREE.Color(c).multiplyScalar(k).getHex();

const MODELS = {
  // Kärve: strån bundna på mitten, med ett band
  sheaf(color) {
    const g = new THREE.Group();
    const straw = geo("straw", () => new THREE.CylinderGeometry(0.012, 0.012, 0.26, 4));
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, r = 0.03 + (k % 3) * 0.012;
      g.add(part(straw, color, Math.cos(a) * r, 0.13, Math.sin(a) * r, Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25));
    }
    const head = geo("grainHead", () => new THREE.ConeGeometry(0.03, 0.08, 5));
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9;
      g.add(part(head, darker(color, 0.92), Math.cos(a) * 0.06, 0.28, Math.sin(a) * 0.06, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5));
    }
    g.add(part(geo("band", () => new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8)), 0x8a5a2b, 0, 0.12, 0));
    return g;
  },
  // Vilt: en liten hjort med horn
  deer(color) {
    const g = new THREE.Group();
    const box = (w, h, d) => geo(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
    g.add(part(box(0.07, 0.07, 0.17), color, 0, 0.13, 0));                       // kropp
    for (const [x, z] of [[-0.025, 0.06], [0.025, 0.06], [-0.025, -0.06], [0.025, -0.06]])
      g.add(part(box(0.018, 0.1, 0.018), darker(color), x, 0.05, z));            // ben
    g.add(part(box(0.04, 0.09, 0.04), color, 0, 0.2, 0.08, -0.4, 0, 0));          // hals
    g.add(part(box(0.045, 0.045, 0.07), color, 0, 0.25, 0.115));                   // huvud
    const horn = geo("horn", () => new THREE.CylinderGeometry(0.006, 0.008, 0.08, 3));
    for (const s of [-1, 1]) {
      g.add(part(horn, 0xd9c8a6, s * 0.02, 0.3, 0.1, 0, 0, -s * 0.4));
      g.add(part(horn, 0xd9c8a6, s * 0.035, 0.32, 0.12, 0.6, 0, -s * 0.2));
    }
    g.add(part(box(0.03, 0.03, 0.02), 0xf2ece0, 0, 0.15, -0.09));                  // vit svans
    g.rotation.y = 0.6;
    return g;
  },
  // Sten: några kantiga block
  stones(color) {
    const g = new THREE.Group();
    const rock = geo("stone", () => new THREE.DodecahedronGeometry(0.07, 0));
    for (const [x, z, s, c] of [[0, 0, 1.2, 1], [0.09, 0.05, 0.85, 0.85], [-0.08, 0.06, 0.75, 0.92], [0.02, -0.08, 0.7, 0.8]]) {
      const m = part(rock, darker(color, c), x, 0.05 * s, z, x * 5, z * 7, s);
      m.scale.set(s, s * 0.8, s);
      g.add(m);
    }
    return g;
  },
  // Skärvor: vassa, spetsiga stenflisor (t.ex. flinta)
  shards(color) {
    const g = new THREE.Group();
    const shard = geo("shard", () => new THREE.TetrahedronGeometry(0.07, 0));
    for (const [x, z, s, ry, c] of [[0, 0, 1.3, 0.3, 1], [0.08, 0.05, 0.9, 1.4, 1.25], [-0.07, 0.05, 0.8, 2.2, 0.85], [0.03, -0.07, 0.75, 0.9, 1.15]]) {
      const m = part(shard, darker(color, c), x, 0.05 * s, z, 0.4, ry, 0.2);
      m.scale.set(s * 0.8, s * 1.4, s * 0.8);
      g.add(m);
    }
    return g;
  },
  // Fisk: en fisk som hoppar ur vattnet
  fish(color) {
    const g = new THREE.Group();
    const body = part(geo("fishBody", () => new THREE.IcosahedronGeometry(0.06, 0)), color, 0, 0.12, 0);
    body.scale.set(0.55, 0.8, 1.7);
    g.add(body);
    g.add(part(geo("fishTail", () => new THREE.ConeGeometry(0.05, 0.07, 4)), darker(color, 0.8), 0, 0.12, -0.12, -Math.PI / 2, 0, 0));
    g.add(part(geo("fishFin", () => new THREE.ConeGeometry(0.02, 0.05, 3)), darker(color, 0.8), 0, 0.17, 0, 0, 0, 0));
    g.rotation.set(-0.5, 0.8, 0);
    const ring = new THREE.Mesh(geo("splash", () => new THREE.RingGeometry(0.07, 0.1, 10)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.04, 0.005, -0.06);
    const out = new THREE.Group();
    out.add(g, ring);
    return out;
  },
};

// Markering för en förädlad ruta: ett litet trästaket med en grind
export function makeImprovementMarker() {
  const g = new THREE.Group();
  const WOODC = 0x8a5e34;
  const post = geo("fencePost", () => new THREE.BoxGeometry(0.025, 0.11, 0.025));
  const rail = geo("fenceRail", () => new THREE.BoxGeometry(0.2, 0.016, 0.016));
  for (const x of [-0.1, 0, 0.1]) g.add(part(post, WOODC, x, 0.055, 0));
  g.add(part(rail, darker(WOODC, 0.9), 0, 0.08, 0.01));
  g.add(part(rail, darker(WOODC, 0.9), 0, 0.04, 0.01));
  g.rotation.y = 0.5;
  return g;
}

// Modellen för en resurs, eller null om formen saknas
export function makeResourceModel(look) {
  const make = MODELS[look?.model];
  return make ? make(look.color ?? 0xcccccc) : null;
}
