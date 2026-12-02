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

// Kulle: en låg, mjukt rundad kupol som täcker rutan, med en mindre puckel åt sidan. Höjden i
// en punkt (lokala koordinater, före vridning) ges av hillHeight; pjäser står på toppen (look.lift).
const HILL_R = 0.86, HILL_H = 0.27;
function hillHeight(x, z) {
  const r = Math.hypot(x, z) / HILL_R;
  if (r >= 1) return 0;
  const main = HILL_H * Math.pow(Math.cos(r * Math.PI / 2), 1.7);
  const bump = 0.07 * Math.exp(-((x - 0.42) ** 2 + (z + 0.18) ** 2) / 0.035) * (1 - r);
  const ripple = 0.012 * Math.sin(Math.atan2(z, x) * 3) * Math.sin(r * Math.PI);
  return main + bump + ripple;
}
function makeHillGeometry() {
  const RINGS = 7, SEG = 24, pos = [];
  const pt = (k, s) => {
    if (k === 0) return [0, hillHeight(0, 0), 0];
    const r = HILL_R * k / RINGS, a = (s / SEG) * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    return [x, k === RINGS ? -0.004 : hillHeight(x, z), z];
  };
  for (let k = 0; k < RINGS; k++) {
    for (let s = 0; s < SEG; s++) {
      const a = pt(k, s), b = pt(k, s + 1), c = pt(k + 1, s), d = pt(k + 1, s + 1);
      if (k === 0) pos.push(...a, ...d, ...c);
      else pos.push(...a, ...b, ...d, ...a, ...d, ...c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const GEO = {
  hill: makeHillGeometry(),
  fogCap: (() => { const g = new THREE.CircleGeometry(1, 6); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 6); return g; })(),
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
  riverByVertex: mat(FEATURES.river?.look?.color ?? 0x4fa3c7, { roughness: 0.35, metalness: 0.05, vertexColors: true }),
  peak: mat(0xffffff),
  seaFog: new THREE.MeshBasicMaterial({ color: 0x0c1622, transparent: true, opacity: 0.5, depthWrite: false }),
  // det outforskade lyser lite av sig självt, så att sidorna inte blir mörka som klippor
  cloud: mat(0xffffff, { roughness: 1, emissive: 0x5e5444 }),
};
export const CLOUD_TOP = 0.62;
const CLOUD_MARGIN = 8;   // så många rutor utanför kartan som också täcks av moln

function instanced(geo, material, items, { cast = true, receive = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
  mesh.count = items.length;
  mesh.userData.tiles = items.map(it => it.m.tile ?? -1);     // för dunklet
  mesh.userData.colors = items.map(it => it.c ?? 0xffffff);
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
// Alla floders vattenband som en mesh; färgen per hörn används för dunklet
function riverMesh(pts, tiles) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pts.length).fill(1), 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, MAT.riverByVertex);
  mesh.receiveShadow = true;
  mesh.userData.ownGeometry = true;   // tas bort med kartan (dispose)
  mesh.userData.vertexTiles = tiles;
  return mesh;
}

// Rutan som ritas just nu: varje instans märks med den, så att dunklet (setFog) vet vilka
// instanser som hör till vilken ruta. -1 = utanför kartan / outforskat.
let curTile = -1;
function matrix(x, y, z, sx = 1, sy = sx, sz = sx, ry = 0) {
  tmp.position.set(x, y, z);
  tmp.rotation.set(0, ry, 0);
  tmp.scale.set(sx, sy, sz);
  tmp.updateMatrix();
  const m = tmp.matrix.clone();
  m.tile = curTile;
  return m;
}

// Dunklets ton: det man inte ser just nu blir mörkare och lite blåare
const FOG_TINT = new THREE.Color(0.46, 0.5, 0.6), WHITE = new THREE.Color(1, 1, 1);
const darkMats = new Map();
function darkMaterial(m) {
  if (!darkMats.has(m)) { const d = m.clone(); d.color = m.color.clone().multiply(FOG_TINT); darkMats.set(m, d); }
  return darkMats.get(m);
}

// Bygger kartan. Med `revealed` (en Set med rutindex) ritas bara de rutorna; resten,
// och ett band utanför kartan, täcks av moln så att världens form inte syns.
// map.terrain får innehålla null för rutor spelaren inte känner till.
// Varje ruta har egen slump (från decoSalt och koordinaten), så att träd och stenar
// står kvar på samma ställe när mer av kartan avslöjas.
export function buildTerrain(map, { revealed = null, decoSalt = 1 } = {}) {
  const grid = gridOf(map);
  let rng = Math.random;
  const tileRng = (q, r) => { rng = makeRng((Math.imul(q, 73856093) ^ Math.imul(r, 19349663) ^ decoSalt) >>> 0); riverPts = []; };
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const group = new THREE.Group();

  const isLand = i => map.terrain[i] != null && !isSea(map.terrain[i]);
  const touchesLand = i => grid.neighbors(i).some(({ j }) => j !== undefined && isLand(j));

  const tiles = [], tufts = [], flowers = [], trunks = [], pinesLow = [], pinesHigh = [], crowns = [], mounds = [], rocks = [], peaks = [], hills = [];
  const clouds = [], riverPools = [];
  const riverRibbon = [];   // trianglar (x, y, z) för alla floders vattenband, ritas som en enda mesh
  const riverTiles = [];    // rutan för varje hörn i riverRibbon (för dunklet)
  // Floden på en ruta: mjuka kurvor från en punkt nära mitten ut till mitten av kanten mot varje
  // riktning den går. Kurvan går in vinkelrätt mot kanten, så att den möter grannrutans flod jämnt.
  const RIVER_W = 0.2, RIVER_Y = LAND_TOP + 0.012;
  const edgeMid = d => { const w = toWorld(DIRS[d][0], DIRS[d][1]); return [w.x / 2, w.z / 2]; };
  let riverPts = [];   // punkter längs flodens mitt på rutan (lokala koordinater), för att hålla dekor borta
  const nearRiver = (x, z) => riverPts.some(([px, pz]) => Math.hypot(x - px, z - pz) < RIVER_W / 2 + 0.1);
  const bezier = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return [0, 1].map(k => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
  };
  // Ett vattenband längs punkterna (lokala), med bredd w(t) (t = 0..1 längs bandet). surf(dx, dz)
  // ger markens höjd över rutans yta (på kullar), så att floden följer kullen.
  const addRibbon = (x, z, pts, w, surf) => {
    for (let k = 0; k < pts.length - 1; k++) {
      const side = (n, [ax, az], [bx, bz]) => {
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1, h = w(n / (pts.length - 1)) / 2;
        return [-dz / len * h, dx / len * h];
      };
      const a = pts[k], b = pts[k + 1];
      const na = side(k, pts[Math.max(0, k - 1)], pts[k + 1]), nb = side(k + 1, pts[k], pts[Math.min(pts.length - 1, k + 2)]);
      const at = (px, pz) => [x + px, RIVER_Y + surf(px, pz), z + pz];
      const A1 = at(a[0] + na[0], a[1] + na[1]), A2 = at(a[0] - na[0], a[1] - na[1]);
      const B1 = at(b[0] + nb[0], b[1] + nb[1]), B2 = at(b[0] - nb[0], b[1] - nb[1]);
      riverRibbon.push(...A1, ...B1, ...B2, ...A1, ...B2, ...A2);   // uppåtvända trianglar
      for (let v = 0; v < 6; v++) riverTiles.push(curTile);
    }
  };
  const isShown = i => !revealed || revealed.has(i);
  // Outforskat: en upphöjd beige sexkant (lite olika nyanser, så att rutorna går att skilja åt)
  const addCloud = (x, z) => {
    clouds.push({ m: matrix(x, -0.3, z, 1, CLOUD_TOP + 0.3, 1), c: pick([0xe3d5b4, 0xdccdab, 0xe8dbbd]) });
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
    curTile = -1;
    if (!isShown(i) || t == null) { addCloud(x, z); continue; }
    curTile = i;
    const look = terrainInfo(t).look ?? {};
    if (isSea(t)) {
      const kind = touchesLand(i) ? "shallow" : "deep";
      tiles.push({ i, m: matrix(x, -0.3, z, 1, WATER_TOP[kind] + 0.3, 1), c: pick(look[kind] ?? [0x3c8fbf]) });
      continue;
    }
    tiles.push({ i, m: matrix(x, -0.3, z, 1, LAND_TOP + 0.3, 1), c: pick(look.colors ?? [0x9a9a8e]) });
    const y = LAND_TOP;

    // Flod: från en punkt nära mitten (lite förskjuten, så att floden slingrar sig) ut till varje
    // kant den går mot. Två riktningar blir en sammanhängande S-formad kurva; källan är en rund
    // prick som floden rinner ut ur, och där flera flöden möts binder en rund pöl ihop dem.
    // kullens vridning bestäms här, så att floden kan följa kullens yta
    const hillRy = look.decor === "hills" ? rng() * Math.PI * 2 : 0;
    const hc = Math.cos(hillRy), hs = Math.sin(hillRy);
    const surf = look.decor === "hills"
      ? (dx, dz) => { const h = hillHeight(dx * hc - dz * hs, dx * hs + dz * hc); return h > 0 ? h + 0.018 : 0; }
      : () => 0;
    const dirs = map.rivers?.[i] ?? [];
    if (dirs.length) {
      const off = 0.08 + rng() * 0.1, oa = rng() * Math.PI * 2;
      const mid = [Math.cos(oa) * off, Math.sin(oa) * off];
      const ends = dirs.map(edgeMid);
      // riktningen genom mitten: från första kanten mot den andra (eller mot den enda kanten)
      const through = ends.length >= 2 ? [ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]] : [ends[0][0] - mid[0], ends[0][1] - mid[1]];
      const tl = Math.hypot(...through) || 1, tan = [through[0] / tl, through[1] / tl];
      ends.forEach(([ex, ez], n) => {
        const inward = [-ex / Math.hypot(ex, ez), -ez / Math.hypot(ex, ez)];   // från kanten in mot mitten
        // tangenten i mitten pekar mot den här kanten (för den första kanten bakåt längs genomgången)
        const t = ends.length === 2 ? (n === 0 ? [-tan[0], -tan[1]] : tan) : [ex - mid[0], ez - mid[1]].map(v => v / (Math.hypot(ex - mid[0], ez - mid[1]) || 1));
        const k1 = 0.2 + rng() * 0.08, k2 = 0.22 + rng() * 0.1;
        const pts = [];
        for (let s = 0; s <= 10; s++) pts.push(bezier(mid, [mid[0] + t[0] * k1, mid[1] + t[1] * k1], [ex + inward[0] * k2, ez + inward[1] * k2], [ex, ez], s / 10));
        addRibbon(x, z, pts, () => RIVER_W, surf);
        riverPts.push(...pts);
      });
      // källan är en rund prick som floden rinner ut ur; där flera flöden möts en pöl som binder ihop
      if (ends.length !== 2) {
        const pr = RIVER_W * (ends.length === 1 ? 0.8 : 0.55);
        riverPools.push({ m: matrix(x + mid[0], RIVER_Y - 0.01 + surf(mid[0], mid[1]), z + mid[1], pr, 0.02, pr) });
      }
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
      // en ljus, stenig kulle över hela rutan (som i Fields of Fallda): grå kupol med små mörka
      // stenar utspridda, och lite gräs nere vid foten. Pjäsen står på toppen; en flod följer ytan.
      hills.push({ m: matrix(x, y, z, 1, 1, 1, hillRy), c: pick([0xbdb6a6, 0xc5bead, 0xb4ad9c]) });
      const heightAt = (dx, dz) => hillHeight(dx * hc - dz * hs, dx * hs + dz * hc);
      for (const [dx, dz] of spots(9, 0.12, 0.78)) {
        const s = 0.28 + rng() * 0.3;
        rocks.push({ m: matrix(x + dx, y + heightAt(dx, dz) - 0.005, z + dz, s, s * 0.7, s, rng() * 6), c: pick([0x8a857c, 0x99938a, 0x7d786f]) });
      }
      for (const [dx, dz] of spots(3, 0.72, 0.86))
        tufts.push({ m: matrix(x + dx, y, z + dz, 0.8 + rng() * 0.4, 0.6 + rng() * 0.5, 0.8 + rng() * 0.4, rng() * 6), c: pick([0x6f8f3e, 0x7a9a45]) });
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

  curTile = -1;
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
    instanced(GEO.hill, MAT.mound, hills, { receive: true }),
    instanced(GEO.rock, MAT.rock, rocks),
    instanced(GEO.peak, MAT.peak, peaks, { receive: true }),
    riverMesh(riverRibbon, riverTiles),
    instanced(GEO.riverPool, MAT.river, riverPools, { cast: false, receive: true }),
    instanced(GEO.prism, MAT.cloud, clouds, { cast: false, receive: true }),
  );

  // Dunkel över havet: den genomskinliga havsytan (scene.js) ligger över rutorna, så där läggs ett
  // mörkt lager ovanpå i stället. Varje utforskad havsruta har ett; setFog visar det när rutan inte syns.
  const seaTiles = [];
  for (let i = 0; i < grid.count; i++) if (isShown(i) && map.terrain[i] != null && isSea(map.terrain[i])) seaTiles.push(i);
  const seaFog = new THREE.InstancedMesh(GEO.fogCap, MAT.seaFog, Math.max(1, seaTiles.length));
  seaFog.count = seaTiles.length;
  seaFog.renderOrder = 3;
  seaFog.userData.seaTiles = seaTiles;
  seaTiles.forEach((i, k) => { const { q, r } = grid.coord(i); const { x, z } = grid.pos(q, r); seaFog.setMatrixAt(k, matrix(x, 0.2, z, 0, 1, 0)); });
  group.add(seaFog);

  // Resurser: en liten modell uppe till vänster på rutan (mitten är för pjäserna)
  for (const [k, r] of Object.entries(map.resources ?? {})) {
    const i = Number(k), t = map.terrain[i];
    if (t == null || !isShown(i)) continue;
    const model = makeResourceModel(resourceInfo(r)?.look);
    if (!model) continue;
    const { q, r: row } = grid.coord(i);
    const { x, z } = grid.pos(q, row);
    model.position.set(x - 0.42, isSea(t) ? 0.13 : standHeight(t), z - 0.3);
    model.userData.fogTile = i;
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
    fence.userData.fogTile = i;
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

  // Dunkel: rutor man har utforskat men inte ser just nu (visible = Set med rutindex som syns)
  // mörkläggs i en sval ton. Anropas varje gång spelarens vy ändras.
  function setFog(visible) {
    const dim = t => t >= 0 && visible && !visible.has(t);
    const c = new THREE.Color();
    group.children.forEach(o => {
      if (o.isInstancedMesh && o.userData.tiles && o.material !== MAT.cloud) {
        o.userData.tiles.forEach((t, k) => {
          c.set(o.userData.colors[k]);
          if (dim(t)) c.multiply(FOG_TINT);
          o.setColorAt(k, c);
        });
        if (o.instanceColor) o.instanceColor.needsUpdate = true;
      } else if (o.userData.vertexTiles) {
        const col = o.geometry.attributes.color;
        o.userData.vertexTiles.forEach((t, v) => { const f = dim(t) ? FOG_TINT : WHITE; col.setXYZ(v, f.r, f.g, f.b); });
        col.needsUpdate = true;
      } else if (o.userData.seaTiles) {
        o.userData.seaTiles.forEach((t, k) => {
          const { q, r } = grid.coord(t); const { x, z } = grid.pos(q, r);
          const s = dim(t) ? 1 : 0;
          o.setMatrixAt(k, matrix(x, 0.2, z, s, 1, s));
        });
        o.instanceMatrix.needsUpdate = true;
      } else if (o.userData.fogTile != null) {
        const d = dim(o.userData.fogTile);
        o.traverse(m => {
          if (!m.isMesh) return;
          m.userData.litMaterial ??= m.material;
          m.material = d ? darkMaterial(m.userData.litMaterial) : m.userData.litMaterial;
        });
      }
    });
  }

  return {
    group,
    extent,
    pickMesh: tileMesh,
    setFog,
    tileAt: instanceId => { const i = tiles[instanceId].i; return { ...grid.coord(i), index: i, terrain: map.terrain[i] }; },
    indexOf: (q, r) => grid.index(q, r),
    dispose() {
      group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.isLineSegments || o.userData.ownGeometry) o.geometry.dispose(); });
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
