// Kartan i 3D: sexkantiga brickor, träd, kullar, berg och resurser i lågpolygonstil.
// Allt av samma sort ritas med instansering, så att även stora kartor går snabbt.
import * as THREE from "three";
import { toWorld, DIRS } from "../../shared/hex.js";
import { gridOf } from "../../shared/grid.js";
import { makeRng } from "../../shared/rng.js";
import { terrainInfo, isSea, FEATURES } from "../../shared/terrain.js";
import { resourceInfo } from "../../shared/resources.js";
import { makeResourceModel, makeImprovementMarker } from "./resources.js";

const SQ3 = Math.sqrt(3);
export const LAND_TOP = 0.3;
const WATER_TOP = { shallow: -0.06, deep: -0.22 };

// Höjden där en pjäs eller stad står på en ruta (look.lift i terrain.js, t.ex. på kullar)
// Ytans höjd på en ruta, t.ex. för gränser som ritas på marken. På vatten: ovanför havsytans
// vågor (havet i scene.js ligger på 0,12 och vågorna går upp ungefär 0,06).
const SEA_SURFACE = 0.19;
export const surfaceHeight = terrain => (terrainInfo(terrain).sea ? SEA_SURFACE : LAND_TOP);
export const standHeight = terrain => LAND_TOP + (terrainInfo(terrain).look?.lift ?? 0);

// Färger och utseende per terrängtyp finns i src/shared/terrain.js (look)

// Är (x, z) inne i en hexagon med omkrets-radie `rad` (spets i z-led)?
const inHex = (x, z, rad) => Math.abs(x) <= rad * SQ3 / 2 && Math.abs(z) + Math.abs(x) / SQ3 <= rad;

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, flatShading: true, ...extra });

const GEO = {
  prism: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1); g.translate(0, 0.5, 0); return g; })(),
  tuft: (() => { const g = new THREE.ConeGeometry(0.035, 0.12, 4); g.translate(0, 0.06, 0); return g; })(),
  flower: new THREE.IcosahedronGeometry(0.022, 0),
  trunk: (() => { const g = new THREE.CylinderGeometry(0.025, 0.035, 0.16, 5); g.translate(0, 0.08, 0); return g; })(),
  pineLow: (() => { const g = new THREE.ConeGeometry(0.17, 0.26, 6); g.translate(0, 0.25, 0); return g; })(),
  pineHigh: (() => { const g = new THREE.ConeGeometry(0.12, 0.22, 6); g.translate(0, 0.39, 0); return g; })(),
  crown: (() => { const g = new THREE.IcosahedronGeometry(0.16, 0); g.translate(0, 0.3, 0); return g; })(),
  mound: (() => { const g = new THREE.IcosahedronGeometry(1, 1); g.translate(0, -0.25, 0); return g; })(),
  rock: new THREE.DodecahedronGeometry(0.07, 0),
  peak: (() => { const g = new THREE.ConeGeometry(1, 1, 5); g.translate(0, 0.5, 0); return g; })(),
  puff: new THREE.IcosahedronGeometry(1, 0),
  riverBand: new THREE.BoxGeometry(1, 1, 1),
  riverPool: new THREE.CylinderGeometry(1, 1, 1, 10),
};

const MAT = {
  tile: mat(0xffffff),
  tuft: mat(0xffffff),
  flower: mat(0xffffff),
  trunk: mat(0x6b4a2c),
  needles: mat(0xffffff),
  leaves: mat(0xffffff),
  mound: mat(0xffffff),
  rock: mat(0x9a968c),
  river: mat(FEATURES.river?.look?.color ?? 0x4fa3c7, { roughness: 0.35, metalness: 0.05 }),
  peak: mat(0xffffff),
  // molnen lyser lite av sig själva, så att kanterna inte blir mörka som klippor
  cloud: mat(0xffffff, { roughness: 1, emissive: 0x6f767c }),
};
export const CLOUD_TOP = 0.62;
const CLOUD_MARGIN = 8;   // så många rutor utanför kartan som också täcks av moln

