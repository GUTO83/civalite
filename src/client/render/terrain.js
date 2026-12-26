// Kartan i 3D: sexkantiga brickor, träd, kullar, berg och resurser i lågpolygonstil.
// Allt av samma sort ritas med instansering, så att även stora kartor går snabbt.
import * as THREE from "three";
import { toWorld, DIRS } from "../../shared/hex.js";
import { gridOf } from "../../shared/grid.js";
import { makeRng } from "../../shared/rng.js";
import { mountainFaces, splitSnow, facesHeight, FALL_END } from "./mountains.js";
import { terrainInfo, isSea, FEATURES } from "../../shared/terrain.js";
import { resourceInfo } from "../../shared/resources.js";
import { makeResourceModel, makeImprovementMarker, makeTerrace, campRadius, isMine, MINE_TURN, makeMineOpening } from "./resources.js";
import { makeFishingBoat, bothSides } from "./models.js";
import { groundPlate, plateColor, step, townCover } from "./ground.js";
import { COLORS, tone, material, PIECE_STENCIL } from "./palette.js";

const T = COLORS.terrain;   // färger i palette.js

const SQ3 = Math.sqrt(3);
export const LAND_TOP = 0.3;
// Vattenrutor är vanliga, täta terrängrutor, bara lite nedsjunkna jämfört med land och i olika
// blå toner: hav mörkblått, kustvatten klarblått, sjöar ljusblått (Gustafs beslut 2026-12-03).
// Havsytan i scene.js ligger strax under dem och syns bara utanför kartan.
const WATER_TOP = 0.24;
export const SEA_LEVEL = WATER_TOP - 0.03;

// Höjden där en pjäs eller stad står på en ruta (look.lift i terrain.js, t.ex. på kullar)
// Ytans höjd på en ruta, t.ex. för gränser som ritas på marken. På vatten: lite ovanför havsytan.
const SEA_SURFACE = WATER_TOP + 0.02;
export const surfaceHeight = terrain => (terrainInfo(terrain).sea ? SEA_SURFACE : LAND_TOP);
// på vatten (en arbetare i båt, en fiskebåt): vattenytan
export const standHeight = terrain => (terrainInfo(terrain).sea ? WATER_TOP : LAND_TOP + (terrainInfo(terrain).look?.lift ?? 0));

// Färger och utseende per terrängtyp finns i src/shared/terrain.js (look)

// Är (x, z) inne i en hexagon med omkrets-radie `rad` (spets i z-led)?
const inHex = (x, z, rad) => Math.abs(x) <= rad * SQ3 / 2 && Math.abs(z) + Math.abs(x) / SQ3 <= rad;

// Material per sak (palette.js). Vit grundfärg för det som får färg per instans eller hörn: den tonas
// inte, eftersom instansens färg redan tonas.
const mat = (color, extra = null) => material(color, extra?.water ? "water" : "ground", extra && Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "water")));

// Kullar (som i Fields of Fallda): ett sammanhängande, upphöjt och stenigt landskap. Varje
// kullruta får en yta som är upphöjd med HILL_H; mot en grannruta som också är kulle fortsätter
// höjden över kanten (kullarna växer samman), mot andra rutor sluttar den ned till marken och
// färgen går över i gräs. Ojämnheten räknas i världskoordinater så att den möts sömlöst.
const HILL_H = 0.27, HILL_SLOPE = 0.62;
// färger som vanliga hexfärger (omräknade till three.js linjära värden): grå sten, och kullrutans
// gröna vid foten
const HILL_ROCK = new THREE.Color(tone(T.hillRock)).toArray(), HILL_GRASS = new THREE.Color(tone(T.hillGrass)).toArray();
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Normalen ut mot grannen i riktning d (enhetsvektor) och avståndet från mitten till kanten
const EDGE_N = DIRS.map(([dq, dr]) => { const w = toWorld(dq, dr), l = Math.hypot(w.x, w.z); return [w.x / l, w.z / l]; });
const EDGE_R = Math.hypot(toWorld(1, 0).x, toWorld(1, 0).z) / 2;

// Sanden på ökenrutor ligger i långa åsar (Gustafs val 2026-12-23). Åsarnas största höjd
const DUNE_HIGH = 0.15, DUNE_STAND = 0.04;   // figurerna står så högt över marken att sanden i mitten inte når igenom sockeln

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
  riverPool: new THREE.CylinderGeometry(1, 1, 1, 10),
};