function instanced(geo, material, items, { cast = true, receive = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
  mesh.count = items.length;
  const color = new THREE.Color();
  items.forEach((it, i) => {
    mesh.setMatrixAt(i, it.m);
    mesh.setColorAt(i, color.set(it.c ?? 0xffffff));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.computeBoundingSphere();
  return mesh;
}

const tmp = new THREE.Object3D();
function matrix(x, y, z, sx = 1, sy = sx, sz = sx, ry = 0) {
  tmp.position.set(x, y, z);
  tmp.rotation.set(0, ry, 0);
  tmp.scale.set(sx, sy, sz);
  tmp.updateMatrix();
  return tmp.matrix.clone();
}

// Bygger kartan. Med `revealed` (en Set med rutindex) ritas bara de rutorna; resten,
// och ett band utanför kartan, täcks av moln så att världens form inte syns.
// map.terrain får innehålla null för rutor spelaren inte känner till.
// Varje ruta har egen slump (från decoSalt och koordinaten), så att träd och stenar
// står kvar på samma ställe när mer av kartan avslöjas.
export function buildTerrain(map, { revealed = null, decoSalt = 1 } = {}) {
  const grid = gridOf(map);
  let rng = Math.random;
  const tileRng = (q, r) => { rng = makeRng((Math.imul(q, 73856093) ^ Math.imul(r, 19349663) ^ decoSalt) >>> 0); riverSegs = []; };
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const group = new THREE.Group();

  const isLand = i => map.terrain[i] != null && !isSea(map.terrain[i]);
  const touchesLand = i => grid.neighbors(i).some(({ j }) => j !== undefined && isLand(j));

  const tiles = [], tufts = [], flowers = [], trunks = [], pinesLow = [], pinesHigh = [], crowns = [], mounds = [], rocks = [], peaks = [];
  const clouds = [], puffs = [], riverBands = [], riverPools = [];
  // Floden på en ruta: sträckor från mitten till kanten mot varje riktning den går
  const RIVER_W = 0.2, RIVER_Y = LAND_TOP + 0.012;
  const edgeMid = d => { const w = toWorld(DIRS[d][0], DIRS[d][1]); return [w.x / 2, w.z / 2]; };
  let riverSegs = [];
  const nearRiver = (x, z) => riverSegs.some(([ex, ez]) => {
    const t = Math.max(0, Math.min(1, (x * ex + z * ez) / (ex * ex + ez * ez)));
    return Math.hypot(x - ex * t, z - ez * t) < RIVER_W / 2 + 0.09;
  });
  const isShown = i => !revealed || revealed.has(i);
  const addCloud = (x, z) => {
    clouds.push({ m: matrix(x, -0.3, z, 1, CLOUD_TOP + 0.3, 1), c: pick([0xe9eef2, 0xe2e8ed, 0xeef2f5]) });
    // tussar som sticker ut över kanten och bryter de raka linjerna
    for (const [dx, dz] of spots(3, 0, 0.9)) {
      const r = 0.34 + rng() * 0.26;
      puffs.push({ m: matrix(x + dx, CLOUD_TOP - 0.05, z + dz, r, r * 0.5, r, rng() * 6), c: pick([0xf6f8fa, 0xeef2f5, 0xe8edf1]) });
    }
  };

  // Slumpar punkter i en ring runt mitten, så att pjäser i mitten syns
  const spots = (n, minR, maxR) => {
    const out = [];
    for (let t = 0; t < 200 && out.length < n; t++) {
      const x = (rng() * 2 - 1) * maxR, z = (rng() * 2 - 1) * maxR;
      const d = Math.hypot(x, z);
      if (d < minR || !inHex(x, z, maxR) || nearRiver(x, z)) continue;
      if (out.some(([a, b]) => Math.hypot(a - x, b - z) < 0.17)) continue;
      out.push([x, z]);
    }
    return out;
  };

  for (let i = 0; i < grid.count; i++) {
    const h = grid.coord(i);
    const t = map.terrain[i];
    const { x, z } = grid.pos(h.q, h.r);
    tileRng(h.q, h.r);
    if (!isShown(i) || t == null) { addCloud(x, z); continue; }
    const look = terrainInfo(t).look ?? {};
    if (isSea(t)) {
      const kind = touchesLand(i) ? "shallow" : "deep";
      tiles.push({ i, m: matrix(x, -0.3, z, 1, WATER_TOP[kind] + 0.3, 1), c: pick(look[kind] ?? [0x3c8fbf]) });
      continue;
    }
    tiles.push({ i, m: matrix(x, -0.3, z, 1, LAND_TOP + 0.3, 1), c: pick(look.colors ?? [0x9a9a8e]) });
    const y = LAND_TOP;

    // Flod: ett vattenband från mitten mot varje riktning, och en rund pöl i mitten som binder ihop
    riverSegs = (map.rivers?.[i] ?? []).map(edgeMid);
    if (riverSegs.length) {
      for (const [ex, ez] of riverSegs) {
        const len = Math.hypot(ex, ez);
        riverBands.push({ m: matrix(x + ex / 2, RIVER_Y - 0.01, z + ez / 2, RIVER_W, 0.02, len, Math.atan2(ex, ez)) });
      }
      riverPools.push({ m: matrix(x, RIVER_Y - 0.01, z, RIVER_W / 2, 0.02, RIVER_W / 2) });
    }

    if (look.decor === "grass") {
      for (const [dx, dz] of spots(7, 0.3, 0.88))
        tufts.push({ m: matrix(x + dx, y, z + dz, 0.8 + rng() * 0.6, 0.7 + rng() * 0.8, 0.8 + rng() * 0.6, rng() * 6), c: pick([0x6f9b3d, 0x7ea646, 0x8aae4a]) });
      for (const [dx, dz] of spots(rng() < 0.5 ? 2 : 0, 0.35, 0.85))
        flowers.push({ m: matrix(x + dx, y + 0.03, z + dz), c: pick([0xf4e27a, 0xffffff, 0xe9a0c8]) });
    } else if (look.decor === "trees") {
      for (const [dx, dz] of spots(6, 0.32, 0.86)) {
        const s = 0.85 + rng() * 0.45, px = x + dx, pz = z + dz, ry = rng() * 6;
        trunks.push({ m: matrix(px, y, pz, s, s, s) });
        if (rng() < 0.65) {
          const c = pick([0x2f6b3a, 0x376f3c, 0x2c6034]);
          pinesLow.push({ m: matrix(px, y, pz, s, s, s, ry), c });
          pinesHigh.push({ m: matrix(px, y, pz, s, s, s, ry), c });
        } else {
          crowns.push({ m: matrix(px, y, pz, s, s * (0.9 + rng() * 0.3), s, ry), c: pick([0x5c9a3e, 0x6aa244, 0x7aa84a]) });
        }
      }
    } else if (look.decor === "hills") {
      // en hög kulle i mitten (där pjäsen står) och en eller två lägre bredvid
      mounds.push({ m: matrix(x, y, z, 0.6, 0.42, 0.6, rng() * 6), c: pick([0x7f9a48, 0x88a24e, 0x7a9443]) });
      for (const [dx, dz] of spots(1 + Math.floor(rng() * 2), 0.55, 0.7))
        mounds.push({ m: matrix(x + dx, y, z + dz, 0.32, 0.26, 0.32, rng() * 6), c: pick([0x8aa451, 0x93aa57]) });
      for (const [dx, dz] of spots(2, 0.62, 0.86))
        rocks.push({ m: matrix(x + dx, y + 0.02, z + dz, 0.8 + rng() * 0.6, 0.6 + rng() * 0.5, 0.8 + rng() * 0.6, rng() * 6) });
    } else if (look.decor === "tundra") {
      // glest, brunaktigt gräs och några stenar
      for (const [dx, dz] of spots(4, 0.3, 0.88))
        tufts.push({ m: matrix(x + dx, y, z + dz, 0.7 + rng() * 0.4, 0.5 + rng() * 0.5, 0.7 + rng() * 0.4, rng() * 6), c: pick([0x8d8f5f, 0x9a9466, 0x7f8656]) });
      for (const [dx, dz] of spots(1 + Math.floor(rng() * 2), 0.35, 0.85))
        rocks.push({ m: matrix(x + dx, y + 0.02, z + dz, 0.8 + rng() * 0.5, 0.6 + rng() * 0.4, 0.8 + rng() * 0.5, rng() * 6) });
    } else if (look.decor === "ice") {
      // låga isflak
      for (const [dx, dz] of spots(2 + Math.floor(rng() * 2), 0, 0.7)) {
        const r = 0.22 + rng() * 0.16;
        mounds.push({ m: matrix(x + dx, y, z + dz, r, 0.1 + rng() * 0.08, r * (0.8 + rng() * 0.4), rng() * 6), c: pick([0xf6fafb, 0xeaf2f5, 0xdfe9ee]) });
      }
    } else if (look.decor === "peaks") {
      const n = 2 + Math.floor(rng() * 2);
      for (const [dx, dz] of [[0, 0], ...spots(n - 1, 0.35, 0.55)]) {
        const r = 0.42 + rng() * 0.18, hgt = 0.75 + rng() * 0.45, ry = rng() * 6;
        peaks.push({ m: matrix(x + dx, y, z + dz, r, hgt, r, ry), c: pick([0x7d786e, 0x86817a, 0x726d64]) });
        // snötopp: en mindre kon med samma spets
        const k = 0.32;
        peaks.push({ m: matrix(x + dx, y + hgt * (1 - k), z + dz, r * k * 1.04, hgt * k, r * k * 1.04, ry), c: 0xf3f3ef });
      }
    }
  }

  if (revealed) {
    for (const h of grid.outside(CLOUD_MARGIN)) {
      const { x, z } = grid.pos(h.q, h.r);
      tileRng(h.q, h.r);
      addCloud(x, z);
    }
  }

  // Synliga rutor i en egen instanslista; tiles[instans].i är rutans index (för klick)
  const tileMesh = instanced(GEO.prism, MAT.tile, tiles, { cast: false, receive: true });
  group.add(
    tileMesh,
    instanced(GEO.tuft, MAT.tuft, tufts, { cast: false, receive: true }),
    instanced(GEO.flower, MAT.flower, flowers, { cast: false }),
    instanced(GEO.trunk, MAT.trunk, trunks),
    instanced(GEO.pineLow, MAT.needles, pinesLow, { receive: true }),
    instanced(GEO.pineHigh, MAT.needles, pinesHigh, { receive: true }),
    instanced(GEO.crown, MAT.leaves, crowns, { receive: true }),
    instanced(GEO.mound, MAT.mound, mounds, { receive: true }),
    instanced(GEO.rock, MAT.rock, rocks),
    instanced(GEO.peak, MAT.peak, peaks, { receive: true }),
    instanced(GEO.riverBand, MAT.river, riverBands, { cast: false, receive: true }),
    instanced(GEO.riverPool, MAT.river, riverPools, { cast: false, receive: true }),
    instanced(GEO.prism, MAT.cloud, clouds, { cast: false, receive: true }),
    instanced(GEO.puff, MAT.cloud, puffs, { cast: false, receive: true }),
  );

  // Resurser: en liten modell uppe till vänster på rutan (mitten är för pjäserna)
  for (const [k, r] of Object.entries(map.resources ?? {})) {
    const i = Number(k), t = map.terrain[i];
    if (t == null || !isShown(i)) continue;
    const model = makeResourceModel(resourceInfo(r)?.look);
    if (!model) continue;
    const { q, r: row } = grid.coord(i);
    const { x, z } = grid.pos(q, row);
    model.position.set(x - 0.42, isSea(t) ? 0.13 : standHeight(t), z - 0.3);
    group.add(model);
  }

  // Förädlade rutor: ett litet staket bredvid resursen
  for (const k of Object.keys(map.improvements ?? {})) {
    const i = Number(k), t = map.terrain[i];
    if (t == null || !isShown(i) || isSea(t)) continue;
    const { q, r: row } = grid.coord(i);
    const { x, z } = grid.pos(q, row);
    const fence = makeImprovementMarker();
    fence.position.set(x - 0.15, standHeight(t), z - 0.6);
    group.add(fence);
  }

  // Tunna rutnätslinjer på land, så att rutorna går att räkna
  const lines = [];
  const corner = k => { const a = Math.PI / 2 + k * Math.PI / 3; return [Math.cos(a), Math.sin(a)]; };
  for (let i = 0; i < grid.count; i++) {
    if (!isLand(i) || !isShown(i)) continue;
    const h = grid.coord(i);
    const { x, z } = grid.pos(h.q, h.r);
    for (let k = 0; k < 6; k++) {
      const [ax, az] = corner(k), [bx, bz] = corner(k + 1);
      lines.push(x + ax, LAND_TOP + 0.004, z + az, x + bx, LAND_TOP + 0.004, z + bz);
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  group.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x1d2a14, transparent: true, opacity: 0.16 })));

  const extent = Math.max(grid.half.x, grid.half.z) + 1;

  return {
    group,
    extent,
    pickMesh: tileMesh,
    tileAt: instanceId => { const i = tiles[instanceId].i; return { ...grid.coord(i), index: i, terrain: map.terrain[i] }; },
    indexOf: (q, r) => grid.index(q, r),
    dispose() {
      group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.isLineSegments) o.geometry.dispose(); });
    },
  };
}

// Markering av vald ruta: en ljus sexkantsram som alltid syns
export function makeSelectionRing() {
  const outer = new THREE.Shape(), inner = new THREE.Path();
  for (let k = 0; k <= 6; k++) {
    const a = Math.PI / 2 + k * Math.PI / 3;
    const [ox, oz] = [Math.cos(a) * 0.97, Math.sin(a) * 0.97], [ix, iz] = [Math.cos(a) * 0.84, Math.sin(a) * 0.84];
    k ? outer.lineTo(ox, oz) : outer.moveTo(ox, oz);
    k ? inner.lineTo(ix, iz) : inner.moveTo(ix, iz);
  }
  outer.holes.push(inner);
  const geo = new THREE.ShapeGeometry(outer);
  geo.rotateX(Math.PI / 2);
  const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff4c2, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  ring.renderOrder = 10;
  ring.visible = false;
  return ring;
}