const MAT = {
  tile: mat(0xffffff),
  waterTile: mat(0xffffff, { water: true }),   // vattenrutor blänker i solen som floderna (Gustafs beslut 2026-12-05)
  tuft: mat(0xffffff),
  flower: mat(0xffffff),
  // träden märker sina bildpunkter som figurerna, så att gränslinjerna hamnar bakom dem (Gustafs önskemål 2026-12-23)
  trunk: mat(T.trunk, PIECE_STENCIL),
  needles: mat(0xffffff, PIECE_STENCIL),
  leaves: mat(0xffffff, PIECE_STENCIL),
  mound: mat(0xffffff),
  duneByVertex: mat(0xffffff, { vertexColors: true }),
  fallByVertex: mat(0xffffff, { water: true, vertexColors: true }),   // vattenfall
  peakByVertex: mat(0xffffff, { vertexColors: true }),
  waterByVertex: mat(0xffffff, { water: true, vertexColors: true }),
  rock: mat(0xffffff),   // färgen kommer från varje sten (multipliceras, så en grå här gjorde kullarnas stenar nästan svarta)
  river: mat(FEATURES.river?.look?.color ?? T.river, { water: true }),
  hillByVertex: mat(0xffffff, { vertexColors: true }),
  roadByVertex: mat(0xffffff, { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  riverByVertex: mat(FEATURES.river?.look?.color ?? T.river, { water: true, vertexColors: true }),
  // det outforskade lyser lite av sig självt, så att sidorna inte blir mörka som klippor
  cloud: mat(0xffffff, { roughness: 1, emissive: T.unexploredGlow }),
};
// Isen bortom kartans kant på den välvda kartan: bortre kanten skärs längs en mjuk båge och tonar ut i himlen, i stället för hexagonernas
// taggar (Gustafs önskemål 2026-12-23). poleCut: x, y = hur långt norr- och söderut isen går, z = halva bildens bredd. Isflak tas bort hela.
const poleCut = { x: 99, y: 99, z: 10, w: 0 }, polarMats = {};
const polarMat = name => {
  if (polarMats[name]) return polarMats[name];
  const m = polarMats[name] = MAT[name].clone(), floe = name === "mound";
  m.onBeforeCompile = s => {
    s.uniforms.poleCut = { value: poleCut };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPole;")
      .replace("#include <project_vertex>", `#include <project_vertex>\nvPole = (modelMatrix * instanceMatrix * vec4(${floe ? "vec3(0.0)" : "transformed"}, 1.0)).xz;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vPole;\nuniform vec4 poleCut;")
      .replace("#include <fog_fragment>", `#include <fog_fragment>
        if (bend.z > 0.0) {
          float poleX = (vPole.x - bend.x) / poleCut.z;
          float poleLeft = (vPole.y < 0.0 ? poleCut.x : poleCut.y) - 1.5 * (1.0 - exp(-poleX * poleX)) - abs(vPole.y);   // kvar till kanten
          if (poleLeft < ${floe ? "0.7" : "0.0"}) discard;
          ${floe ? "" : "gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, smoothstep(0.0, 0.12, poleLeft));"}
        }`);
  };
  m.customProgramCacheKey = () => `polar-${name}`;
  return m;
};
export const CLOUD_TOP = 0.62;
const CLOUD_MARGIN = 16;   // så många rutor utanför kartan som också täcks av moln (bredare när man kan zooma ut mer)

function instanced(geo, material, items, { cast = true, receive = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
  mesh.count = items.length;
  mesh.userData.tiles = items.map(it => it.m.tile ?? -1);     // för dunklet
  mesh.userData.colors = items.map(it => tone(it.c ?? 0xffffff));   // med spelets färgton (palette.js)
  const color = new THREE.Color();
  items.forEach((it, i) => {
    mesh.setMatrixAt(i, it.m);
    mesh.setColorAt(i, color.set(mesh.userData.colors[i]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.computeBoundingSphere();
  return mesh;
}

const tmp = new THREE.Object3D();
// Kartans stora ytor delas i block, CELL breda, så att bara de som är i bild ritas: hela kartan i ett stycke ritades alltid, och nära skarven
// öster–väster två gånger (Gustaf 2026-12-24: hackade på mobilen, prestanda.md). Litet nog för att bend.js ska kunna hoppa över blocken (BIG)
const CELL = 6;
const cellOf = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const inCells = (n, at) => { const cells = new Map(); for (let i = 0; i < n; i++) { const k = at(i), c = cells.get(k); if (c) c.push(i); else cells.set(k, [i]); } return [...cells.values()]; };
const instancedCells = (geo, material, items, o) => inCells(items.length, i => cellOf(items[i].m.elements[12], items[i].m.elements[14])).map(c => instanced(geo, material, c.map(i => items[i]), o));

// Kullarnas sammanhängande yta, med färg per hörn (sten mot gräs i kanterna), som en lista med ett block per bit av kartan.
// Normalerna räknas på hela ytan först, så att inga skarvar syns
function hillMesh(pos, col, tiles, material = MAT.hillByVertex, cast = true, index = null) {
  const whole = new THREE.BufferGeometry();
  whole.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (index) whole.setIndex(index);
  whole.computeVertexNormals();
  const normal = whole.attributes.normal.array, corner = index ? n => index[n] : n => n;
  const mid = (t, d) => (pos[corner(t * 3) * 3 + d] + pos[corner(t * 3 + 1) * 3 + d] + pos[corner(t * 3 + 2) * 3 + d]) / 3;
  return inCells((index ? index.length : pos.length / 3) / 3, t => cellOf(mid(t, 0), mid(t, 2))).map(cell => {
    const from = [], order = [], seen = new Map();   // from: hörnen i hela ytan
    for (const t of cell) for (let k = 0; k < 3; k++) {
      const v = corner(t * 3 + k);
      if (!index) { from.push(v); continue; }
      if (!seen.has(v)) { seen.set(v, from.length); from.push(v); }
      order.push(seen.get(v));
    }
    const pick = list => { const out = new Float32Array(from.length * 3); from.forEach((v, i) => { for (let d = 0; d < 3; d++) out[i * 3 + d] = list[v * 3 + d]; }); return out; };
    const g = new THREE.BufferGeometry(), colors = pick(col);
    g.setAttribute("position", new THREE.BufferAttribute(pick(pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(pick(normal), 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    if (index) g.setIndex(order);
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    mesh.userData.ownGeometry = true;
    mesh.userData.vertexTiles = from.map(v => tiles[v]);
    mesh.userData.baseColors = colors.slice();   // för dunklet
    return mesh;
  });
}

// Alla floders vattenband som en mesh; färgen per hörn används för dunklet
function riverMesh(pts, tiles, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, MAT.riverByVertex);
  mesh.userData.baseColors = Float32Array.from(col);   // för dunklet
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

// Liten roddbåt (vid broar): ett spetsigt skrov, en mörkare insida med en tofta och en åra som vilar över relingen.
// Längs x-axeln; ligger i vattnet med botten strax under ytan.
const BOAT_HULL = (() => {
  const shape = new THREE.Shape();
  [[-0.11, 0], [-0.065, 0.04], [0.065, 0.04], [0.11, 0], [0.065, -0.04], [-0.065, -0.04]].forEach(([x, z], k) => (k ? shape.lineTo(x, z) : shape.moveTo(x, z)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.025, 0);
})();
function makeBoat() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(BOAT_HULL, material(T.boat, "figure"));
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.006, 0.058), material(T.boatInner, "figure"));
  inner.position.y = 0.026;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.07), material(T.oar, "figure"));
  seat.position.set(0.01, 0.03, 0);
  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 4), material(T.oar, "figure"));
  oar.rotation.set(Math.PI / 2, 0.5, 0);
  oar.position.set(-0.01, 0.034, 0.03);
  for (const m of [hull, inner, seat, oar]) { m.castShadow = true; if (m !== hull) m.userData.ownGeometry = true; g.add(m); }
  return g;
}

// Bryggan vid en bro (Gustafs val 2026-12-22): en träbrygga (vid stenbro i sten) från stranden ut i floden, parallell med
// bron, med ett tvärdäck längst ut. (dx, dz) pekar mot stranden, length är dit, wy är vattenytan.
function makeJetty(dx, dz, length, wy, stone) {
  const g = new THREE.Group(), dy = wy + 0.04;
  const deck = material(stone ? T.stoneBridge : T.bridge, "figure"), post = material(stone ? T.stoneBridgeRail : T.bridgeRail, "figure");
  const box = (w, h, d, u, v, y, m) => {   // u: längs bryggan mot stranden, v: tvärs
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(dx * u - dz * v, y, dz * u + dx * v);
    b.rotation.y = -Math.atan2(dz, dx);
    b.castShadow = true; b.userData.ownGeometry = true; g.add(b);
  };
  for (let u = 0.028; u <= length; u += 0.022) box(0.0205, 0.012, 0.064, u, 0, dy, deck);
  for (const u of [length / 2, length - 0.008]) for (const v of [-0.034, 0.034]) box(0.016, 0.1, 0.016, u, v, dy - 0.025, post);
  for (let v = -0.055; v <= 0.056; v += 0.022) box(0.055, 0.012, 0.0205, 0.006, v, dy + 0.001, deck);
  for (const v of [-0.06, 0.06]) box(0.017, 0.11, 0.017, -0.016, v, dy - 0.02, post);
  return g;
}

// Dunklets ton: det man inte ser just nu blir mörkare och lite blåare
// Färgen c i dunkel (c ändras)
function greyed(c) {
  const { light, lift, color } = T.fog, v = (0.3 * c.r + 0.59 * c.g + 0.11 * c.b) * light + lift;
  return c.setRGB(c.r * color + v * (1 - color), c.g * color + v * (1 - color), c.b * color + v);
}
// Instans- och hörnfärger gångras med materialets färg (floderna är blå i materialet): räkna fram den färg c som,
// gångrad med materialets färg m, blir dunklad
function greyedUnder(c, m) {
  greyed(c.multiply(m));   // utan nya objekt: körs för varje hörn i dunklet
  return c.setRGB(c.r / Math.max(m.r, 1e-3), c.g / Math.max(m.g, 1e-3), c.b / Math.max(m.b, 1e-3));
}
const darkMats = new WeakMap();   // svag: pjäsernas material kan bytas vid varje omritning
function darkMaterial(m) {
  if (!darkMats.has(m)) { const d = m.clone(); greyed(d.color); d.emissive?.setScalar(0); darkMats.set(m, d); }
  return darkMats.get(m);
}

// Bygger kartan. Med `revealed` (en Set med rutindex) ritas bara de rutorna; resten,
// och ett band utanför kartan, täcks av moln så att världens form inte syns.
// map.terrain får innehålla null för rutor spelaren inte känner till.
// Varje ruta har egen slump (från decoSalt och koordinaten), så att träd och stenar
// står kvar på samma ställe när mer av kartan avslöjas.
// cityTiles: rutor med boningar (vägar går in i dem; en boning räknas som väg)
export function buildTerrain(map, { revealed = null, decoSalt = 1, cityTiles = new Set() } = {}) {
  const grid = gridOf(map);
  let rng = Math.random;
  const tileRng = (q, r) => { rng = makeRng((Math.imul(q, 73856093) ^ Math.imul(r, 19349663) ^ decoSalt) >>> 0); riverPts = []; };
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const group = new THREE.Group();

  const isLand = i => map.terrain[i] != null && !isSea(map.terrain[i]);
  // Byggnaden på en utvunnen ruta, och på en vars utvinning förstörts (map.pillaged): samma byggnad som utbränd ruin
  // (Gustafs önskemål 2026-12-21; resursen ligger kvar på rutan). Okänd resurs (spelaren ser den inte): ingen byggnad här.
  const builtKind = i => (map.improvements?.[i] ? resourceInfo(map.improvements[i])?.improvement ?? ""
    : map.pillaged?.[i] && map.resources?.[i] ? resourceInfo(map.resources[i])?.improvement ?? null : null);
  let spotsAt = null;   // (sätts nedan, när flodernas linjer finns)
  const touchesLand = i => grid.neighbors(i).some(({ j }) => j !== undefined && isLand(j));

  const tiles = [], waterTiles = [], tufts = [], flowers = [], trunks = [], pinesLow = [], pinesHigh = [], crowns = [], mounds = [], rocks = [];
  const hillPos = [], hillCol = [], hillTiles = [];   // kullarnas yta: trianglar, färg per hörn, ruta per hörn
  const roadPos = [], roadCol = [], roadTiles = [];   // vägarna, likadant
  const clouds = [], polar = [], riverPools = [];
  const riverRibbon = [];   // trianglar (x, y, z) för alla floders vattenband, ritas som en enda mesh
  const riverCol = [];      // färgen per hörn: 1 = flodens egen, ljusare där den forsar
  const riverTiles = [];    // rutan för varje hörn i riverRibbon (för dunklet)
  // Floden på en ruta: mjuka kurvor från en punkt nära mitten ut till mitten av kanten mot varje
  // riktning den går. Kurvan går in vinkelrätt mot kanten, så att den möter grannrutans flod jämnt.
  const RIVER_W = 0.2;
  const CITY_RIVER_W = 0.12;   // genom en boning: flodens bredd
  // Floden ligger nedsänkt i en fåra (Gustafs önskemål 2026-12-15): vattenytan i samma höjd som sjöar och kustvatten, så att
  // floden möter dem jämnt där den mynnar. Fåran är CH_DEPTH djup, med botten ut till CH_BED från mittlinjen och slänter upp
  // till markens höjd vid CH_TOP. Vattenbandet (RIVER_WATER_W) är bredare än floden och slutar under slänterna, så att
  // strandlinjen blir där vattnet möter slänten. Rutor med flod får sin mark som en egen yta med fåran, och rutans sexkant
  // sjunker till FLOOR_TOP under fårans botten; en kant ned till den fyller ut mot lägre grannar.
  const WATER_LEVEL = WATER_TOP + 0.004, CH_DEPTH = 0.07, CH_BED = 0.07, CH_TOP = 0.2, RIVER_WATER_W = 0.26;
  const FLOOR_TOP = LAND_TOP - CH_DEPTH - 0.015, RIVER_DETAIL = 18;
  const BANK_RGB = new THREE.Color(tone(T.riverBank)).toArray(), TRAMPLED_RGB = new THREE.Color(tone(COLORS.city.trampled)).toArray();
  // genom en boning är floden smalare och vidgas till vanlig bredd ut mot kanten (t = 0..1 längs linjen från mitten)
  const cityEdge = t => Math.max(0, Math.min(1, (t - 0.6) / 0.4));
  const cityWidth = t => CITY_RIVER_W + (RIVER_W - CITY_RIVER_W) * cityEdge(t);
  const edgeMid = d => { const w = toWorld(DIRS[d][0], DIRS[d][1]); return [w.x / 2, w.z / 2]; };
  let riverPts = [];   // punkter längs flodens mitt på rutan (lokala koordinater), för att hålla dekor borta
  const nearRiver = (x, z) => riverPts.some(([px, pz]) => Math.hypot(x - px, z - pz) < RIVER_W / 2 + 0.1);
  const bezier = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return [0, 1].map(k => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
  };
  // Ett vattenband längs punkterna (lokala), med bredd w(t) (t = 0..1 längs bandet), överallt i vattnets höjd: genom en kulle
  // skär floden rakt igenom (Gustafs önskemål 2026-12-22, förut följde den kullen uppåt)
  // ends: flodens riktning i första och sista punkten. Ändarna skärs av vinkelrätt mot den, så att två band möts utan springa mitt på
  // rutan och vid kanten (rättat 2026-12-23; förut togs riktningen från sista biten, som var lite sned)
  // ys: vattnets höjd i varje punkt, när floden rinner utför från en kulle (springLevels)
  const FOAM_RGB = new THREE.Color(tone(T.foam)).toArray(), RIVER_RGB = new THREE.Color(tone(FEATURES.river?.look?.color ?? T.river)).toArray();
  const addRibbon = (x, z, pts, w, ends, ys = null) => {
    // där vattnet forsar: ljusa ränder tvärs över, starkast upptill, som när solen glittrar i forsen (Gustafs val 2026-12-23). Inbyggt i färgen,
    // så att det syns åt alla håll; lite svagare där solen redan ligger på
    const rush = (k, n) => {
      if (!ys) return 0;
      const a = Math.max(0, k - 2), b = Math.min(pts.length - 1, k + 2), dx = pts[b][0] - pts[a][0], dz = pts[b][1] - pts[a][1], l = Math.hypot(dx, dz) || 1;
      const steep = smooth(0.08, 0.4, (ys[a] - ys[b]) / l), sun = Math.max(0, (dx * -0.68 + dz * 0.74) / l), stripe = Math.abs(Math.sin(n * 12.9898 + curTile) * 43758.5453) % 1;
      return steep * (0.3 + 0.6 * stripe) * (1 - 0.35 * n / pts.length) * (1 - 0.5 * sun);
    };
    const last = pts.length - 1;
    for (let k = 0; k < pts.length - 1; k++) {
      const side = (n, [ax, az], [bx, bz]) => {
        const [dx, dz] = n === 0 ? ends[0] : n === last ? ends[1] : [bx - ax, bz - az], len = Math.hypot(dx, dz) || 1, h = w(n / last) / 2;
        return [-dz / len * h, dx / len * h];
      };
      const a = pts[k], b = pts[k + 1];
      const na = side(k, pts[Math.max(0, k - 1)], pts[k + 1]), nb = side(k + 1, pts[k], pts[Math.min(pts.length - 1, k + 2)]);
      const ya = ys?.[k] ?? WATER_LEVEL, yb = ys?.[k + 1] ?? WATER_LEVEL, fa = rush(k, k), fb = rush(k + 1, k);
      const at = (p, n, sgn, y) => [x + p[0] + n[0] * sgn, y, z + p[1] + n[1] * sgn];
      const A1 = at(a, na, 1, ya), A2 = at(a, na, -1, ya), B1 = at(b, nb, 1, yb), B2 = at(b, nb, -1, yb);
      for (const f of [fa, fb, fb, fa, fb, fa]) riverCol.push(...RIVER_RGB.map((c, m) => (c + (FOAM_RGB[m] * 1.35 - c) * f) / c));
      riverRibbon.push(...A1, ...B1, ...B2, ...A1, ...B2, ...A2);   // uppåtvända trianglar
      for (let v = 0; v < 6; v++) riverTiles.push(curTile);
    }
  };
  const isShown = i => !revealed || revealed.has(i);

  // Vägarnas band: punkter (lokala), höjd och färg per punkt
  const ROAD_W = 0.12, ROAD_BRIDGE_IN = 0.13, ROAD_BRIDGE_OUT = 0.21;
  const ROAD_RGB = new THREE.Color(tone(T.road)).toArray(), BRIDGE_RGB = new THREE.Color(tone(T.bridge)).toArray();
  const STONE_BRIDGE_RGB = new THREE.Color(tone(T.stoneBridge)).toArray();
  // förstörd bro (map.wrecks, Gustafs önskemål 2026-12-19): vägen och brofästena ritas kvar, men bron är av
  const brokenBridge = i => (map.roads?.[i] ? null : map.wrecks?.[i]?.bridge ?? null);
  const roadAt = j => !!map.roads?.[j] || !!brokenBridge(j);   // väg att rita
  const stoneBridge = i => map.bridges?.[i]?.kind === "stone" || brokenBridge(i) === "stone";   // stenbro (Gustafs beslut 2026-12-18): träbrons form i stenfärg
  // Slitna grusvägar (Gustafs önskemål 2026-12-18): tvärsnittet har en ljusare, upptrampad mitt och mörkare kanter, i skarpa
  // ytor utan toning (Gustafs önskemål 2026-12-19: den tonade vägen såg suddig ut). Bredden varierar lite längs vägen men är alltid ROAD_W i bandets ändar, så att
  // rutorna möts jämnt. Varje hörn följer markens höjd; på bron (bs = 1) är bandet plant och i brons färg.
  const ROAD_CROSS = [-1.2, -0.84, -0.28, 0.28, 0.84, 1.2], ROAD_EDGE = 0.74, ROAD_MID = 1.12;
  const ROAD_BAND = [ROAD_EDGE, ROAD_MID, ROAD_MID, ROAD_MID, ROAD_EDGE];   // färgen på ytan mellan två hörn i tvärsnittet
  const ROAD_Y = 0.008, VERGE_Y = 0.004, EDGE_DROP = 0.0015;   // ytterkanten ligger lägst, så att en annan vägs mitt syns över den i en korsning
  const roadRgb = shade => ROAD_RGB.map(c => Math.min(1, c * shade));
  const addRoad = (x, z, pts, ys, bs, { surf, deck, width = () => 1, ends = [] }) => {
    const rows = pts.map(([px, pz], k) => {
      const [ax, az] = pts[Math.max(0, k - 1)], [bx, bz] = pts[Math.min(pts.length - 1, k + 1)];
      let dx = bx - ax, dz = bz - az;
      // i skarven mot grannrutan eller bron: exakt den gemensamma riktningen, annars blir det en spricka (2026-12-19)
      const end = k === 0 || k === pts.length - 1 ? ends.find(e => Math.hypot(e.p[0] - px, e.p[1] - pz) < 1e-6) : null;
      if (end) { const s = Math.sign(dx * end.out[0] + dz * end.out[1]) || 1; dx = end.out[0] * s; dz = end.out[1] * s; }
      const len = Math.hypot(dx, dz) || 1, b = bs[k], here = surf(px, pz);
      const half = ROAD_W / 2 * (1 + (width(k / (pts.length - 1)) - 1) * (1 - b));
      return ROAD_CROSS.map((c, n) => {
        const off = half * (c + (Math.sign(c) * Math.min(1, Math.abs(c) / 0.9) - c) * b);
        const vx = px - dz / len * off, vz = pz + dx / len * off;
        const verge = n > 0 && n < ROAD_CROSS.length - 1 ? 0 : (VERGE_Y - ROAD_Y) * (1 - b);
        return { p: [x + vx, ys[k] + verge + (surf(vx, vz) - here) * (1 - b), z + vz], b };
      });
    });
    for (let k = 0; k < rows.length - 1; k++) for (let n = 0; n < ROAD_CROSS.length - 1; n++) {
      // ytterkantens inre hörn går in lite under mitten, så att marken inte syns i skarven
      const last = ROAD_CROSS.length - 1, tuck = (r, m, to) => ({ p: r[m].p.map((v, q) => v + (r[to].p[q] - v) * 0.15), b: r[m].b });
      const lo = r => (n === last - 1 ? tuck(r, n, n - 1) : r[n]), hi = r => (n === 0 ? tuck(r, 1, 2) : r[n + 1]);
      const A = rows[k], B = rows[k + 1], quad = [hi(A), hi(B), lo(B), hi(A), lo(B), lo(A)];   // uppåtvänt
      // kanten en hårsmån under mitten, så att den inte syns som ett streck genom vägen i en korsning
      const rgb = roadRgb(ROAD_BAND[n]), dy = ROAD_BAND[n] === ROAD_EDGE ? EDGE_DROP : 0;
      for (const { p, b } of quad) { roadPos.push(p[0], p[1] - dy * (1 - b), p[2]); roadCol.push(...rgb.map((v, m) => v + (deck[m] - v) * b)); roadTiles.push(curTile); }
    }
  };
  // En rund, lite ojämn plan där vägar möts eller tar slut
  const addRoadPatch = (x, z, [cx, cz], rnd, { surf }) => {
    const N = 12, phase = rnd() * 6, at = (r, a, y) => {
      const vx = cx + Math.cos(a) * r, vz = cz + Math.sin(a) * r;
      return [x + vx, LAND_TOP + y + surf(vx, vz), z + vz];
    };
    const spokes = Array.from({ length: N }, (_, k) => {
      const a = -k / N * Math.PI * 2, r = ROAD_W * (0.62 + 0.07 * Math.sin(a * 3 + phase) + 0.04 * Math.sin(a * 2 - phase));
      return [at(r * 0.85, a, ROAD_Y), at(r * 1.14, a, VERGE_Y), at(r * 0.75, a, ROAD_Y)];
    });
    const mid = at(0, 0, ROAD_Y), put = (shade, ...tri) => tri.forEach(p => { roadPos.push(p[0], p[1] - (shade === ROAD_EDGE ? EDGE_DROP : 0), p[2]); roadCol.push(...roadRgb(shade)); roadTiles.push(curTile); });
    spokes.forEach((A, k) => {
      const B = spokes[(k + 1) % N];
      put(ROAD_MID, mid, A[0], B[0]);
      put(ROAD_EDGE, A[2], A[1], B[1], A[2], B[1], B[2]);
    });
  };
  // Där vägen går över kanten i riktning d mot granne j: punkten och riktningen ut ur rutan. Båda rutorna räknar fram samma
  // punkt och riktning, så att vägen fortsätter mjukt. Mot boningar, fästningar och hamnar går den rakt över kantens mitt
  // (där porten eller bryggan är). Går floden ut genom samma kant flyttas punkten åt sidan (Gustafs önskemål 2026-12-13).
  const roadRng = (a, b) => makeRng((Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 83492791) ^ decoSalt) >>> 0);
  const roadEdge = (i, d, j) => {
    const [ex, ez] = edgeMid(d), el = Math.hypot(ex, ez) || 1, out = [ex / el, ez / el];
    let t = [-out[1], out[0]];
    if (t[0] < -1e-6 || (Math.abs(t[0]) <= 1e-6 && t[1] < 0)) t = [-t[0], -t[1]];   // samma riktning i världen från båda håll
    if ((map.rivers?.[i] ?? []).includes(d)) return { p: [ex + t[0] * 0.22, ez + t[1] * 0.22], out };
    const mirrored = grid.neighbors(j).some(n => n.j === i && DIRS[n.d][0] === -DIRS[d][0] && DIRS[n.d][1] === -DIRS[d][1]);
    if (!mirrored || [i, j].some(k => cityTiles.has(k) || map.forts?.[k] || map.harbors?.[k])) return { p: [ex, ez], out };
    const rnd = roadRng(Math.min(i, j), Math.max(i, j)), off = (rnd() - 0.5) * 0.24, a = (rnd() - 0.5) * 0.45;
    const co = Math.cos(a), si = Math.sin(a);
    return { p: [ex + t[0] * off, ez + t[1] * off], out: [out[0] * co - out[1] * si, out[0] * si + out[1] * co] };
  };
  // Vägens mittlinjer på en ruta utan flod: från en punkt nära mitten ut till varje kant. Två vägar blir en sammanhängande kurva,
  // vid fler går de två som ligger mest mitt emot varandra igenom. Små krökar längs vägen, som dör ut mot ändarna.
  const roadCurves = (edges, mid, rnd) => {
    let through = null;
    for (let a = 0; a < edges.length; a++) for (let b = a + 1; b < edges.length; b++) {
      const dot = edges[a].out[0] * edges[b].out[0] + edges[a].out[1] * edges[b].out[1];
      if (!through || dot < through.dot) through = { a, b, dot };
    }
    const curves = edges.map(({ p, out }, n) => {
      let t = [p[0] - mid[0], p[1] - mid[1]];
      if (through && (n === through.a || n === through.b)) {
        const A = edges[through.a].p, B = edges[through.b].p, s = n === through.b ? 1 : -1;
        t = [(B[0] - A[0]) * s, (B[1] - A[1]) * s];
      }
      const tl = Math.hypot(...t) || 1, k = 0.26 + rnd() * 0.08;
      const amp = (0.006 + rnd() * 0.01) * (rnd() < 0.5 ? -1 : 1), turns = 0.5 + rnd() * 0.3;   // långa, svaga böjar
      const nl = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1, side = [-(p[1] - mid[1]) / nl, (p[0] - mid[0]) / nl];
      return Array.from({ length: 19 }, (_, q) => {
        const s = q / 18, c = bezier(mid, [mid[0] + t[0] / tl * k, mid[1] + t[1] / tl * k], [p[0] - out[0] * k, p[1] - out[1] * k], p, s);
        const w = amp * Math.sin(Math.PI * s) ** 2 * Math.sin(2 * Math.PI * turns * s);
        return [c[0] + side[0] * w, c[1] + side[1] * w];
      });
    });
    if (!through) return curves;
    // den genomgående vägen blir ett enda band, utan skarv i mitten
    return [[...curves[through.a]].reverse().concat(curves[through.b].slice(1)), ...curves.filter((_, n) => n !== through.a && n !== through.b)];
  };

  // Vägen rundar byggnaden på en förädlad ruta och resursen (Gustafs önskemål 2026-12-19): spots = [{ x, z, r }]. Punkterna inom r
  // skjuts ut till kanten och vägen slätas ut däromkring, som ett spänt rep. Ändarna och punkterna i fixed (där andra vägar ansluter) ligger kvar.
  const pushOut = ([px, pz], spot) => {
    const dx = px - spot.x, dz = pz - spot.z, d = Math.hypot(dx, dz);
    if (d >= spot.r) return [px, pz];
    const l = d || 1;
    return [spot.x + (d ? dx / l : -0.5) * spot.r, spot.z + (d ? dz / l : 0.87) * spot.r];
  };
  const pushAll = (p, spots) => spots.reduce(pushOut, p);
  const roundSpots = (pts, spots, fixed = []) => {
    if (!pts.some(([px, pz]) => spots.some(s => Math.hypot(px - s.x, pz - s.z) < s.r - 1e-6))) return pts;
    let out = pts;
    const last = pts.length - 1, held = k => k === 0 || k === last || fixed.includes(k);
    for (let n = 0; n < 40; n++)
      out = out.map((p, k) => (held(k) ? p : pushAll([0, 1].map(c => p[c] * 0.5 + (out[k - 1][c] + out[k + 1][c]) * 0.25), spots)));
    return out;
  };

  // Räcken på bron (Gustafs önskemål 2026-12-06): stolpar och en ledstång på båda sidor där bron går över vattnet
  const railMat = material(T.bridgeRail, "figure"), stoneRailMat = material(T.stoneBridgeRail, "figure");
  const addRailings = (x, z, pts, ys, bs, mat = mat) => {
    const [ax, az] = pts[0], [bx, bz] = pts[pts.length - 1], len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / len, nz = (bx - ax) / len, off = ROAD_W / 2 + 0.006, H = 0.05;
    const on = pts.map((_, k) => bs[k] > 0.3);
    for (const sgn of [-1, 1]) {
      let prev = null;
      pts.forEach(([px, pz], k) => {
        if (!on[k]) { prev = null; return; }
        const wx = x + px + nx * off * sgn, wz = z + pz + nz * off * sgn, top = ys[k] + H;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.014, H, 0.014), mat);
        post.position.set(wx, ys[k] + H / 2, wz);
        post.castShadow = true; post.userData.ownGeometry = true; post.userData.fogTile = curTile;
        group.add(post);
        if (prev) {
          const dx = wx - prev[0], dy = top - prev[1], dz = wz - prev[2], l = Math.hypot(dx, dy, dz);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(l, 0.01, 0.012), mat);
          rail.position.set((wx + prev[0]) / 2, (top + prev[1]) / 2, (wz + prev[2]) / 2);
          rail.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(dy, Math.hypot(dx, dz)));
          rail.castShadow = true; rail.userData.ownGeometry = true; rail.userData.fogTile = curTile;
          group.add(rail);
        }
        prev = [wx, top, wz];
      });
    }
  };

  // Rester av en förstörd bro i vattnet: några sneda plankor eller stenblock som sticker upp ur ytan
  const addBridgeDebris = (x, z, mid, cross, y, stone) => {
    const along = [-cross[1], cross[0]], m = material(stone ? T.stoneBridge : T.bridge, "figure");
    for (const [a, c, ry, tilt, l] of [[0.1, 0.02, 0.5, 0.35, 0.11], [0.17, -0.05, 2.1, -0.3, 0.08], [-0.02, 0.01, 1.2, 0.45, 0.09], [0.26, 0.03, 0.1, 0.2, 0.07]]) {
      const b = new THREE.Mesh(stone ? new THREE.BoxGeometry(l * 0.6, 0.045, 0.045) : new THREE.BoxGeometry(l, 0.012, 0.03), m);
      b.position.set(x + mid[0] + along[0] * a + cross[0] * c, y + 0.004, z + mid[1] + along[1] * a + cross[1] * c);
      b.rotation.set(0, ry, tilt);
      b.castShadow = true; b.userData.ownGeometry = true; b.userData.fogTile = curTile;
      group.add(b);
    }
  };

  // Kullarnas yta. hillMask(i, lx, lz) är 1 inne i kullen och går mot 0 vid kanter mot rutor som
  // inte är kullar (lx, lz = lokalt läge från rutans mitt); hillSurface ger höjden över marken.
  const isHillTile = j => j !== undefined && map.terrain[j] === "hill" && isShown(j);
  const wrapW = grid.wrapWidth || 0;
  const freq = f => (wrapW ? (Math.round(wrapW * f / (2 * Math.PI)) * 2 * Math.PI) / wrapW : f);   // går jämnt runt jorden
  const F1 = freq(3.1), F2 = freq(1.3), F3 = freq(5.3);
  const hillNoise = (wx, wz) => 0.5 * Math.sin(wx * F1 + wz * 1.7) + 0.35 * Math.sin(wx * F2 - wz * 2.9) + 0.15 * Math.sin(wx * F3 + wz * 4.1);
  const hillOpen = new Map();   // ruta -> riktningar mot grannar som inte är kullar
  const openDirs = i => {
    if (!hillOpen.has(i)) hillOpen.set(i, grid.neighbors(i).filter(({ j }) => !isHillTile(j)).map(({ d }) => d));
    return hillOpen.get(i);
  };
  const hillMask = (i, lx, lz) => openDirs(i).reduce((m, d) => m * smooth(0, HILL_SLOPE, EDGE_R - (lx * EDGE_N[d][0] + lz * EDGE_N[d][1])), 1);
  // Flod genom en kulle: floden skär rakt igenom i en ravin (Gustafs önskemål 2026-12-22, förut en grund dalgång uppe på
  // kullen). riverLines: ruta -> flodens mittlinjer på rutan (lokala punkter, samma som vattenbandet). Inom VALLEY_IN från
  // mittlinjen ligger marken som på platt mark (fåran), sedan stiger väggen till full höjd vid VALLEY_OUT. Väggen lutar
  // mindre än kameran ser nedåt, så att vattnet inte skyms av den närmaste kanten; i en boning är ravinen därför lika bred.
  const riverLines = new Map(), roadLines = new Map();   // roadLines: ruta -> vägens mittlinjer [x, z, höjd], för kärrorna (traffic.js)
  const VALLEY_IN = 0.09, VALLEY_OUT = 0.35;
  // väggens höjd (0..1): rak upp till halvvägs, sedan rundad mot kullens ovansida
  const wall = t => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? t * 4 / 3 : 1 - (1 - t) ** 2 * 4 / 3);
  const distToLines = (lines, x, z) => {
    let best = Infinity;
    for (const pts of lines) for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  };
  // Avståndet till floden i förhållande till dess bredd (smalare genom en boning)
  const riverGap = (i, lx, lz) => {
    const inCity = cityTiles.has(i);
    let best = Infinity;
    for (const pts of riverLines.get(i) ?? []) for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], dx = bx - ax, dz = bz - az;
      const u = Math.max(0, Math.min(1, ((lx - ax) * dx + (lz - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(lx - ax - dx * u, lz - az - dz * u) / (inCity ? cityWidth((k + u) / (pts.length - 1)) / RIVER_W : 1));
    }
    return best;
  };
  // En flod som börjar på en kulle (Gustafs önskemål 2026-12-23): vattnet ligger uppe på kullen i mitten, i en lika grund fåra som på fält, och
  // rinner utför till kanten. springs: ruta -> { d: kanten den rinner ut genom, ys: vattnets höjd i flodlinjens punkter }
  const springs = new Map();
  const springFall = (i, lx, lz) => {   // 1 uppe på kullen → 0 vid kanten, när kullen fortsätter på nästa ruta (annars sluttar den själv)
    const { d, cut } = springs.get(i);
    return cut ? smooth(0, 0.6, EDGE_R - (lx * EDGE_N[d][0] + lz * EDGE_N[d][1])) : 1;
  };
  const springLevel = (i, lx, lz) => {   // vattnets höjd vid närmaste punkten på floden
    const pts = riverLines.get(i)[0], { ys } = springs.get(i);
    let best = Infinity, y = ys[0];
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], dx = pts[k + 1][0] - ax, dz = pts[k + 1][1] - az, u = Math.max(0, Math.min(1, ((lx - ax) * dx + (lz - az) * dz) / (dx * dx + dz * dz || 1))), g = Math.hypot(lx - ax - dx * u, lz - az - dz * u);
      if (g < best) { best = g; y = ys[k] + (ys[k + 1] - ys[k]) * u; }
    }
    return y;
  };
  const waterY = (i, lx, lz) => (springs.has(i) ? springLevel(i, lx, lz) : WATER_LEVEL);
  const valleyAt = (i, lx, lz) => (riverLines.has(i) ? wall((distToLines(riverLines.get(i), lx, lz) - VALLEY_IN) / (VALLEY_OUT - VALLEY_IN)) : 1);
  // Fåran på ruta i i punkten (lx, lz): { h: hur mycket lägre marken är (≤ 0), wet: 1 i fåran → 0 utanför slänten }.
  // Den senaste punkten sparas: ytorna frågar efter samma punkt flera gånger i rad (höjd och färg), och avståndet till floden är dyrt
  let chLast = { h: 0, wet: 0 }, chI = -1, chX = 0, chZ = 0, chLines = null;
  const channelAt = (i, lx, lz) => {
    const lines = riverLines.get(i);
    if (!lines) return { h: 0, wet: 0 };
    if (i === chI && lx === chX && lz === chZ && lines === chLines) return chLast;
    chI = i; chX = lx; chZ = lz; chLines = lines;
    const best = riverGap(i, lx, lz);
    return chLast = { h: -CH_DEPTH * (1 - smooth(CH_BED, CH_TOP, best)), wet: 1 - smooth(CH_BED, CH_TOP + 0.04, best) };
  };
  // noValley: kullens yta som om floden inte var där (där figurerna står, Gustafs önskemål 2026-12-14); noChannel: utan fåran
  // (vägarnas höjd följer kullen, inte fåran)
  const hillSurface = (i, cx, cz, lx, lz, noValley = false, noChannel = noValley) => {
    const slope = hillSlope(i, cx, cz, lx, lz, noValley), camp = campAt(i, cx, cz);
    let h = slope;
    if (camp) {   // avsatsen under en förädling; ut mot rutans kant är kullen som förut, så att grannrutan möts
      const r = Math.hypot(lx - camp.x, lz - camp.z), lines = riverLines.get(i);   // floden och dess fåra lämnas i fred
      const edge = Math.min(...EDGE_N.map(([nx, nz]) => EDGE_R - (lx * nx + lz * nz)));
      h += (camp.h - slope) * (1 - smooth(camp.r + 0.04, camp.r + 0.28, r)) * smooth(0, 0.1, edge) * (lines ? smooth(VALLEY_IN, VALLEY_OUT, distToLines(lines, lx, lz)) : 1);
      if (camp.mine) h += mineBump(lx - camp.x, lz - camp.z);
    }
    if (noChannel) return h;
    const ch = channelAt(i, lx, lz);
    if (!springs.has(i)) return h + ch.h;
    const bed = springLevel(i, lx, lz) - LAND_TOP - (WATER_LEVEL - (LAND_TOP - CH_DEPTH));   // botten lika djupt under vattnet som annars
    return h + (bed - h) * (-ch.h / CH_DEPTH);
  };
  // Gruvan (Gustafs önskemål 2026-12-19): kullen höjer sig till en knöl med en inskuren öppning framtill (makeMineOpening).
  // mineFront: läget räknat från gruvans mitt, f = framåt genom öppningen och w = åt sidan.
  const MINE_H = 0.24, MINE_SIN = Math.sin(MINE_TURN), MINE_COS = Math.cos(MINE_TURN);
  const mineFront = (dx, dz) => ({ f: dx * MINE_SIN + dz * MINE_COS, w: dx * MINE_COS - dz * MINE_SIN });
  const mineBump = (dx, dz) => {
    const { f, w } = mineFront(dx, dz);
    const cut = smooth(0.07, 0.14, f) * (1 - smooth(0.09, 0.17, Math.abs(w)));   // skåran framför öppningen
    return MINE_H * (1 - smooth(0.12, 0.36, Math.hypot(w, f + 0.06))) * (1 - cut);
  };
  const hillSlope = (i, cx, cz, lx, lz, noValley) =>
    hillMask(i, lx, lz) * (HILL_H + 0.035 * hillNoise(cx + lx, cz + lz)) * (noValley ? 1 : springs.has(i) ? 1 - (1 - valleyAt(i, lx, lz)) * (1 - springFall(i, lx, lz)) : valleyAt(i, lx, lz));
  // Var resursen och byggnaden står (Gustafs önskemål 2026-12-21): resursen uppe till vänster och byggnaden uppe till höger, men
  // rinner en flod genom rutan flyttas de bort från den, till den närmaste platsen där de får plats bredvid floden och inte
  // står på varandra (går det inte: där de kommer längst från floden). Gäller resurser, utvinningar och utbrända utvinningar.
  const RES_AT = { x: -0.42, z: -0.3 }, BUILD_AT = { x: 0.22, z: -0.34 }, RES_R = 0.24;
  const spotCands = [0.3, 0.38, 0.46, 0.54].flatMap(rad => Array.from({ length: 36 }, (_, k) => ({ x: Math.cos(k / 36 * Math.PI * 2) * rad, z: Math.sin(k / 36 * Math.PI * 2) * rad })));
  const spotsOf = new Map();
  spotsAt = i => {
    if (spotsOf.has(i)) return spotsOf.get(i);
    const lines = riverLines.get(i), kind = builtKind(i), hasRes = !!map.resources?.[i];
    let res = RES_AT, build = BUILD_AT;
    const pond = springs.has(i) && riverLines.get(i)[0][0], rocks = pond ? [{ x: pond[0], z: pond[1], r: 0.2 }] : [];   // källdammen där floden börjar
    if (lines) {
      const place = (home, r, avoid) => {
        const room = p => distToLines(lines, p.x, p.z) - r - RIVER_W / 2;   // luft mellan floden och modellens kant
        const free = p => !avoid.some(o => Math.hypot(p.x - o.x, p.z - o.z) < o.r + r);
        if (room(home) >= 0.03 && free(home)) return home;
        const good = spotCands.filter(p => room(p) >= 0.03 && free(p));
        const near = p => Math.hypot(p.x - home.x, p.z - home.z);
        if (good.length) return good.reduce((a, b) => (near(b) < near(a) ? b : a));
        const open = spotCands.filter(free);
        return (open.length ? open : spotCands).reduce((a, b) => (room(b) > room(a) ? b : a));
      };
      if (hasRes) res = place(RES_AT, RES_R, rocks);
      if (kind != null) build = place(BUILD_AT, campRadius(kind) * 0.85, hasRes ? [{ ...res, r: RES_R }, ...rocks] : rocks);
    }
    const out = { res, build };
    if (lines || !map.rivers?.[i]?.length) spotsOf.set(i, out);   // floden ännu inte uträknad: spara inte
    return out;
  };
  // Förädling på en kulle (Gustafs önskemål 2026-12-19): byggnaden står på en avsats där kullen är utplanad, så att den varken
  // sjunker in i sluttningen eller svävar. Platsen är uppe till höger på rutan som på annan mark, men går en flod för nära väljs
  // platsen längst från floden (inte där resursen ligger). h = kullens medelhöjd under byggnaden (som om floden inte var där). Ger { x, z, r, h } eller null.
  const camps = new Map();
  const campAt = (i, cx, cz) => {
    if (camps.has(i)) return camps.get(i);
    const kind = isHillTile(i) ? builtKind(i) : null;
    let camp = null;
    if (kind != null) {
      const r = campRadius(kind), { x, z } = spotsAt(i).build;   // bort från floden (spotsAt)
      let sum = 0, n = 0;
      for (const q of [0, 0.5, 1]) for (let k = 0; k < (q ? 12 : 1); k++) {
        const a = k / 12 * Math.PI * 2;
        sum += hillSlope(i, cx, cz, x + Math.cos(a) * r * q, z + Math.sin(a) * r * q, true);
        n++;
      }
      camp = { x, z, r, mine: isMine(kind), h: sum / n };
    }
    camps.set(i, camp);
    return camp;
  };
  // Kullar som hänger ihop med en kulle med flod delas finare (12 i stället för 6 steg ut från
  // mitten), så att dalgången blir mjuk; hela sammanhängande kullområdet får samma delning, så att
  // ytorna möts utan glipor. Kullar utan flod ser ut som förut.
  const hillDetailOf = new Map();
  const hillDetail = i => {
    if (!hillDetailOf.has(i)) {
      const area = [i], seen = new Set([i]);
      for (let k = 0; k < area.length; k++)
        for (const { j } of grid.neighbors(area[k])) if (isHillTile(j) && !seen.has(j)) { seen.add(j); area.push(j); }
      const n = area.some(j => map.rivers?.[j]?.length || builtKind(j) != null) ? RIVER_DETAIL : 6;
      for (const j of area) hillDetailOf.set(j, n);
    }
    return hillDetailOf.get(i);
  };
  // Lägger till en yta för en ruta: sexkanten delas i små trianglar (samma delning längs kanterna som grannens, så att
  // ytorna möts). at(lx, lz) ger [höjd över LAND_TOP, färg]. Rutor med flod får en kant ned till den nedsänkta sexkanten.
  const hexCorner = k => { const a = Math.PI / 2 + k * Math.PI / 3; return [Math.cos(a), Math.sin(a)]; };
  const addSurface = (i, cx, cz, N, at) => {
    const vert = ([lx, lz, h, rgb]) => {
      hillPos.push(cx + lx, LAND_TOP + 0.003 + h, cz + lz);
      hillCol.push(...rgb);
      hillTiles.push(i);
    };
    for (let k = 0; k < 6; k++) {
      const [ax, az] = hexCorner(k), [bx, bz] = hexCorner(k + 1);
      const P = (a, b) => [ax * a / N + (bx - ax) * b / N, az * a / N + (bz - az) * b / N];   // a = steg ut, b = steg längs
      // varje punkt räknas ut en gång och används av alla trianglar runt den (prestanda, 2026-12-23: förut upp till sex gånger)
      const rowAt = a => Array.from({ length: a + 1 }, (_, b) => { const [lx, lz] = P(a, b); return [lx, lz, ...at(lx, lz)]; });
      let row = rowAt(0);
      for (let a = 0; a < N; a++) {
        const next = rowAt(a + 1);
        for (let b = 0; b <= a; b++) {
          vert(row[b]); vert(next[b + 1]); vert(next[b]);
          if (b < a) { vert(row[b]); vert(row[b + 1]); vert(next[b + 1]); }
        }
        row = next;
      }
      if (!map.rivers?.[i]?.length) continue;
      // kanten ned till den nedsänkta sexkanten (båda hållen, så att den syns från alla sidor)
      for (let b = 0; b < N; b++) {
        const p = row[b], q = row[b + 1], [, , hp, cp] = p, [, , hq, cq] = q;
        const dark = c => c.map(v => v * 0.8);
        const top = (pt, h) => [cx + pt[0], LAND_TOP + 0.003 + h, cz + pt[1]], low = pt => [cx + pt[0], FLOOR_TOP, cz + pt[1]];
        const A = top(p, hp), B = top(q, hq), C = low(q), D = low(p);
        for (const tri of [[A, B, C], [A, C, D], [A, C, B], [A, D, C]]) for (const v of tri) hillPos.push(...v);
        for (const c of [cp, cq, cq, cp, cq, cp, cp, cq, cq, cp, cp, cq]) hillCol.push(...dark(c));
        for (let v = 0; v < 12; v++) hillTiles.push(i);
      }
    }
  };
  // fårans slänter i lerans färg (genom en boning: byns trampade mark)
  const bankColor = (i, lx, lz, rgb) => {
    const w = channelAt(i, lx, lz).wet;
    if (!w) return rgb;
    const bank = cityTiles.has(i) ? TRAMPLED_RGB : BANK_RGB;
    return rgb.map((c, k) => c + (bank[k] - c) * w * 0.85);
  };
  // Genom en boning slutar plattan en bit från floden: marken däremellan får plattans färg, annars syns rutans egen färg som en
  // taggig kant längs vattnet (Gustafs önskemål 2026-12-23). Bara nära floden, så att plattans mjuka kant inte ritas dubbelt
  const townAt = (i, lx, lz) => (cityTiles.has(i) && riverLines.has(i) ? townCover(lx, lz) * (1 - smooth(0.2, 0.3, distToLines(riverLines.get(i), lx, lz))) : 0);
  const townColor = (i, lx, lz, rgb) => { const w = townAt(i, lx, lz); return w ? rgb.map((c, k) => c + (TRAMPLED_RGB[k] - c) * w) : rgb; };
  // fåran är smalare genom en boning och behöver en finare delning
  const riverDetail = i => RIVER_DETAIL * (cityTiles.has(i) ? 3 : 1);
  // Kullens yta
  // med flod dubbelt så fint, så att ravinens väggar inte blir taggiga; i en boning tre gånger: fåran är smalare där, och en grov
  // yta skulle sticka upp genom vattnet (2026-12-19)
  const addHill = (i, cx, cz) => addSurface(i, cx, cz, hillDetail(i) * (riverLines.has(i) ? (cityTiles.has(i) ? 3 : 2) : 1), (lx, lz) => {
    const m = hillMask(i, lx, lz), h = hillSurface(i, cx, cz, lx, lz), n = hillNoise(cx + lx, cz + lz);
    const k = smooth(0.05, 0.55, m), shade = 1 + 0.05 * n;   // gräs vid foten, sten i ravinens väggar
    const rgb = blendAt(i, cx, cz, lx, lz, [0, 1, 2].map(c => (HILL_GRASS[c] + (HILL_ROCK[c] - HILL_GRASS[c]) * k) * shade));
    // mellan byns trampade mark och floden: samma färg som byn, inte kullens sten
    const town = townAt(i, lx, lz);
    // trampad jord framför gruvans öppning
    const camp = campAt(i, cx, cz), front = camp?.mine ? mineFront(lx - camp.x, lz - camp.z) : null;
    const dirt = front ? Math.max(town, smooth(0.08, 0.14, front.f) * (1 - smooth(0.3, 0.42, front.f)) * (1 - smooth(0.1, 0.2, Math.abs(front.w)))) : town;
    return [h, bankColor(i, lx, lz, dirt ? rgb.map((c, n2) => c + (TRAMPLED_RGB[n2] - c) * dirt) : rgb)];
  });
  // Mjukt brus utan riktning, 0–1, som går ihop runt jorden: size = ungefärlig storlek på fläckarna, k = vilket brus
  const softNoise = (size, k, lean = 0) => {
    const n = wrapW ? Math.max(1, Math.round(wrapW / size)) : 0, sx = wrapW ? wrapW / n : size;
    const at = (a, b) => { const s = Math.sin((n ? ((a % n) + n) % n : a) * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
    const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
    return (wx, wz) => {
      const u = (wx + lean * wz) / sx, v = wz / size, a = Math.floor(u), b = Math.floor(v), p = ease(u - a), q = ease(v - b);
      return (at(a, b) * (1 - p) + at(a + 1, b) * p) * (1 - q) + (at(a, b + 1) * (1 - p) + at(a + 1, b + 1) * p) * q;
    };
  };
  // Fälten: stora, lugna fläckar i två gröna toner utan riktning, så att de inte liknar vattnets vågor (Gustafs val 2026-12-23; förut
  // fyra toner i avlånga stråk)
  const FIELD_LO = new THREE.Color(tone(0x86b154)).toArray(), FIELD_HI = new THREE.Color(tone(0xa6cc6c)).toArray();
  const patchBig = softNoise(1.6, 11, 0.5), patchSmall = softNoise(0.75, 12, -0.4);
  const fieldColor = (wx, wz) => {
    const t = smooth(0.25, 0.75, 0.65 * patchBig(wx, wz) + 0.35 * patchSmall(wx, wz));
    return FIELD_LO.map((c, m) => c + (FIELD_HI[m] - c) * t);
  };
  // Mjuka övergångar mellan terräng av olika slag: nära en kant tonas marken mot grannens färg. Vikterna räknas från hur nära punkten ligger
  // varje ruta, så att båda rutorna får samma färg på kanten och hörnen där tre möts går ihop
  const BLEND_W = 0.28, GROUND_N = 8;   // så långt in på rutan övergången når, och hur fint enfärgad mark och fält delas
  const landColorOf = j => { const { q, r } = grid.coord(j), first = makeRng((Math.imul(q, 73856093) ^ Math.imul(r, 19349663) ^ decoSalt) >>> 0)(), c = terrainInfo(map.terrain[j]).look?.colors ?? [T.landFallback]; return c[Math.floor(first * c.length)]; };
  const decorOf = j => terrainInfo(map.terrain[j]).look?.decor;
  const isOpenLand = j => j !== undefined && map.terrain[j] != null && isShown(j) && !isSea(map.terrain[j]);
  const flatRgb = new Map(), SAND_FLAT = 0.98;   // sandens ljus mellan åsarna
  const baseAt = (j, wx, wz) => {
    const kind = decorOf(j);
    if (kind === "grass") return fieldColor(wx, wz);
    if (kind === "hills") { const k = 1 + 0.05 * hillNoise(wx, wz); return HILL_GRASS.map(c => c * k); }
    if (!flatRgb.has(j)) { const c = new THREE.Color(tone(landColorOf(j))).toArray(); flatRgb.set(j, kind === "dunes" ? c.map(v => v * SAND_FLAT) : c); }
    return flatRgb.get(j);
  };
  const blendNear = new Map();
  const blendAt = (i, cx, cz, lx, lz, own) => {
    if (!blendNear.has(i)) {
      const near = grid.neighbors(i).filter(({ j }) => isOpenLand(j)).map(({ d, j }) => { const o = toWorld(...DIRS[d]); return { j, x: o.x, z: o.z, same: decorOf(j) === decorOf(i) && ["grass", "hills", "dunes"].includes(decorOf(i)) }; });
      blendNear.set(i, near.some(n => !n.same) ? near : null);
    }
    const near = blendNear.get(i);
    if (!near) return own;
    const far = (x, z) => { let m = -1; for (const [nx, nz] of EDGE_N) m = Math.max(m, x * nx + z * nz); return m; };
    if (far(lx, lz) < EDGE_R - BLEND_W - 0.07) return own;
    const wx = cx + lx, wz = cz + lz, px = lx + 0.05 * hillNoise(wx, wz * 2.1), pz = lz + 0.05 * hillNoise(wx * 2, wz + 3);   // lite ojämn gräns
    const weight = r => smooth(0, 1, (EDGE_R + BLEND_W - r) / (2 * BLEND_W));
    let sum = weight(far(px, pz)), out = own.map(c => c * sum);
    for (const n of near) {
      const w = weight(far(px - n.x, pz - n.z));
      if (w < 1e-4) continue;
      const c = n.same ? own : baseAt(n.j, wx, wz);
      sum += w; out = out.map((v, k) => v + c[k] * w);
    }
    return sum > 1e-4 ? out.map(v => v / sum) : own;
  };
  // Enfärgad mark utan flod (skog, tundra, is, berg): en egen yta bara när den ska tona mot en granne
  const addGround = (i, cx, cz) => {
    if (!grid.neighbors(i).some(({ j }) => isOpenLand(j))) return;
    const rgb = baseAt(i, cx, cz);
    addSurface(i, cx, cz, GROUND_N, (lx, lz) => [0, blendAt(i, cx, cz, lx, lz, rgb)]);
  };
  const addField = (i, cx, cz) => addSurface(i, cx, cz, riverLines.has(i) ? riverDetail(i) : GROUND_N,
    (lx, lz) => [channelAt(i, lx, lz).h, bankColor(i, lx, lz, townColor(i, lx, lz, blendAt(i, cx, cz, lx, lz, fieldColor(cx + lx, cz + lz))))]);
  // Platt mark med flod: rutans färg, och fåran där floden går
  const addRiverLand = (i, cx, cz, color) => {
    const rgb = new THREE.Color(tone(color)).toArray();
    addSurface(i, cx, cz, riverDetail(i), (lx, lz) => [channelAt(i, lx, lz).h, bankColor(i, lx, lz, townColor(i, lx, lz, blendAt(i, cx, cz, lx, lz, rgb)))]);
  };
  // Outforskat: en upphöjd beige sexkant (lite olika nyanser, så att rutorna går att skilja åt)
  const addCloud = (x, z) => {
    clouds.push({ m: matrix(x, -0.3, z, 1, CLOUD_TOP + 0.3, 1), c: pick(T.unexplored) });
  };

  // Bergen (mountains.js): bergsrutor intill varandra växer ihop till en kedja
  const fallPos = [], fallCol = [], fallTiles = [];   // vattenfall där en flod börjar på ett berg
  const peakPos = [], peakCol = [], peakTiles = [], peakFaces = new Map();
  const isPeakTile = j => j !== undefined && terrainInfo(map.terrain[j]).look?.decor === "peaks" && isShown(j);
  const facesOf = i => {
    if (!peakFaces.has(i)) { const nb = []; for (const { d, j } of grid.neighbors(i)) nb[d] = isPeakTile(j) ? j : null; peakFaces.set(i, mountainFaces(i, { salt: decoSalt, neighbor: d => nb[d] ?? null, fall: map.rivers?.[i]?.[0] ?? null, low: WATER_LEVEL - LAND_TOP, fallOf: j => map.rivers?.[j]?.[0] ?? null })); }
    return peakFaces.get(i);
  };
  // rutans berg och grannarnas, som sticker in över kanten (för gränslinjernas höjd)
  const nearFaces = new Map();
  const facesNear = i => {
    if (!nearFaces.has(i)) nearFaces.set(i, [...facesOf(i), ...grid.neighbors(i).filter(n => isPeakTile(n.j)).flatMap(({ d, j }) => {
      const o = toWorld(...DIRS[d]); return facesOf(j).map(f => ({ p: f.p.map(([x, y, z]) => [x + o.x, y, z + o.z]) })); })]);
    return nearFaces.get(i);
  };
  const ROCKS = T.mountain.map(c => new THREE.Color(tone(c)).toArray()), SNOW = new THREE.Color(tone(T.snowCap)).toArray();
  const addMountain = (i, x, z) => {
    for (const face of facesOf(i)) {
      const rgb = ROCKS[Math.floor(rng() * ROCKS.length)], light = (0.95 + rng() * 0.1) * (face.shade ?? 1);
      for (const [p, snow] of splitSnow(face)) for (const [px, py, pz] of face.both ? [...p, ...p.toReversed()] : p) {
        peakPos.push(x + px, LAND_TOP + 0.002 + py, z + pz);
        peakCol.push(...(snow ? SNOW : rgb.map(c => c * light)));
        peakTiles.push(i);
      }
    }
  };

  const addFall = (i, x, z) => {
    const { quads, foam } = facesOf(i).water, water = new THREE.Color(tone(FEATURES.river?.look?.color ?? T.river)), white = new THREE.Color(tone(T.foam));
    for (const [[A, B, C, D], k] of quads) {
      const c = water.clone().lerp(white, Math.min(1, k));
      for (const [px, py, pz] of [A, C, B, A, D, C, A, B, C, A, C, D]) { fallPos.push(x + px, LAND_TOP + py, z + pz); fallCol.push(c.r, c.g, c.b); fallTiles.push(i); }
    }
    for (const [px, py, pz, s] of foam) mounds.push({ m: matrix(x + px, LAND_TOP + py, z + pz, s * 1.3, s * 0.7, s * 1.3, rng() * 6), c: T.foam });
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

  // Öknen: få, långa sandåsar med skarp rygg, flacka mot vinden och branta i lä, på tvären mot vattnets vågor (Gustafs val 2026-12-23;
  // förut täta vågor). En sammanhängande yta över hela kartan, så att åsarna går i varandra mellan ökenrutor. De planar ut mot andra
  // rutor, mot floden, vägen, resursen och byggnaden, och under pjäserna i mitten. Ger [höjd 0–1, skugga: + i lä, − mot ryggen]
  const R1 = freq(4.48) / (2 * Math.PI), R2 = freq(0.6), R3 = freq(1), RIDGE = 0.68, duneSize = softNoise(1.3, 21);
  const ridgeAt = (wx, wz) => { const p = wx * R1 + (-wz * 0.5 + 0.34 * Math.sin(wz * 1.7 + wx * R2) + 0.13 * Math.sin(wz * 4.1 - wx * R3)) * 1.15; return p - Math.floor(p); };
  // Punkten flyttad till ryggen om den ligger närmare än near, så att trianglarnas kanter följer den (annars blir ryggen taggig)
  const toRidge = (wx, wz, near) => {
    const d = ridgeAt(wx, wz) - RIDGE, e = 0.01, gx = (ridgeAt(wx + e, wz) - RIDGE - d) / e, gz = (ridgeAt(wx, wz + e) - RIDGE - d) / e, g = Math.hypot(gx, gz);
    return g < 0.2 || g > 5 || Math.abs(d) / g > near ? [0, 0] : [-d * gx / g ** 2, -d * gz / g ** 2];
  };
  const ridge = (wx, wz) => {
    const t = ridgeAt(wx, wz);
    const size = 0.55 + 0.45 * duneSize(wx, wz), h = t < RIDGE ? t / RIDGE : (1 - t) / (1 - RIDGE);
    const lee = smooth(RIDGE, RIDGE + 0.04, t);
    return [size * h ** 1.5, size * (lee * smooth(0, 0.35, h) - (1 - lee) * h * h * 0.5)];
  };
  const duneAt = new Map();   // ruta -> höjden över marken i (lx, lz)
  const dunePos = [], duneCol = [], duneTiles = [];
  const addDunes = (i, x, z, y, color) => {
    const sp = spotsAt(i), river = riverPts.slice();
    const avoid = [...(map.resources?.[i] ? [{ ...sp.res, r: 0.2 }] : []), ...(builtKind(i) != null ? [{ ...sp.build, r: 0.27 }] : [])];
    const open = grid.neighbors(i).filter(({ j }) => !(j !== undefined && map.terrain[j] != null && isShown(j)
      && terrainInfo(map.terrain[j]).look?.decor === "dunes" && !cityTiles.has(j))).map(({ d }) => d);
    const gap = (lx, lz) => river.reduce((m, [px, pz]) => Math.min(m, Math.hypot(lx - px, lz - pz)), Infinity);
    const lines = riverLines.get(i);
    const height = (lx, lz) => {
      let m = smooth(RIVER_W / 2 + 0.04, RIVER_W / 2 + 0.18, gap(lx, lz));   // floden och vägen
      if (lines) m *= smooth(CH_TOP - 0.04, CH_TOP + 0.14, distToLines(lines, lx, lz));   // vågorna börjar ovanför slänten
      for (const d of open) m *= smooth(0, 0.22, EDGE_R - (lx * EDGE_N[d][0] + lz * EDGE_N[d][1]));
      for (const o of avoid) m *= smooth(o.r * 0.7, o.r + 0.1, Math.hypot(lx - o.x, lz - o.z));
      m *= 0.2 + 0.8 * smooth(0.44, 0.72, Math.hypot(lx * 0.72, lz));   // två pjäser står bredvid varandra
      return 0.001 + DUNE_HIGH * m * ridge(x + lx, z + lz)[0];
    };
    duneAt.set(i, height);
    const base = new THREE.Color(tone(color)), N = 16;
    // mörkare i lä, ljusare upp mot ryggen; platt sand har ingen skugga
    const sand = (h, lx, lz) => {
      const s = ridge(x + lx, z + lz)[1] * Math.min(1, h / 0.03), light = SAND_FLAT - (s > 0 ? 0.32 : 0.24) * s;
      return [base.r * light, base.g * light, base.b * light];
    };
    // med flod: sanden, slänten och fåran är en enda yta, så att kanten blir mjuk (rättat 2026-12-22; förut hoppade sanden över hela
    // trianglar vid floden, och kanten blev ett sågblad). Dubbelt så fin delning, så att hörnen möter grannrutans sand.
    if (lines) {
      addSurface(i, x, z, 2 * N, (lx, lz) => {
        const h = height(lx, lz);
        return [h - 0.003 + channelAt(i, lx, lz).h, bankColor(i, lx, lz, blendAt(i, x, z, lx, lz, sand(h, lx, lz)))];
      });
      return;
    }
    const corner = k => [Math.cos(Math.PI / 2 + k * Math.PI / 3), Math.sin(Math.PI / 2 + k * Math.PI / 3)];
    for (let k = 0; k < 6; k++) {
      const [ax, az] = corner(k), [bx, bz] = corner(k + 1);
      const at = (u, v) => {
        const lx = (ax * u + bx * v) / N, lz = (az * u + bz * v) / N;
        if (u + v >= N - 1) return [lx, lz];   // rutans kant måste möta grannens
        const [mx, mz] = toRidge(x + lx, z + lz, 0.42 / N);
        return [lx + mx, lz + mz];
      };
      const tri = pts => {
        for (const [lx, lz] of pts) {
          const h = height(lx, lz);
          dunePos.push(x + lx, y + h, z + lz);
          duneCol.push(...blendAt(i, x, z, lx, lz, sand(h, lx, lz)));
          duneTiles.push(i);
        }
      };
      for (let u = 0; u < N; u++) for (let v = 0; u + v < N; v++) {
        tri([at(u, v), at(u, v + 1), at(u + 1, v)]);
        if (u + v < N - 1) tri([at(u + 1, v), at(u, v + 1), at(u + 1, v + 1)]);
      }
    }
  };

  // Vattnet (Gustafs val 2026-12-22): stilla vågor med ljusare kammar och skum längs stränderna; sjöar nästan släta, kustvatten
  // med små vågor, havet med längre och högre. Rutor mot land delas finare, så att skumranden blir skarp. [våglängd i x, i z,
  // höjd, hur mycket kammen ljusnar]
  const WAVES = { lake: [freq(5), 15, 0.003, 0.14], coast: [freq(4), 10, 0.007, 0.22], water: [freq(2.6), 6, 0.012, 0.3] };
  const W1 = freq(2.1), W2 = freq(3.4), W3 = freq(11);
  const waterAt = new Map();   // ruta -> vågornas höjd över vattenytan i (lx, lz), för rutnätet
  const wPos = [], wCol = [], wIdx = [], wTiles = [];
  const crestOf = ([kx, kz], wx, wz) => {
    const p = wx * kx + wz * kz + 1.4 * Math.sin(wx * W1 + wz * 1.6);
    return Math.max(0, (0.5 + 0.5 * Math.sin(p)) ** 3 * (0.55 + 0.45 * Math.sin(wx * W2 - wz * 2.7)));
  };
  // Kustvatten och hav tonar över i varandra: varje punkt får färg och vågor från alla vattenrutor inom BLEND_R, viktade efter
  // avståndet till rutornas mitt. BLEND_R når aldrig längre än till grannrutorna, så att två rutor räknar lika längs sin kant.
  // Lägre BLEND_P ger bredare övergång. Sjöar är inte med.
  const BLEND_R = 1.7, BLEND_P = 3.2;
  const seaColor = new Map();   // ruta -> färgen
  const addWater = (i, x, z, t, color) => {
    const near = t === "lake" ? [] : grid.neighbors(i).filter(({ j }) => seaColor.has(j) && map.terrain[j] !== "lake").map(({ d, j }) => {
      const [nx, nz] = EDGE_N[d];
      return { x: nx * SQ3, z: nz * SQ3, color: seaColor.get(j), wave: WAVES[map.terrain[j]] ?? WAVES.water };
    });
    const all = [{ x: 0, z: 0, color: new THREE.Color(tone(color)), wave: WAVES[t] ?? WAVES.water }, ...near];
    const mixAt = (lx, lz) => {   // [vikt, ruta], vikterna blir 1 tillsammans
      if (all.length === 1) return [[1, all[0]]];
      let sum = 0;
      const out = all.map(o => { const w = Math.max(1e-9, 1 - ((lx - o.x) ** 2 + (lz - o.z) ** 2) / BLEND_R ** 2) ** BLEND_P; sum += w; return [w, o]; });
      for (const o of out) o[0] /= sum;
      return out;
    };
    const height = (lx, lz) => mixAt(lx, lz).reduce((h, [w, o]) => (w > 0.01 ? h + w * o.wave[2] * crestOf(o.wave, x + lx, z + lz) : h), 0.002);
    waterAt.set(i, height);
    // kanterna mot land; en flod som rinner ut där (landrutans riktning tillbaka) bryter skummet mitt på kanten
    const land = grid.neighbors(i).filter(({ j }) => j !== undefined && isLand(j) && isShown(j))
      .map(({ d, j }) => ({ d, mouth: !!map.rivers?.[j]?.includes((d + 3) % 6) }));
    const shore = (lx, lz) => land.reduce((best, { d, mouth }) => {
      const [nx, nz] = EDGE_N[d], u = Math.max(-0.5, Math.min(0.5, lz * nx - lx * nz));
      const dist = Math.hypot(lx - nx * EDGE_R + nz * u, lz - nz * EDGE_R - nx * u);
      return Math.min(best, dist + (mouth ? 0.2 * (1 - smooth(0.08, 0.2, Math.abs(u))) : 0));
    }, Infinity);
    const shallow = new THREE.Color(tone(T.shallowWater)), foam = new THREE.Color(tone(T.foam));
    const N = land.length ? 12 : 7, first = wPos.length / 3, at = new Map();
    const e1 = [0, 1], e2 = [-SQ3 / 2, 0.5];   // två hörn i sexkanten spänner upp ett trekantsnät
    for (let a = -N; a <= N; a++) for (let b = Math.max(-N, -a - N); b <= Math.min(N, -a + N); b++) {
      const lx = (a * e1[0] + b * e2[0]) / N, lz = (a * e1[1] + b * e2[1]) / N, wx = x + lx, wz = z + lz;
      const c = new THREE.Color(0, 0, 0);
      for (const [w, o] of mixAt(lx, lz)) {
        const f = w * (0.93 + o.wave[3] * 1.6 * crestOf(o.wave, wx, wz));
        c.r += o.color.r * f; c.g += o.color.g * f; c.b += o.color.b * f;
      }
      if (land.length) {
        const d = shore(lx, lz) + 0.025 * Math.sin(wx * W3 + wz * 9);
        c.lerp(shallow, 0.6 * (1 - smooth(0.04, 0.48, d)));
        c.lerp(foam, 0.9 * (1 - smooth(0.04, 0.11, d)) + 0.3 * smooth(0.14, 0.18, d) * (1 - smooth(0.19, 0.24, d)));
      }
      at.set(`${a},${b}`, first + at.size);
      wPos.push(wx, WATER_TOP + height(lx, lz), wz);
      wCol.push(c.r, c.g, c.b);
      wTiles.push(i);
    }
    for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) {
      const p = at.get(`${a},${b}`), q = at.get(`${a + 1},${b}`), r = at.get(`${a},${b + 1}`), u = at.get(`${a + 1},${b + 1}`);
      if (q === undefined || r === undefined) continue;
      if (p !== undefined) wIdx.push(p, r, q);
      if (u !== undefined) wIdx.push(q, r, u);
    }
  };

  const later = [];   // vattnet ritas när alla rutors färger är valda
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
      // kartor med kustvatten: havet är alltid mörkblått; äldre kartor: klarblått intill land
      const kind = (map.mapVersion ?? 0) < 4 && touchesLand(i) ? "shallow" : "deep";
      const waterColor = pick(look[kind] ?? [T.waterFallback]);
      waterTiles.push({ i, m: matrix(x, -0.3, z, 1, WATER_TOP + 0.3, 1), c: waterColor });
      seaColor.set(i, new THREE.Color(tone(waterColor)));
      later.push([i, x, z, t, waterColor]);
      continue;
    }
    const hasRiver = !!map.rivers?.[i]?.length;
    const landColor = pick(look.colors ?? [T.landFallback]);
    tiles.push({ i, m: matrix(x, -0.3, z, 1, (hasRiver ? FLOOR_TOP : LAND_TOP) + 0.3, 1), c: landColor });   // med flod: nedsänkt (fåran)
    const y = LAND_TOP;

    // Flod: från en punkt nära mitten (lite förskjuten, så att floden slingrar sig) ut till varje
    // kant den går mot. Två riktningar blir en sammanhängande S-formad kurva; källan är en rund
    // prick som floden rinner ut ur, och där flera flöden möts binder en rund pöl ihop dem.
    // surf: markens höjd för vägar och broar på kullar (utan fåran)
    const surf = look.decor === "hills"
      ? (dx, dz) => { const h = hillSurface(i, x, z, dx, dz, false, true); return h > 0.002 ? h + 0.02 : 0; }
      : () => 0;
    const dirs = map.rivers?.[i] ?? [];
    if (dirs.length) {
      const off = 0.08 + rng() * 0.1, oa = rng() * Math.PI * 2;
      const ends = dirs.map(edgeMid);
      // på ett berg börjar floden där vattenfallet slår ned
      const fall = look.decor === "peaks", fl = Math.hypot(...ends[0]);
      const mid = fall ? ends[0].map(v => v / fl * (FALL_END - 0.02)) : [Math.cos(oa) * off, Math.sin(oa) * off];
      // riktningen genom mitten: från första kanten mot den andra (eller mot den enda kanten)
      const through = ends.length >= 2 ? [ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]] : [ends[0][0] - mid[0], ends[0][1] - mid[1]];
      const tl = Math.hypot(...through) || 1, tan = [through[0] / tl, through[1] / tl];
      const dirsAt = [];   // riktningen i varje linjes ändar
      const lines = ends.map(([ex, ez], n) => {
        const inward = [-ex / Math.hypot(ex, ez), -ez / Math.hypot(ex, ez)];   // från kanten in mot mitten
        // tangenten i mitten pekar mot den här kanten (för den första kanten bakåt längs genomgången)
        const t = ends.length === 2 ? (n === 0 ? [-tan[0], -tan[1]] : tan) : [ex - mid[0], ez - mid[1]].map(v => v / (Math.hypot(ex - mid[0], ez - mid[1]) || 1));
        dirsAt.push([t, [ex, ez]]);
        const k1 = fall ? 0.14 : 0.2 + rng() * 0.08, k2 = fall ? 0.16 : 0.22 + rng() * 0.1;
        const pts = [], steps = look.decor === "hills" && dirs.length === 1 ? 24 : 10;
        for (let s = 0; s <= steps; s++) pts.push(bezier(mid, [mid[0] + t[0] * k1, mid[1] + t[1] * k1], [ex + inward[0] * k2, ez + inward[1] * k2], [ex, ez], s / steps));
        return pts;
      });
      riverLines.set(i, lines);   // kullen får en ravin där floden går, och en väg en bro
      if (look.decor === "hills" && dirs.length === 1) {
        springs.set(i, { d: dirs[0], cut: isHillTile(grid.neighbors(i).find(n => n.d === dirs[0])?.j), ys: null });
        let low = Infinity;   // aldrig uppför
        const ys = springs.get(i).ys = lines[0].map(([px, pz]) => (low = Math.min(low, Math.max(WATER_LEVEL, WATER_LEVEL + hillSlope(i, x, z, px, pz)))));
        // källdammen är plan: vattnet börjar slutta först utanför den
        const rim = lines[0].findIndex(([px, pz]) => Math.hypot(px - mid[0], pz - mid[1]) > RIVER_W * 0.82);
        for (let k = 0; k < rim; k++) ys[k] = ys[rim];
      }
      // genom en boning (Gustafs önskemål 2026-12-14): smalare flod med en strand i byns trampade färg på båda sidor;
      // ut mot kanten vidgas floden till vanlig bredd och stranden smalnar av, så att floden möter grannrutan som vanligt
      // (v0.452: stranden är fårans slänter i byns färg)
      const inCity = cityTiles.has(i);
      for (const [n, pts] of lines.entries()) {
        addRibbon(x, z, pts, inCity ? t => cityWidth(t) * RIVER_WATER_W / RIVER_W : () => RIVER_WATER_W, dirsAt[n], springs.get(i)?.ys);
        riverPts.push(...pts);
      }
      // skum där floden kommer ned från kullen, och där den rinner ut i hav eller sjö (Gustafs önskemål 2026-12-23)
      for (const [n, d] of dirs.entries()) {
        const j = grid.neighbors(i).find(e => e.d === d)?.j, sea = j !== undefined && map.terrain[j] != null && isSea(map.terrain[j]);
        if (!sea && !springs.has(i)) continue;
        const [ex, ez] = ends[n], l = Math.hypot(ex, ez), nx = ex / l, nz = ez / l;
        for (let k = 0; k < 7; k++) {
          const w = (k / 6 * 2 - 1) * 0.095, o = (sea ? 0.03 : 0) - 0.02 * Math.cos(k * 2.3) - (sea ? 0.25 : 0) * w * w / 0.1, g = 0.018 + 0.012 * Math.abs(Math.sin(k * 5.1 + i));
          mounds.push({ m: matrix(x + ex + nx * o - nz * w, WATER_LEVEL, z + ez + nz * o + nx * w, g * 1.3, g * 0.7, g * 1.3, k * 2 + i), c: T.foam });
        }
      }
      if (look.decor === "grass") addField(i, x, z);
      else if (look.decor !== "hills" && (look.decor !== "dunes" || cityTiles.has(i))) addRiverLand(i, x, z, landColor);   // kullar får fåran i addHill, öknen i addDunes
      // källan är en rund prick som floden rinner ut ur; där flera flöden möts en pöl som binder ihop
      if (ends.length !== 2 && !fall) {
        const pr = RIVER_W * (ends.length === 1 ? 0.8 : 0.55);
        riverPools.push({ m: matrix(x + mid[0], waterY(i, ...mid) - 0.0125, z + mid[1], pr, 0.02, pr) });
      }
    }

    // Väg: slingrande grusband från rutans mitt till kanten mot varje granne med väg (eller boning); där
    // bandet korsar floden lyfts det till en bro. En väg utan grannar blir en kort bit i mitten.
    const roadHere = roadAt(i);
    // hamnen j: landrutan bryggan går ut från (som harborShore i reglerna); vägen där går fram till bryggan
    // (Gustafs önskemål 2026-12-17)
    // en förstörd hamn: vägen dit ligger kvar
    const harborFrom = j => (!map.harbors?.[j] && map.wrecks?.[j]?.harbor != null ? map.wrecks[j].harbor : map.harbors?.[j] && !map.harbors[j].pick ? map.harbors[j].shore ?? grid.neighbors(j).find(({ j: k }) => k !== undefined && !isSea(map.terrain[k]))?.j : undefined);
    if (roadHere || cityTiles.has(i)) {
      const toward = grid.neighbors(i).filter(({ j }) => j !== undefined && isShown(j)
        && (roadHere ? roadAt(j) || cityTiles.has(j) || harborFrom(j) === i : roadAt(j))).map(({ d, j }) => roadEdge(i, d, j));
      const rnd = roadRng(i, i);   // egen slump, så att träd och stenar står kvar när vägen byggs
      const lines = riverLines.get(i);
      const line = (a, b, n) => Array.from({ length: n + 1 }, (_, s) => [a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n]);
      // byggnaden vägen ska runda (på kullar campAt, annars den fasta platsen); vägens halva bredd och lite luft därtill
      const kind = builtKind(i);
      const camp = kind != null ? campAt(i, x, z) : null;
      const sp = spotsAt(i), spots = cityTiles.has(i) ? [] : [...(map.resources?.[i] ? [{ ...sp.res, r: 0.34 }] : []),
        ...(kind != null ? [{ x: camp?.x ?? sp.build.x, z: camp?.z ?? sp.build.z, r: 0.33 + 0.08 }] : [])];   // sist: byggnaden går före resursen
      const broken = brokenBridge(i);
      let stubs = [];
      let segs, bridgeSeg = null, roadMid = null, joints = toward;
      // en boning på en flod har också en bro, den fungerar som en (Gustafs önskemål 2026-12-14)
      if ((roadHere || cityTiles.has(i)) && lines?.length && lines[0].length > 1) {
        // bro (Gustafs önskemål 2026-12-06): går alltid tvärs över hela floden vid flodens mitt på rutan, och vägen
        // från varje granne med väg går fram till brons fäste på sin sida av floden
        // börjar floden på en kulle går bron över en bit nedströms källdammen
        const near = springs.has(i) && !cityTiles.has(i) ? lines[0].findIndex(p => Math.hypot(p[0] - lines[0][0][0], p[1] - lines[0][0][1]) > 0.3) : 0;
        const mid = lines[0][near], nx = lines[0][near + 1][0] - mid[0], nz = lines[0][near + 1][1] - mid[1], nl = Math.hypot(nx, nz) || 1;
        const cross = [-nz / nl, nx / nl], L = 0.27;
        const ends = [[mid[0] - cross[0] * L, mid[1] - cross[1] * L], [mid[0] + cross[0] * L, mid[1] + cross[1] * L]];
        segs = [line(ends[0], ends[1], 12)];
        bridgeSeg = segs[0];
        if (broken) {   // två brofästen som löper ned i vattnet
          stubs = ends.map((e, n) => line(e, [mid[0] + cross[0] * (n ? 0.04 : -0.04), mid[1] + cross[1] * (n ? 0.04 : -0.04)], 10));
          segs = [...stubs];
          bridgeSeg = null;
          addBridgeDebris(x, z, mid, cross, waterY(i, ...mid), stoneBridge(i));
        }
        joints = [...toward, ...ends.map(p => ({ p, out: cross }))];
        for (const { p: e, out } of toward) {
          const sgn = (e[0] - mid[0]) * cross[0] + (e[1] - mid[1]) * cross[1] >= 0 ? 1 : -1;
          const end = ends[sgn > 0 ? 1 : 0];
          // mjuk kurva (Gustafs önskemål 2026-12-13): ut från kanten rakt in i rutan och in på bron längs brons riktning
          const span = Math.hypot(end[0] - e[0], end[1] - e[1]), k = Math.min(0.2, span * 0.45);
          segs.push(Array.from({ length: 13 }, (_, s) => bezier(e, [e[0] - out[0] * k, e[1] - out[1] * k],
            [end[0] + cross[0] * sgn * k, end[1] + cross[1] * sgn * k], end, s / 12)));
        }
      } else {
        // i en boning går vägen in till mitten; annars lite vid sidan om den
        const r = cityTiles.has(i) ? 0 : 0.03 + rnd() * 0.06, a = rnd() * Math.PI * 2;
        roadMid = [Math.cos(a) * r, Math.sin(a) * r];
        for (let n = 0; n < 6; n++) roadMid = pushAll(roadMid, spots);
        segs = roadCurves(toward, roadMid, rnd);
        if (!segs.length && roadHere) segs.push(Array.from({ length: 9 }, (_, s) => [-0.2 + 0.05 * s, 0.035 * Math.sin(s * 0.9)]));
      }
      if (spots.length) segs = segs.map(pts => (pts === bridgeSeg || stubs.includes(pts) ? pts : roundSpots(pts, spots, roadMid && toward.length > 2 && pts.length > 19 ? [18] : [])));
      for (const pts of segs) {
        const ys = [], bs = [];
        // på en kulle spänner bron över ravinen, från kant till kant
        const span = pts === bridgeSeg && look.decor === "hills" ? [surf(...pts[0]), surf(...pts.at(-1))] : null;
        for (const [k, [px, pz]] of pts.entries()) {
          const b = lines ? 1 - (span ? smooth(0.22, 0.27, distToLines(lines, px, pz)) : smooth(ROAD_BRIDGE_IN, ROAD_BRIDGE_OUT, distToLines(lines, px, pz))) : 0;   // 1 = på bron
          // bron välver sig lite över vattnet (Gustafs önskemål 2026-12-06: tydligare bro)
          const y = LAND_TOP + ROAD_Y + (span ? span[0] + (span[1] - span[0]) * k / (pts.length - 1) : surf(px, pz)) + b * 0.042 + (pts === bridgeSeg ? b * 0.035 : 0);
          // avbruten bro: från fästet ned under vattenytan mot mitten
          const sunk = stubs.includes(pts) ? 1 - smooth(0.04, 0.17, distToLines(lines, px, pz)) : 0;
          ys.push(y + (waterY(i, px, pz) - 0.03 - y) * sunk);
          bs.push(b);
        }
        const w1 = rnd() * 6, w2 = rnd() * 6;
        if (!stubs.includes(pts)) { if (!roadLines.has(i)) roadLines.set(i, []); roadLines.get(i).push(pts.map(([px, pz], k) => [px, pz, ys[k]])); }
        addRoad(x, z, pts, ys, bs, { surf, ends: joints, deck: stoneBridge(i) ? STONE_BRIDGE_RGB : BRIDGE_RGB,
          width: s => 1 + Math.sin(Math.PI * s) ** 2 * (0.06 * Math.sin(s * 5 + w1) + 0.03 * Math.sin(s * 9 + w2)) });
        // i en boning inga räcken: de stack upp genom foten på figurer som står där (Gustafs önskemål 2026-12-15)
        if (pts === bridgeSeg && !cityTiles.has(i)) addRailings(x, z, pts, ys, bs, stoneBridge(i) ? stoneRailMat : railMat);
        if (stubs.includes(pts)) addRailings(x, z, pts, ys, pts.map((p, k) => (distToLines(lines, ...p) > 0.09 ? bs[k] : 0)), stoneBridge(i) ? stoneRailMat : railMat);
        riverPts.push(...pts);   // ingen dekor på vägen
      }
      // där tre vägar möts eller vägen tar slut: en liten plan (inte i en boning, där är marken redan trampad)
      if (roadMid && !cityTiles.has(i) && toward.length !== 2) {
        if (toward.length) addRoadPatch(x, z, roadMid, rnd, { surf });
        else for (const end of [segs[0][0], segs[0].at(-1)]) addRoadPatch(x, z, end, rnd, { surf });
      }
      // en brygga tätt intill bron och en liten roddbåt en bit ut (båten: Gustafs beslut 2026-12-05, bryggan: 2026-12-22):
      // punkter på floden en viss bit från vägen, nära rutans mitt; båten ligger längs floden
      if (roadHere && lines && !broken) {   // varken båt eller brygga vid en förstörd bro
        const spot = (want, near = null) => {
          let best = null;
          for (const pts of lines) for (let k = 0; k < pts.length - 1; k++) for (let f = 0; f < 1; f += 0.2) {
            const px = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pz = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f;
            const gap = distToLines(segs, px, pz), r = Math.hypot(px, pz);
            if (gap < 0.12 || gap > 0.5 || r > 0.75) continue;
            if (near && Math.hypot(px - near.px, pz - near.pz) > 0.3) continue;   // båten på samma sida av bron
            const score = Math.abs(gap - want) + r * 0.05;
            if (!best || score < best.score) best = { px, pz, ang: Math.atan2(pts[k + 1][1] - pz, pts[k + 1][0] - px), score };
          }
          return best;
        };
        const jetty = bridgeSeg && spot(0.2), boatAt = spot(jetty ? 0.39 : 0.27, jetty);
        if (jetty) {
          const [ax, az] = bridgeSeg[0], [bx, bz] = bridgeSeg[bridgeSeg.length - 1], l = Math.hypot(bx - ax, bz - az) || 1;
          let dx = (bx - ax) / l, dz = (bz - az) / l;
          const nx = -Math.sin(jetty.ang), nz = Math.cos(jetty.ang);   // tvärs över floden
          const toCentre = nx * jetty.px + nz * jetty.pz > 0 ? -1 : 1;   // stranden mot rutans mitt
          if ((dx * nx + dz * nz) * toCentre < 0) { dx = -dx; dz = -dz; }
          const length = 0.125 / Math.max(0.65, Math.abs(dx * nx + dz * nz));   // snett över floden: längre till stranden
          const pier = makeJetty(dx, dz, length, waterY(i, jetty.px, jetty.pz), stoneBridge(i));
          pier.position.set(x + jetty.px, 0, z + jetty.pz);
          pier.traverse(o => { o.userData.fogTile = i; });
          group.add(pier);
        }
        if (boatAt) {
          const boat = makeBoat();
          boat.position.set(x + boatAt.px, waterY(i, boatAt.px, boatAt.pz) + 0.004, z + boatAt.pz);
          boat.rotation.y = -boatAt.ang;
          boat.userData.fogTile = i;
          group.add(boat);
        }
      }
    }

    // på en boningsruta står bara boningen: ingen dekor (Gustafs beslut 2026-12-03). Kullens yta ritas ändå, annars blir det
    // glipor och raka kanter mot kullarna bredvid (fel rättat 2026-12-19)
    if (!hasRiver && !["grass", "hills", "dunes"].includes(look.decor)) addGround(i, x, z);
    if (look.decor === "grass" && !hasRiver) addField(i, x, z);   // även runt byn på en boningsruta
    if (cityTiles.has(i)) {
      if (look.decor === "hills") addHill(i, x, z);
      continue;
    }
    if (look.decor === "grass") {
      for (const [dx, dz] of spots(rng() < 0.6 ? 5 : 0, 0.35, 0.85))
        flowers.push({ m: matrix(x + dx, y + 0.03, z + dz), c: pick(T.flowers) });
    } else if (look.decor === "dunes") {
      addDunes(i, x, z, y, landColor);
    } else if (look.decor === "trees") {
      for (const [dx, dz] of spots(6, 0.32, 0.86)) {
        const s = 0.85 + rng() * 0.45, px = x + dx, pz = z + dz, ry = rng() * 6;
        trunks.push({ m: matrix(px, y, pz, s, s, s) });
        if (rng() < 0.65) {
          const c = pick(T.pines);
          pinesLow.push({ m: matrix(px, y, pz, s, s, s, ry), c });
          pinesHigh.push({ m: matrix(px, y, pz, s, s, s, ry), c });
        } else {
          crowns.push({ m: matrix(px, y, pz, s, s * (0.9 + rng() * 0.3), s, ry), c: pick(T.leaves) });
        }
      }
    } else if (look.decor === "hills") {
      // upphöjd, stenig yta som växer samman med grannkullar (addHill), med kantiga stenar (grästuvorna,
      // som såg ut som små träd, är borttagna – Gustafs beslut 2026-12-03)
      addHill(i, x, z);
      const heightAt = (dx, dz) => hillSurface(i, x, z, dx, dz);
      const camp = campAt(i, x, z);
      for (const [dx, dz] of spots(4 + Math.floor(rng() * 3), 0.25, 0.85)) {
        const s = 0.55 + rng() * 0.6;
        if (camp && Math.hypot(dx - camp.x, dz - camp.z) < camp.r + 0.06) { rng(); pick(T.hillStones); continue; }   // inga stenar i byggnaden
        rocks.push({ m: matrix(x + dx, y + heightAt(dx, dz) - 0.01, z + dz, s, s * 0.8, s, rng() * 6), c: pick(T.hillStones) });
      }
    } else if (look.decor === "tundra") {
      // glest, brunaktigt gräs och några stenar
      for (const [dx, dz] of spots(4, 0.3, 0.88))
        tufts.push({ m: matrix(x + dx, y, z + dz, 0.7 + rng() * 0.4, 0.5 + rng() * 0.5, 0.7 + rng() * 0.4, rng() * 6), c: pick(T.tundraTufts) });
      for (const [dx, dz] of spots(1 + Math.floor(rng() * 2), 0.35, 0.85))
        rocks.push({ m: matrix(x + dx, y + 0.02, z + dz, 0.8 + rng() * 0.5, 0.6 + rng() * 0.4, 0.8 + rng() * 0.5, rng() * 6), c: T.rock });
    } else if (look.decor === "ice") {
      // låga isflak
      for (const [dx, dz] of spots(2 + Math.floor(rng() * 2), 0, 0.7)) {
        const r = 0.22 + rng() * 0.16;
        mounds.push({ m: matrix(x + dx, y, z + dz, r, 0.1 + rng() * 0.08, r * (0.8 + rng() * 0.4), rng() * 6), c: pick(T.ice) });
      }
    } else if (look.decor === "peaks") {
      addMountain(i, x, z);
      if (hasRiver) addFall(i, x, z);
    }
  }

  for (const w of later) addWater(...w);

  curTile = -1;
  if (revealed) {
    // Bortom kartans kant finns inget att upptäcka: har spelaren hittat isen vid en pol fortsätter den bort över horisonten,
    // annars är det beige som det outforskade, så att det inte syns var världen tar slut (Gustafs önskemål 2026-12-23)
    const iceFound = [false, false];   // i norr och i söder
    for (let i = 0; i < grid.count; i++) {
      if (map.terrain[i] !== "ice" || !isShown(i)) continue;
      const h = grid.coord(i), { z } = grid.pos(h.q, h.r);
      if (Math.abs(z) > grid.half.z - 1.6) iceFound[z < 0 ? 0 : 1] = true;
    }
    const ice = terrainInfo("ice").look;
    for (const h of grid.outside(CLOUD_MARGIN)) {
      const { x, z } = grid.pos(h.q, h.r);
      tileRng(h.q, h.r);
      if (Math.abs(z) < grid.half.z - 0.5 || !iceFound[z < 0 ? 0 : 1]) { addCloud(x, z); continue; }
      const floes = [0, 1].map(() => {   // låga isflak
        const a = rng() * 6.3, d = rng() * 0.6, w = 0.22 + rng() * 0.16;
        return { m: matrix(x + Math.cos(a) * d, LAND_TOP, z + Math.sin(a) * d, w, 0.1 + rng() * 0.08, w * (0.8 + rng() * 0.4), rng() * 6), c: pick(T.ice) };
      });
      polar.push({ floes, m: matrix(x, -0.3, z, 1, LAND_TOP + 0.3, 1), c: pick(ice.colors) });
    }
  }

  // Synliga rutor i egna instanslistor, land och vatten (vattnet med blankare yta); items[instans].i är
  // rutans index (för klick)
  // Träden ritas efter marken och kullarna: annars märker de även bildpunkter där en kulle sedan skymmer dem, och gränsen får hål
  const standing = mesh => { mesh.renderOrder = 0.5; return mesh; };
  const tileMesh = instanced(GEO.prism, MAT.tile, tiles, { cast: false, receive: true });
  const waterMesh = instanced(GEO.prism, MAT.waterTile, waterTiles, { cast: false, receive: true });
  tileMesh.userData.items = tiles;
  waterMesh.userData.items = waterTiles;
  group.add(
    tileMesh, waterMesh,
    instanced(GEO.tuft, MAT.tuft, tufts, { cast: false, receive: true }),
    instanced(GEO.flower, MAT.flower, flowers, { cast: false }),
    standing(instanced(GEO.trunk, MAT.trunk, trunks)),
    standing(instanced(GEO.pineLow, MAT.needles, pinesLow, { receive: true })),
    standing(instanced(GEO.pineHigh, MAT.needles, pinesHigh, { receive: true })),
    standing(instanced(GEO.crown, MAT.leaves, crowns, { receive: true })),
    instanced(GEO.mound, MAT.mound, mounds, { receive: true }),
    ...hillMesh(dunePos, duneCol, duneTiles, MAT.duneByVertex, false),
    ...hillMesh(wPos, wCol, wTiles, MAT.waterByVertex, false, wIdx),
    ...hillMesh(hillPos, hillCol, hillTiles),
    instanced(GEO.rock, MAT.rock, rocks),
    ...(fallPos.length ? hillMesh(fallPos, fallCol, fallTiles, MAT.fallByVertex, false) : []),
    ...hillMesh(peakPos, peakCol, peakTiles, MAT.peakByVertex),
    riverMesh(riverRibbon, riverTiles, riverCol),
    ...hillMesh(roadPos, roadCol, roadTiles, MAT.roadByVertex, false),
    instanced(GEO.riverPool, MAT.river, riverPools, { cast: false, receive: true }),
    // molnen över outforskat område kastar ingen skugga (Gustafs önskemål 2026-12-23). Med VSM kastar allt som tar emot skugga också en, därför receive: false
    instanced(GEO.prism, MAT.cloud, clouds, { cast: false, receive: false }),
  );

  // Polernas is bortom kartan. Välvd karta: polen längst bort är liten (POLE_ICE, ungefär två rader, sedan himmel), så att den blir horisonten.
  // Polen närmast kameran fylls ut, annars slutar världen med en klippkant. Däremellan, när kartan vrids, växer den mjukt (Gustafs önskemål
  // 2026-12-23). forwardZ: hur mycket kameran tittar söderut, -1..1. halfWidth: halva bildens bredd vid polen, för bågen (polarMat).
  // Svarar om polerna är is, då himlen ska synas bortom dem i stället för havet.
  if (polar.length) group.add(instanced(GEO.prism, polarMat("tile"), polar, { cast: false }), ...instancedCells(GEO.mound, polarMat("mound"), polar.flatMap(t => t.floes), { cast: false }));
  const POLE_ICE = 3.4, POLE_ALL = CLOUD_MARGIN * 1.5 + 2;
  function facePoles(forwardZ, halfWidth) {
    const size = side => { const away = Math.max(0, Math.min(1, (0.8 - forwardZ * side) / 0.6)); return grid.half.z + POLE_ICE + (POLE_ALL - POLE_ICE) * away * away; };
    Object.assign(poleCut, { x: size(-1), y: size(1), z: halfWidth });
    return polar.length > 0;
  }

  // Resurser: en liten modell uppe till vänster på rutan (mitten är för pjäserna)
  for (const [k, r] of Object.entries(map.resources ?? {})) {
    const i = Number(k), t = map.terrain[i];
    if (t == null || !isShown(i) || cityTiles.has(i)) continue;   // äldre spel: resurs under en boning ritas inte
    const model = makeResourceModel(resourceInfo(r)?.look);
    if (!model) continue;
    const { q, r: row } = grid.coord(i);
    const { x, z } = grid.pos(q, row);
    const at = spotsAt(i).res;   // bort från en flod
    model.position.set(x + at.x, isSea(t) ? WATER_TOP : standHeight(t), z + at.z);
    // på en kulle: varje del ligger på kullens yta där den står, i stället för på en fast höjd (Gustafs önskemål 2026-12-17)
    if (terrainInfo(t).look?.decor === "hills") {
      model.position.y = LAND_TOP + 0.003;
      for (const c of model.children) c.position.y += hillSurface(i, x, z, at.x + c.position.x, at.z + c.position.z) - 0.004;
    }
    model.userData.fogTile = i;
    group.add(model);
  }

  // Jordplattan under en utvinning (även utbränd): rund, med mjuk kant som boningarnas (Gustafs beslut 2026-12-23). Inte under en gruva i en kulle
  const addCampPlate = (i, x, z, kind, ruined) => {
    const hill = isHillTile(i), b = (hill && campAt(i, x, z)) || spotsAt(i).build, lines = riverLines.get(i);
    const edge = (lx, lz) => Math.min(...EDGE_N.map(([nx, nz]) => EDGE_R - (lx * nx + lz * nz)));
    const m = groundPlate({
      at: (dx, dz) => { const lx = b.x + dx, lz = b.z + dz; return hill ? 0.003 + hillSurface(i, x, z, lx, lz) : (duneAt.get(i)?.(lx, lz) ?? 0) + channelAt(i, lx, lz).h; },
      r: hill ? campRadius(kind) : 0.32, p: 3, color: plateColor("camp", ruined), lift: hill ? 0.018 : 0.007, fine: hill || !!lines || duneAt.has(i),
      spot: kind === "quarry" ? { r: 0.24, color: plateColor("gravel", ruined) } : null,
      keep: lines ? (dx, dz) => distToLines(lines, b.x + dx, b.z + dz) - RIVER_W / 2 - 0.03 : null,
      dim: (dx, dz) => step(0, 0.05, edge(b.x + dx, b.z + dz)),
    });
    m.position.set(x + b.x, LAND_TOP, z + b.z);
    m.userData.fogTile = i;
    m.userData.ownGeometry = true;   // tas bort med kartan (dispose)
    group.add(m);
  };

  // Förädlade rutor: en byggnad bredvid resursen (gård, tält med hägn, stuga, stenbrott, gruva)
  const boatBands = new Map();   // ruta → randen i fiskebåtens segel
  const campTops = new Map();   // ruta → där flaggan står på avsatsen
  const builtTiles = [...Object.keys(map.improvements ?? {}), ...Object.keys(map.pillaged ?? {}).filter(k => !map.improvements?.[k])];
  for (const k of builtTiles) {
    const i = Number(k), t = map.terrain[i], kind = builtKind(i), ruined = !map.improvements?.[k];
    if (kind == null) continue;
    if (t == null || !isShown(i) || (isSea(t) && kind !== "boat")) continue;   // på vatten bara fiskebåten
    const { q, r: row } = grid.coord(i);
    const { x, z } = grid.pos(q, row);
    const hill = terrainInfo(t).look?.decor === "hills", inHill = hill && isMine(kind);
    const building = kind === "boat" ? makeFishingBoat(ruined) : inHill ? makeMineOpening(ruined) : makeImprovementMarker(kind, ruined);
    const b = spotsAt(i).build;   // bort från en flod
    building.position.set(x + b.x, standHeight(t), z + b.z);
    if (b !== BUILD_AT) campTops.set(i, { x: b.x + 0.14, y: standHeight(t), z: b.z - 0.08 });   // flaggan följer med
    if (kind === "boat" && !ruined) boatBands.set(i, building.getObjectByName("band"));
    // på en kulle: på en avsats i kullen (campAt; Gustafs önskemål 2026-12-19; förut på den lägsta punkten,
    // så att byggnaden sjönk in i kullen)
    if (inHill) {
      const c = campAt(i, x, z), df = 0.22, ground = LAND_TOP + 0.003 + hillSurface(i, x, z, c.x + MINE_SIN * df, c.z + MINE_COS * df);
      building.position.set(x + c.x, ground, z + c.z);
      campTops.set(i, { x: c.x - 0.02, y: ground + MINE_H - 0.02, z: c.z - 0.08 });   // flaggan uppe på knölen
    } else if (hill) {
      const c = campAt(i, x, z);
      const terrace = makeTerrace(c.r, (dx, dz) => hillSurface(i, x, z, c.x + dx, c.z + dz));
      if (terrace.mesh) {
        terrace.mesh.position.set(x + c.x, LAND_TOP + 0.003, z + c.z);
        terrace.mesh.userData.fogTile = i;
        group.add(terrace.mesh);
      }
      building.position.set(x + c.x, LAND_TOP + 0.003 + terrace.height, z + c.z);
      campTops.set(i, { x: c.x + 0.14, y: building.position.y, z: c.z - 0.08 });
    }
    building.userData.fogTile = i;
    group.add(building);
    if (!isSea(t) && !inHill) addCampPlate(i, x, z, kind, ruined);
  }

  // Tunna rutnätslinjer på land, så att rutorna går att räkna
  const lines = [];
  const corner = k => { const a = Math.PI / 2 + k * Math.PI / 3; return [Math.cos(a), Math.sin(a)]; };
  for (let i = 0; i < grid.count; i++) {
    if (map.terrain[i] == null || !isShown(i)) continue;   // land och vatten (vattenrutor är vanliga rutor)
    const h = grid.coord(i);
    const { x, z } = grid.pos(h.q, h.r);
    const y = (isLand(i) ? LAND_TOP : WATER_TOP) + 0.004;
    for (let k = 0; k < 6; k++) {
      const [ax, az] = corner(k), [bx, bz] = corner(k + 1);
      if (!riverLines.has(i) && !duneAt.has(i) && !waterAt.has(i)) { lines.push(x + ax, y, z + az, x + bx, y, z + bz); continue; }
      // med flod följer linjen fåran där floden går över kanten
      const S = 12, at = s => { const lx = ax + (bx - ax) * s / S, lz = az + (bz - az) * s / S; return [x + lx, y + ((duneAt.get(i) ?? waterAt.get(i))?.(lx, lz) ?? 0) + channelAt(i, lx, lz).h, z + lz]; };
      for (let s = 0; s < S; s++) lines.push(...at(s), ...at(s + 1));
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  group.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: T.gridLines, transparent: true, opacity: 0.16 })));

  const extent = Math.max(grid.half.x, grid.half.z) + 1;

  // Dunkel: rutor man har utforskat men inte ser just nu (visible = Set med rutindex som syns)
  // mörkläggs i en sval ton. Anropas varje gång spelarens vy ändras.
  // Bara rutor vars dunkel har ändrats räknas om (v0.943); före det räknades hela kartan om vid varje drag.
  let fogVisible = null, fogDark = null;
  function setFog(visible) {
    fogVisible = visible;
    // Upptäckt is är alltid ljus: ingen kan gå där, och den hänger ihop med isen bortom kartans kant (Gustafs önskemål 2026-12-23)
    const dim = t => t >= 0 && visible && !visible.has(t) && map.terrain[t] !== "ice";
    const before = fogDark, now = fogDark = Uint8Array.from(map.terrain, (_, t) => (dim(t) ? 1 : 0));
    const changed = t => !before || (t >= 0 && before[t] !== now[t]);   // första gången: allt
    if (before && now.every((d, t) => d === before[t])) return;
    const c = new THREE.Color();
    group.children.forEach(o => {
      if (o.isInstancedMesh && o.userData.tiles && o.material !== MAT.cloud) {
        let any = false;
        o.userData.tiles.forEach((t, k) => {
          if (!changed(t)) return;
          any = true;
          c.set(o.userData.colors[k]);
          if (dim(t)) greyedUnder(c, o.material.color);
          o.setColorAt(k, c);
        });
        if (any && o.instanceColor) o.instanceColor.needsUpdate = true;
      } else if (o.userData.vertexTiles) {
        const col = o.geometry.attributes.color, base = o.userData.baseColors;
        let any = false;
        o.userData.vertexTiles.forEach((t, v) => {
          if (!changed(t)) return;
          any = true;
          if (base) c.setRGB(base[v * 3], base[v * 3 + 1], base[v * 3 + 2]); else c.setRGB(1, 1, 1);
          if (dim(t)) greyedUnder(c, o.material.color);
          col.setXYZ(v, c.r, c.g, c.b);
        });
        if (any) col.needsUpdate = true;
      } else if (o.userData.fogTile != null && changed(o.userData.fogTile)) {
        shadeModel(o, dim(o.userData.fogTile));
      }
    });
  }
  function shadeModel(o, dark) {
    o.traverse(m => {
      if (!m.isMesh) return;
      m.userData.litMaterial ??= m.material;
      m.material = dark ? darkMaterial(m.userData.litMaterial) : m.userData.litMaterial;
    });
  }
  // En pjäs utanför kartans grupp (boning, ruin, flagga, hamn, fästning) på ruta i: i dunkel som rutan (Gustafs önskemål
  // 2026-12-22). Namnskyltar är inga mesh och förblir läsbara.
  const shadePiece = (o, i) => { if (fogVisible && !fogVisible.has(i)) shadeModel(o, true); };

  return {
    group,
    extent,
    facePoles,
    pickMeshes: [tileMesh, waterMesh],   // land- och vattenrutorna (för klick, intersectObjects)
    setFog,
    shadePiece,
    // hit = träffen från intersectObjects(pickMeshes)
    tileAt: hit => { const i = hit.object.userData.items[hit.instanceId].i; return { ...grid.coord(i), index: i, terrain: map.terrain[i] }; },
    indexOf: (q, r) => grid.index(q, r),
    // Höjden där en pjäs eller boning står på ruta i: på kullar kullens höjd i mitten utan dalgången och fåran (Gustafs
    // önskemål 2026-12-15: boningen sjunker inte ned under grannrutorna), annars terrängens vanliga höjd
    standAt(i) {
      return isHillTile(i) ? this.unitStandAt(i, 0, 0) : standHeight(map.terrain[i] ?? "field");
    },
    // Kullens yta (höjd i världen) i en punkt på ruta i, (lx, lz) från rutans mitt; null om rutan inte är
    // en synlig kulle. Används av gränserna, så att de följer kullarna.
    // Figurer: på kullen som om floden inte var där, så att de inte sjunker ner i dalgången (Gustafs önskemål 2026-12-14)
    unitStandAt(i, lx = 0, lz = 0) {
      if (duneAt.has(i)) return LAND_TOP + DUNE_STAND;
      if (!isHillTile(i)) return standHeight(map.terrain[i] ?? "field");
      const { x, z } = grid.pos(grid.coord(i).q, grid.coord(i).r);
      return LAND_TOP + 0.003 + hillSurface(i, x, z, lx, lz, true);
    },
    // Avståndet från (lx, lz) på ruta i till flodens mittlinje (Infinity utan flod). Boningen håller hyddorna borta från
    // floden, så att den syns rinna genom byn (Gustafs önskemål 2026-12-14).
    riverDistance(i, lx, lz) {
      let best = Infinity;
      for (const pts of riverLines.get(i) ?? [])
        for (let k = 1; k < pts.length; k++) {
          const [ax, az] = pts[k - 1], [bx, bz] = pts[k], dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((lx - ax) * dx + (lz - az) * dz) / len2));
          best = Math.min(best, Math.hypot(lx - ax - dx * t, lz - az - dz * t));
        }
      return best;
    },
    riverWidth: RIVER_W,
    // Vägens och flodens mittlinjer på ruta i: [[x, z, höjd], …] från rutans mitt (kärrorna och båtarna, traffic.js)
    roadLinesOf: i => roadLines.get(i) ?? [],
    riverLinesOf: i => (riverLines.get(i) ?? []).map((pts, n) => pts.map(([px, pz], k) => [px, pz, (n === 0 && springs.get(i)?.ys?.[k]) || WATER_LEVEL])),
    landTop: LAND_TOP, waterLevel: WATER_LEVEL,
    // flaggans plats vid en förädling på en kulle (x, z från rutans mitt, y = höjden), eller null
    campFlag: i => campTops.get(i) ?? null,
    // Fiskebåtens rand i ägarens färg, även i dunkel. Ger false om rutan inte har någon fiskebåt
    paintBoat: (i, color) => {
      const band = boatBands.get(i);
      if (!band) return false;
      const dark = band.userData.litMaterial && band.material !== band.userData.litMaterial;
      band.userData.litMaterial = bothSides(color);
      band.material = dark ? darkMaterial(band.userData.litMaterial) : band.userData.litMaterial;
      return true;
    },
    // Gränslinjernas höjd: marken med flodens slänter, men aldrig under vattenytan; på vattenrutor vågornas yta. null: platt mark
    borderHeight(i, lx, lz) {
      if (waterAt.has(i)) return WATER_TOP + waterAt.get(i)(lx, lz);
      if (isPeakTile(i)) {   // över en bergskam: mellan medelhöjden och den högsta punkten runt om, så att linjen inte hoppar över varje klippa men syns
        let sum = 0, high = 0;
        for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4, r = k ? 0.16 : 0, h = facesHeight(facesNear(i), lx + Math.cos(a) * r, lz + Math.sin(a) * r); sum += h; high = Math.max(high, h); }
        const own = facesHeight(facesNear(i), lx, lz), k = Math.min(1, own / 0.2);   // vid foten: marken
        return LAND_TOP + 0.002 + own + (0.35 * sum / 9 + 0.65 * high - own) * k;
      }
      const h = this.hillHeight(i, lx, lz);
      if (!riverLines.has(i)) return h;
      return Math.max(WATER_LEVEL, isHillTile(i) ? h : (h ?? LAND_TOP) + channelAt(i, lx, lz).h);   // kullens höjd har redan fåran med sig
    },
    hasDetail: i => waterAt.has(i) || riverLines.has(i) || isPeakTile(i),
    hillHeight(i, lx, lz) {
      if (duneAt.has(i)) return LAND_TOP + duneAt.get(i)(lx, lz);   // markeringar och gränser följer sandvågorna
      if (!isHillTile(i)) return null;
      const { x, z } = grid.pos(grid.coord(i).q, grid.coord(i).r);
      return LAND_TOP + 0.003 + hillSurface(i, x, z, lx, lz);
    },
    dispose() {
      group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.isLineSegments || o.userData.ownGeometry) o.geometry.dispose(); });
    },
  };
}
