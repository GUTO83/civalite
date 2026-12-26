// Jordgloben (Gustafs önskemål 2026-12-23): den kända världen på ett klot som man snurrar med fingret. Öppnas med jordgloben nere till höger.
// Kartan går runt jorden i öst-västlig led, så varje ruta får en längdgrad av sitt läge i sidled och en breddgrad av raden. Outforskat är
// upphöjt och sandfärgat som på kartan. Egen three.js-scen som finns bara medan rutan är öppen, och ritas bara när något rör sig.
import * as THREE from "three";
import { mergeVertices, mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { gridOf } from "../shared/grid.js";
import { homeRoutes, isCapital, roadsOf, harborsOf, harborShore } from "../shared/game.js";
import { CIVS } from "../shared/civs.js";
import { resourceInfo } from "../shared/resources.js";
import { RESOURCE_ICONS } from "./resourceicons.js";

export const COLOR = { water: 0x1f5a8c, coast: 0x3a9cc9, lake: 0x4fb0d6, field: 0x8fbf56, desert: 0xe6cb82, forest: 0x5f9446, hill: 0x9da46a, mountain: 0x8b8780, tundra: 0xa3a87f, ice: 0xf3f7fa };
const HIGH = { water: 0, coast: 0, lake: 0, hill: 0.2, mountain: 0.26, ice: 0.12 }, LAND = 0.11, SAND = 0xe2d3a0; const UNKNOWN_HIGH = 0.24;   // i rutor
export const UNKNOWN = 0xe3d5b4;
export const WET = new Set(["water", "coast", "lake"]);   // egen yta med strandlinje mot land (sjöarna: Gustafs önskemål 2026-12-24)
const DUSK = { grey: 0.55, light: 0.3 };   // dunklet: hur grått och hur mörkt
const REALM = 0.36;   // hur mycket rikets färg täcker terrängen (Gustafs önskemål 2026-12-24)
export const CAP = 8 * Math.PI / 180;   // så långt från polen slutar kartans sista rad; den fylls ut av rutorna där
// Snurren: långsamma drag är lugna och exakta, snabba svep ger mer fart. När man släpper fortsätter klotet i fingrets fart, tar lite mer fart och
// saktar mjukt in tills det stannar; ju hårdare svep, desto mer fart och längre snurr (Gustafs önskemål 2026-12-24)
// Bara ett svep snurrar vidare; ett lugnt drag följer fingret och stannar där man släpper (Gustafs önskemål 2026-12-24, v0.844)
const PACE = 0.85, FOLLOW = 0.055, THROW = 1.3, TOP_SPEED = 4.6, SWIPE = 650, TOUCH = 10;   // rullning per fingerdrag, s som klotet släpar efter fingret (tar bort ryck), svepets fart mot fingrets, radianer/s, px/s som räknas som svep, px innan ett tryck blir ett drag
const spinShape = (v, t) => {   // farten t sekunder efter släppet, som andel av farten v man släppte med
  const hard = Math.min(1, v / 2.5), peak = 1 + 0.45 * hard;
  return (1 + (peak - 1) * (1 - Math.exp(-t / 0.16))) * Math.exp(-((t / (0.7 + 0.08 * v)) ** 1.6));
};

const el = (tag, cls = "", text = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
let globe = null;   // det som är öppet: { root, renderer, camera, ... }

// Kartans plats på klotet: längd och bredd i radianer. Norr är uppåt (minst z). R: klotets radie, så att en ruta vid ekvatorn är lika stor som i spelet
export function projection(grid) {
  const zs = Array.from({ length: grid.count }, (_, i) => { const c = grid.coord(i); return grid.pos(c.q, c.r).z; }), a = Math.min(...zs) - 1, b = Math.max(...zs) + 1;
  return { R: grid.wrapWidth / (2 * Math.PI), top: a + 1, bottom: b - 1, lon: x => x / grid.wrapWidth * 2 * Math.PI, lat: z => (0.5 - (z - a) / (b - a)) * (Math.PI - 2 * CAP) };
}
const onSphere = (lon, lat, r) => [r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.cos(lon)];
const FROM = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();

// Former som upprepas (träd, isflak): en ritning per sort
const SHAPES = {
  pine: () => cone(0.17, 0.3, 7, 0.09), pineTop: () => cone(0.125, 0.26, 7, 0.25), crown: () => new THREE.IcosahedronGeometry(0.17, 1).translate(0, 0.27, 0), trunk: () => new THREE.CylinderGeometry(0.03, 0.04, 0.16, 5).translate(0, 0.07, 0),
  floe: () => new THREE.IcosahedronGeometry(0.2, 1).scale(1, 0.35, 1),
};
const cone = (w, h, n, y) => new THREE.ConeGeometry(w, h, n).translate(0, y + h / 2, 0);

// Världen: marken och havet som mjuka ytor där rutornas färg och höjd går över i varandra, och ovanpå dem berg, träd, floder, gränser och boningar
function buildWorld(o) {
  const { map, cities, colorOf } = o, grid = gridOf(map), P = projection(grid), { R } = P;
  const place = i => { const c = grid.coord(i); return grid.pos(c.q, c.r); }, at = o.flat ? (x, z, h = 0) => [P.lon(x) * R, P.lat(z) * R, h] : (x, z, h = 0) => onSphere(P.lon(x), P.lat(z), R + h);   // flat: utrullad karta (den lilla globen)
  const kind = i => map.terrain[i], known = i => kind(i) != null, wet = i => WET.has(kind(i)), heightOf = i => (known(i) ? HIGH[kind(i)] ?? LAND : UNKNOWN_HIGH);
  const sizeAt = z => Math.max(0.35, Math.min(0.95, Math.cos(P.lat(z)) * 1.02));   // rutorna smalnar mot polerna: träd och berg också
  const random = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  // rutor man känner till men inte ser just nu ligger i dunkel, som på spelplanen (Gustafs önskemål 2026-12-24). Is är alltid ljus
  const seen = o.visible ? new Set(o.visible) : null, dark = i => !!seen && known(i) && kind(i) !== "ice" && !seen.has(i);
  const clear = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const paintAt = (i, hex, k = 1) => { const c = clear(hex, k); if (dark(i)) { const grey = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.lerp(new THREE.Color(grey, grey, grey), DUSK.grey).multiplyScalar(DUSK.light); } return c; };
  const toneOf = i => paintAt(i, known(i) ? COLOR[kind(i)] ?? 0x8fbf56 : UNKNOWN, kind(i) === "ice" ? 1 : 0.95 + 0.09 * random(i, 1));
  // ytorna: land (mjukt), hav (blänker), former (kantiga berg och band). Varje triangel minns sin ruta
  const layer = () => ({ pos: [], nor: [], col: [], tile: [] }), land = layer(), sea = layer(), forms = layer(), realm = layer();   // realm: rikenas färg, genomskinlig ovanpå marken
  let now = 0;
  const push = (to, p, c, n) => { to.pos.push(...p); to.col.push(c.r, c.g, c.b); if (n) to.nor.push(n.x, n.y, n.z); };
  const soft = (to, a, b, c, ca, cb, cc) => { push(to, a, ca); push(to, b, cb); push(to, c, cc); to.tile.push(now); };
  const flat = (a, b, c, color, round = false) => {
    if (!round) { FROM.fromArray(a); N.crossVectors(A.fromArray(b).sub(FROM), B.fromArray(c).sub(FROM)).normalize(); }
    for (const p of [a, b, c]) { if (round) o.flat ? N.set(0, 0, 1) : N.fromArray(p).normalize(); push(forms, p, color, N); }
    forms.tile.push(now);
  };
  const things = new Map();   // form -> [{ matrix, color }]
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const put = (shape, x, z, h, size, color, turn = 0) => {
    const lon = P.lon(x), lat = P.lat(z);
    if (o.flat) { Y.set(0, 0, 1); X.set(1 / Math.cos(lat), 0, 0); Z.set(0, -1, 0); }   // utdragna i sidled, så att de blir runda på klotet
    else { Y.set(...onSphere(lon, lat, 1)); X.set(Math.cos(lon), 0, -Math.sin(lon)); Z.crossVectors(X, Y); }
    M.makeBasis(X, Y, Z).multiply(new THREE.Matrix4().makeRotationY(turn)).scale(new THREE.Vector3(size, size, size)).setPosition(...at(x, z, h));
    if (!things.has(shape)) things.set(shape, []);
    things.get(shape).push({ matrix: M.clone(), color });
  };
  const ribbon = (points, w, color) => {   // smalt band längs marken genom [x, z, h]: flod, gräns, skum
    for (let k = 1; k < points.length; k++) {
      const [x1, z1, h1] = points[k - 1], [x2, z2, h2] = points[k], len = Math.hypot(x2 - x1, z2 - z1) || 1, ox = -(z2 - z1) / len * w, oz = (x2 - x1) / len * w;
      const a = at(x1 + ox, z1 + oz, h1), b = at(x2 + ox, z2 + oz, h2), c = at(x2 - ox, z2 - oz, h2), d = at(x1 - ox, z1 - oz, h1);
      flat(a, b, c, color, true); flat(a, c, d, color, true);
    }
  };
  const owner = new Map(cities.flatMap(c => (c.territory ?? []).map(i => [i, c.owner]))), cityTiles = new Set(cities.map(c => grid.index(c.q, c.r))), stood = new Set((o.units ?? []).map(u => grid.index(u.q, u.r)));   // stood: där någon står är marken jämn
  const toward = (p, j) => { const q = place(j), dx = q.x - p.x; return { dx: dx - Math.round(dx / grid.wrapWidth) * grid.wrapWidth, dz: q.z - p.z }; };
  // En punkt på rutans kant hör till flera rutor: samma färg och höjd för alla, så att övergångarna blir mjuka. Mot vatten: strand
  const edge = (i, near) => {
    const paint = (hex, k) => paintAt(i, hex, k);
    const all = [i, ...near].filter(known), dry = all.filter(j => !wet(j));
    if (wet(i)) {
      const blue = all.filter(wet), c = new THREE.Color(0);
      for (const j of blue) c.add(paintAt(j, COLOR[kind(j)]));
      c.multiplyScalar(1 / blue.length);
      return { h: 0, c: dry.length ? c.lerp(paint(0x7fd0df), 0.55) : c };
    }
    if (all.length > dry.length) return { h: 0.035, c: kind(i) === "ice" ? toneOf(i) : toneOf(i).lerp(paint(SAND), 0.75) };
    const c = new THREE.Color(0);
    let h = 0;
    for (const j of dry) { c.add(toneOf(j)); h += heightOf(j); }
    return { h: h / dry.length, c: c.multiplyScalar(1 / dry.length) };
  };
  for (let i = 0; i < grid.count; i++) {
    now = i;
    const paint = (hex, k) => paintAt(i, hex, k);
    const t = kind(i), p = place(i), h = heightOf(i), sc = sizeAt(p.z), rnd = k => random(i, k), tone = toneOf(i), to = wet(i) ? sea : land;
    const side = new Array(6).fill(null);   // grannen åt varje håll; sida k ligger mellan hörn k och k + 1
    for (const { j } of grid.neighbors(i)) { const { dx, dz } = toward(p, j); side[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 3) - 0.5) % 6) + 6) % 6] = j; }
    const riverOut = (map.rivers?.[i] ?? []).map(d => grid.neighbors(i).find(n => n.d === d)?.j).filter(j => j != null);
    const hilly = t === "hill" && !cityTiles.has(i) && !stood.has(i) && !riverOut.length;   // en flod går i en slät dal
    const corner = k => [Math.sin(k * Math.PI / 3), -Math.cos(k * Math.PI / 3)];
    // kusten på den lilla globen: ett hörn där en ruta är av annat slag än de två andra flyttas in mot den, så att strandlinjen inte blir taggig
    const shore = k0 => {
      if (!o.flat) return corner(k0 % 6);   // stora klotet: riktiga sexkanter som på spelplanen (Gustafs val 2026-12-24)
      const k = k0 % 6, [x, z] = corner(k), a = side[k], b = side[(k + 5) % 6];
      if (a == null || b == null || !known(a) || !known(b)) return [x, z];
      const w = [wet(i), wet(a), wet(b)], odd = w[1] === w[2] ? (w[0] === w[1] ? -1 : 0) : w[0] === w[1] ? 2 : 1;
      if (odd < 0) return [x, z];
      const c = odd ? toward(p, odd === 1 ? a : b) : { dx: 0, dz: 0 };
      return [x + (c.dx - x) * 0.3, z + (c.dz - z) * 0.3];
    }, pt = (dx, dz, up) => at(p.x + dx, p.z + dz, up);
    const north = Math.abs(p.z - P.top) < 0.01, south = Math.abs(p.z - P.bottom) < 0.01;
    if (t == null) {   // outforskat: en upphöjd sandfärgad platta
      const wall = paint(0xb8a985);
      for (let k = 0; k < 6; k++) {
        const [x1, z1] = corner(k), [x2, z2] = corner(k + 1);
        flat(pt(0, 0, h), pt(x2, z2, h), pt(x1, z1, h), tone, true);
        if (side[k] == null || known(side[k])) { flat(pt(x1, z1, h), pt(x2, z2, h), pt(x2, z2, -0.05), wall); flat(pt(x1, z1, h), pt(x2, z2, -0.05), pt(x1, z1, -0.05), wall); }
      }
    } else {
      const rim = Array.from({ length: 12 }, (_, k) => {   // hörn (jämna k) och kanternas mitt
        const n = k >> 1, near = (k % 2 ? [side[n]] : [side[n], side[(n + 5) % 6]]).filter(j => j != null), [x1, z1] = shore(n), [x2, z2] = shore(n + 1);
        return { ...edge(i, near), x: k % 2 ? (x1 + x2) / 2 : x1, z: k % 2 ? (z1 + z2) / 2 : z1 };
      });
      const inner = rim.map((e, k) => ({ x: e.x * 0.6, z: e.z * 0.6, h: wet(i) ? 0 : h + (hilly ? 0.02 + 0.16 * rnd(k + 30) : 0.015 * (rnd(k + 30) - 0.5)), c: wet(i) ? paint(COLOR[t]) : tone.clone().multiplyScalar(0.96 + 0.09 * rnd(k + 50)) }));
      const mine = owner.has(i) ? paint(colorOf(owner.get(i))) : null;
      const mid = pt(0, 0, h + (hilly ? 0.2 : 0)), P3 = e => pt(e.x, e.z, e.h), centre = wet(i) ? paint(COLOR[t]) : tone;
      for (let k = 0; k < 12; k++) {
        const a = inner[k], b = inner[(k + 1) % 12], c = rim[k], d = rim[(k + 1) % 12];
        soft(to, mid, P3(b), P3(a), centre, b.c, a.c);
        if (mine) for (const f of [[mid, P3(b), P3(a)], [P3(a), P3(b), P3(d)], [P3(a), P3(d), P3(c)]]) soft(realm, ...f, mine, mine, mine);
        soft(to, P3(a), P3(b), P3(d), a.c, b.c, d.c); soft(to, P3(a), P3(d), P3(c), a.c, d.c, c.c);
      }
    }
    if (!o.flat && (north || south)) {   // raderna närmast polerna fortsätter ända dit
      const pole = [0, (R + h) * (north ? 1 : -1), 0], e = (north ? [5, 0, 1] : [2, 3, 4]).map(corner);
      for (const [[x1, z1], [x2, z2]] of [[e[0], e[1]], [e[1], e[2]]]) flat(pole, pt(x1, z1, h), pt(x2, z2, h), tone, true);
    }
    if (t == null) continue;
    const free = !cityTiles.has(i), polar = 1 / sc * 0.95;   // x sträcks ut så att formerna blir runda även nära polerna
    if (t === "mountain") for (let m = 0; m < 5; m++) {   // en klunga toppar med ojämna sidor och snö
      const big = m ? 0.45 + 0.35 * rnd(m) : 1, a = rnd(9) * 6 + m * 1.57, far = m ? 0.5 : 0, cx = far * Math.cos(a) * polar, cz = far * Math.sin(a), w = 0.52 * big + 0.08, up = 1.0 * big * sc, n = 7;
      const ring = (part, k0) => Array.from({ length: n }, (_, k) => { const b = k0 + k / n * 2 * Math.PI, q = w * part * (0.82 + 0.36 * rnd(m * 20 + k)); return [cx + q * Math.cos(b) * polar, cz + q * Math.sin(b), h - 0.03 + up * (1 - part) * (part < 1 ? 0.9 + 0.2 * rnd(m * 31 + k) : 1)]; });
      const low = ring(1, a), high = ring(0.42, a + 0.3), tip = pt(cx, cz, h + up), P3 = q => pt(...q);
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n, rock = paint([0x8f8a84, 0x9b968f, 0x7f7a74][(k + m) % 3]);
        flat(P3(low[k]), P3(high[k]), P3(low[l]), rock); flat(P3(low[l]), P3(high[k]), P3(high[l]), rock);
        flat(P3(high[k]), tip, P3(high[l]), big > 0.6 ? paint(0xf6f9fb) : rock);
      }
    }
    if (t === "ice") for (let k = 0; k < 3; k++) put("floe", p.x + (rnd(k + 2) - 0.5) * 1.1, p.z + (rnd(k + 12) - 0.5), h, (0.7 + 0.6 * rnd(k + 22)) * sc, paint(0xffffff));
    const trees = !free ? 0 : t === "forest" ? 13 : t === "field" || t === "tundra" ? (rnd(77) < 0.3 ? 2 : 0) : 0;
    for (let k = 0; k < trees; k++) {
      const a = k * 2.4 + rnd(5) * 6, d = trees > 2 ? 0.78 * Math.sqrt((k + 0.5) / trees) : 0.5, x = p.x + d * Math.cos(a), z = p.z + d * Math.sin(a), size = (0.8 + 0.45 * rnd(k + 20)) * sc, pine = t === "tundra" || rnd(k + 40) < 0.6;
      if ((riverOut.length && d < 0.3) || (stood.has(i) && d < 0.6)) continue;
      put("trunk", x, z, h, size, paint(0x6a4a2c));
      if (pine) { const c = paint([0x2f6b3a, 0x3a7a42, 0x2a6136][k % 3]); put("pine", x, z, h, size, c, a); put("pineTop", x, z, h, size, c, a); } else put("crown", x, z, h, size, paint([0x6aa544, 0x5a963c, 0x79b04e][k % 3]), a);
    }
    // höjden en bit ut från mitten mot en granne (till floder och gränser)
    const heightTo = (j, part) => h + (edge(i, [j]).h - h) * Math.max(0, (part - 0.6) / 0.4);
    if (riverOut.length) {   // floden: en mjuk båge genom rutan, eller från mitten ut till kanten
      const blue = paint(0x6fbfe6), end = j => { const { dx, dz } = toward(p, j); return [dx / 2, dz / 2]; };
      const paths = riverOut.length === 1 ? [[null, riverOut[0]]] : riverOut.slice(1).map((j, k) => [riverOut[k], j]);
      for (const [from, dest] of paths) {
        const [ax, az] = from == null ? [0, 0] : end(from), [bx, bz] = end(dest), n = 8, line = [];
        for (let k = 0; k <= n; k++) {
          const u = k / n, x = (1 - u) ** 2 * ax + u * u * bx, z = (1 - u) ** 2 * az + u * u * bz, part = Math.min(1, Math.hypot(x, z) / 0.866), j = u < 0.5 && from != null ? from : dest;
          line.push([p.x + x, p.z + z, Math.max(heightTo(j, part), known(j) ? 0 : UNKNOWN_HIGH * (part > 0.95)) + 0.03]);
        }
        ribbon(line, 0.085, blue);
      }
    }
    for (let k = 0; k < 6; k++) {
      const j = side[k];
      if (j == null) continue;
      const [x1, z1] = shore(k), [x2, z2] = shore(k + 1);
      if (wet(i) && known(j) && !wet(j)) ribbon([0, 0.5, 1].map(u => [p.x + (x1 + (x2 - x1) * u) * 0.94, p.z + (z1 + (z2 - z1) * u) * 0.94, 0.02]), 0.035, paint(0xe6f6f8));   // bränningen
      if (owner.has(i) && owner.get(j) !== owner.get(i)) { const up = heightTo(j, 0.9) + 0.045; ribbon([-0.07, 0.5, 1.07].map(u => [p.x + (x1 + (x2 - x1) * u) * 0.9, p.z + (z1 + (z2 - z1) * u) * 0.9, up]), 0.07, clear(colorOf(owner.get(i)))); }
    }
  }
  const group = new THREE.Group(), pick = [];
  const surface = ({ pos, nor, col, tile }, material, shadow) => {
    if (!pos.length) return;
    let g = new THREE.BufferGeometry();
    for (const [name, list] of [["position", pos], ["normal", nor], ["color", col]]) if (list.length) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    if (!nor.length) { g = mergeVertices(g, 1e-3); g.computeVertexNormals(); }
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    mesh.userData.tile = tile;
    pick.push(mesh); group.add(mesh);
  };
  surface(land, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false);
  surface(sea, o.flat ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 42, specular: 0x2b3c47 }), false);
  // samma yta som marken, dragen ett uns mot betraktaren så att de inte slåss om djupet
  surface(realm, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: REALM, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false);
  surface(forms, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true);
  // boningarna: en bricka med flaggan (cityCoins), och namnet på en etikett (placeNames)
  const names = [], dots = [];
  for (const c of cities) {
    const i = grid.index(c.q, c.r), p = grid.pos(c.q, c.r), h = heightOf(i), sc = sizeAt(p.z);
    const paint = (hex, k) => paintAt(i, hex, k);
    names.push({ id: c.id, own: c.owner === o.seat, spot: { q: c.q, r: c.r }, name: c.name, seat: c.owner === o.seat && isCapital(cities, c), loose: c.owner === o.seat && !!o.world?.loose?.includes(c.id), color: colorOf(c.owner), at: new THREE.Vector3(...at(p.x, p.z, h)), lift: stood.has(i) ? 1.05 * sc : DOT * sc + 0.08, first: c.owner === o.seat ? 0 : 1 });
    dots.push({ p, i, color: colorOf(c.owner), flag: CIVS[o.world?.civs?.[c.owner]]?.flag, letter: c.name.charAt(0) });
  }
  const trees = [];   // de som står i vägen för en linje döljs i det läget (clearTrees)
  for (const [shape, list] of things) {
    const mesh = new THREE.InstancedMesh(SHAPES[shape](), new THREE.MeshLambertMaterial({ flatShading: ["pine", "pineTop", "crown", "floe"].includes(shape) }), list.length);
    list.forEach((t, k) => { mesh.setMatrixAt(k, t.matrix); mesh.setColorAt(k, t.color); });
    mesh.castShadow = shape !== "floe"; mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (["trunk", "pine", "pineTop", "crown"].includes(shape)) trees.push({ mesh, list });
    group.add(mesh);
  }
  if (o.flat) return { group, P };
  // enheterna: varje figur blir två ytor med egna färger (plattan och figuren), så att inget delas med huvudkartans grafik. Plattan ligger mot
  // marken, figuren lutas mot betraktaren (faceUnits). Ingen skugga (Gustafs önskemål 2026-12-24)
  const units = [];
  for (const u of o.units ?? []) {
    const p = grid.pos(u.q, u.r), i = grid.index(u.q, u.r), unit = new THREE.Group();
    for (const [name, geometry] of Object.entries(solid(u.model()))) {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      mesh.name = name;
      mesh.userData.spot = { q: u.q, r: u.r, unitId: u.id };
      unit.add(mesh);
    }
    const x = p.x + (u.place ? u.place * 0.42 : 0) / sizeAt(p.z), z = p.z + (cityTiles.has(i) ? 0 : 0.1);   // i en boning: mitt bland husen
    unit.position.set(...at(x, z, heightOf(i) + (cityTiles.has(i) ? COIN + 0.03 : 0.03)));
    unit.scale.setScalar((u.place || cityTiles.has(i) ? 1.05 : 1.3) * sizeAt(p.z));
    units.push(unit); group.add(unit);
  }
  const ground = { grid, at, heightOf };
  ground.land = groundHeight(ground, [land, sea]);
  const coins = cityCoins(dots, ground, sizeAt);
  if (coins.length) group.add(...coins);
  const works = linkWorks({ ...map, cityTiles }, ground, P, sizeAt, toward);
  group.add(works);
  const lines = { links: linkLines(o, ground), trade: tradeLinesOn(o, ground) };
  group.add(lines.links.group, lines.trade.group);
  // atmosfären: ett tunt blått sken runt klotet
  const air = new THREE.Mesh(new THREE.SphereGeometry(R * 1.13, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vN; varying vec3 vP; void main() { vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = normalize(p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying vec3 vN; varying vec3 vP; void main() { float k = clamp(dot(normalize(vN), normalize(vP)) * 1.9, 0.0, 1.0); gl_FragColor = vec4(0.42, 0.72, 1.0, 1.0) * pow(k, 2.6) * 0.75; }",
  }));
  group.add(air);
  return { group, ground, sizeAt, R, coins, trees, works, pick, unitPick: units.flatMap(u => u.children), units, lines, names, known: map.terrain.filter(t => t != null).length / grid.count, spotAt: hit => hit.object.userData.spot ?? grid.coord(hit.object.userData.tile[hit.faceIndex]), face: p => facing(P.lon(p.x), P.lat(p.z)) };
}
/** Terrängen på jordgloben, fotad rakt uppifrån som en utrullad karta (till den lilla globen): samma kuster, berg, träd och floder som på det
 * stora klotet. Ritas med spelplanens renderare till en egen yta. Ger w × h bildpunkter (rgba, översta raden först). */
export function terrainPicture(renderer, map, w, h) {
  const { group, P } = buildWorld({ map, cities: [], colorOf: null, flat: true }), wide = 2 * Math.PI * P.R, scene = new THREE.Scene(), up = (Math.PI / 2 - CAP) * P.R;
  for (const k of [-1, 0, 1]) { const copy = k ? group.clone() : group; copy.position.x = k * wide; scene.add(copy); }   // kartan går runt: skarven ritas från båda hållen
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.1), camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, up, -up, 1, 40);
  sun.position.set(-3, 3.5, 5);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9c4cc, 1.5));
  camera.position.z = 20;
  const target = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), raw = new Uint8Array(w * h * 4), out = new Uint8ClampedArray(w * h * 4), was = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, raw);
  renderer.setRenderTarget(was);
  renderer.setClearColor(color, alpha);
  const screen = Array.from({ length: 256 }, (_, k) => 255 * (k / 255 <= 0.0031308 ? 12.92 * k / 255 : 1.055 * (k / 255) ** (1 / 2.4) - 0.055));   // ytan är linjär, duken är inte det
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = ((h - 1 - y) * w + x) * 4, to = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) out[to + k] = screen[raw[from + k]];
    out[to + 3] = 255;
  }
  // innanför polerna finns inga rutor: närmaste målade punkt fortsätter dit
  for (let x = 0; x < w; x++) for (const [start, step] of [[0, 1], [h - 1, -1]]) {
    let y = start;
    while (y >= 0 && y < h && raw[((h - 1 - y) * w + x) * 4 + 3] < 255) y += step;
    const from = (Math.max(0, Math.min(h - 1, y + step)) * w + x) * 4;
    for (; y !== start - step; y -= step) if (y >= 0 && y < h) out.copyWithin((y * w + x) * 4, from, from + 4);
  }
  target.dispose(); dispose(group);
  return out;
}
// Markens höjd (avståndet från klotets mitt) i en riktning, avläst på den ritade ytan, så att linjer och prickar ligger mot marken
function groundHeight({ grid, at, heightOf }, layers) {
  const faces = new Map(), centres = Array.from({ length: grid.count }, (_, i) => { const c = grid.coord(i), p = grid.pos(c.q, c.r); return new THREE.Vector3(...at(p.x, p.z)).normalize(); });
  for (const { pos, tile } of layers) tile.forEach((i, k) => { if (!faces.has(i)) faces.set(i, []); faces.get(i).push([pos, k * 9]); });
  const ray = new THREE.Ray(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  const tileAt = way => { let best = 0, near = -2; for (let i = 0; i < centres.length; i++) { const d = centres[i].dot(way); if (d > near) { near = d; best = i; } } return best; };
  const height = (way, i) => {
    ray.direction.copy(way);
    for (const j of [i, ...grid.neighbors(i).map(n => n.j)]) for (const [pos, k] of faces.get(j) ?? [])
      if (ray.intersectTriangle(a.fromArray(pos, k), b.fromArray(pos, k + 3), c.fromArray(pos, k + 6), false, hit)) return hit.length();
    return a.set(...at(0, 0)).length() + heightOf(i);
  };
  return { tileAt, height };
}
// Streckade linjer på klotet, tätt mot marken. Strecken rör sig framåt (flow, i rutor)
const DASH = 0.38, PERIOD = 0.66, FLOW = 0.45, DOT = 0.55;   // FLOW: rutor per sekund, DOT: boningens prick, radien i rutor
const CREAM = 0xfff6d8, STUCK = 0xff7d70, TRADING = 0x3fe07f;
const spots = ({ grid, at, heightOf }) => i => { const c = grid.coord(i), p = grid.pos(c.q, c.r); return new THREE.Vector3(...at(p.x, p.z, heightOf(i))); };
// Mjuk linje genom rutorna
// (into: rutan efter den sista, när linjen ska glida in i en annan som fortsätter dit)
function alongTiles(tiles, spot, into = null) {
  const points = [spot(tiles[0])];
  for (const i of tiles.slice(1)) {
    const a = points.at(-1), b = spot(i), n = Math.ceil(a.distanceTo(b) / 2.5);   // en glugg genom outforskat: följ klotets rundning
    for (let k = 1; k < n; k++) points.push(a.clone().lerp(b, k / n).setLength(a.length() + (b.length() - a.length()) * k / n));
    points.push(b);
  }
  // samma bågar som floden: genom kanternas mitt, med rutans mitt som styrpunkt
  const path = new THREE.CurvePath(), mids = points.slice(1).map((b, k) => b.clone().add(points[k]).multiplyScalar(0.5)), line = (a, b) => path.add(new THREE.LineCurve3(a, b));
  line(points[0], mids[0]);
  for (let k = 1; k < mids.length; k++) path.add(new THREE.QuadraticBezierCurve3(mids[k - 1], points[k], mids[k]));
  const last = points.at(-1);
  if (into == null) line(mids.at(-1), last);
  else path.add(new THREE.QuadraticBezierCurve3(mids.at(-1), last, last.clone().add(spot(into)).multiplyScalar(0.5)));
  return path.getSpacedPoints(points.length * 16);
}
// Rakt mellan två platser längs klotet; bow: hur långt åt höger den böjs på mitten, i rutor
function straight(a, b, bow = 0) {
  const angle = Math.max(1e-4, a.angleTo(b)), r = a.length(), n = Math.max(16, Math.ceil(angle * r * 8)), right = b.clone().sub(a).cross(a).normalize();
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n, top = Math.sin(Math.PI * t);
    return a.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle)).setLength(r).addScaledVector(right, bow * top);
  });
}
// Boningarna (Gustafs önskemål 2026-12-24): små runda brickor på marken, som flaggknapparna för diplomati: civilisationens flagga, en vit rand och
// en kant i ägarens färg. De ligger plant och vänds med faceUnits, så att flaggan alltid är rättvänd på skärmen
const FLAGS = new Map();   // flagga och färg -> duken, som fylls när flaggan har lästs in
function flagCanvas(flag, letter, color) {
  const key = `${flag ?? letter}|${color}`;
  if (FLAGS.has(key)) return FLAGS.get(key);
  const S = 256, canvas = Object.assign(document.createElement("canvas"), { width: S, height: S }), c = canvas.getContext("2d"), disc = (r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(S / 2, S / 2, r * S / 2, 0, 7); c.fill(); };
  const entry = { canvas, ready: null };
  FLAGS.set(key, entry);
  c.fillStyle = color; c.fillRect(0, 0, S, S);
  disc(0.8, "#fff"); disc(0.74, color);
  if (!flag) { c.fillStyle = "#fff"; c.font = `400 ${S * 0.5}px Marcellus, Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(letter, S / 2, S * 0.53); return entry; }
  const image = new Image();
  entry.ready = new Promise(done => { image.onload = () => { c.save(); c.beginPath(); c.arc(S / 2, S / 2, 0.74 * S / 2, 0, 7); c.clip(); c.drawImage(image, 0.13 * S, 0.13 * S, 0.74 * S, 0.74 * S); c.restore(); entry.ready = null; done(); }; });
  image.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24">${flag}</svg>`)}`;
  return entry;
}
const COIN = 0.09;   // brickans tjocklek
function cityCoins(dots, { at, heightOf }, sizeAt) {
  return dots.map(({ p, i, color, flag, letter }) => {
    const coin = new THREE.Group(), foot = new THREE.Group(), { canvas, ready } = flagCanvas(flag, letter, color), map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    ready?.then(() => { map.needsUpdate = true; again(); });
    foot.name = "foot";
    const side = new THREE.Mesh(new THREE.CylinderGeometry(DOT, DOT * 1.04, COIN, 40, 1, true).translate(0, COIN / 2, 0), new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(0.7) }));
    const top = new THREE.Mesh(new THREE.CircleGeometry(DOT, 40).rotateX(-Math.PI / 2).translate(0, COIN, 0), new THREE.MeshBasicMaterial({ map }));
    side.castShadow = true;
    foot.add(side, top); coin.add(foot);
    coin.position.set(...at(p.x, p.z, heightOf(i) + 0.02)); coin.scale.setScalar(sizeAt(p.z));
    return coin;
  });
}
// Många små delar blir en enda form med färgerna i hörnen, så att de ritas i ett anrop (annars hackar klotet på telefonen)
function bake(group) {
  const parts = [];
  group.updateMatrixWorld(true);
  group.traverse(m => {
    if (!m.isMesh) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld), n = g.attributes.position.count, { r, g: green, b } = m.material.color;
    for (const name of Object.keys(g.attributes)) if (name !== "position") g.deleteAttribute(name);
    g.computeVertexNormals();
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [r, green, b]).flat(), 3));
    parts.push(g);
  });
  dispose(group);
  const out = new THREE.Group();
  if (!parts.length) return out;
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  for (const g of parts) g.dispose();
  mesh.castShadow = mesh.receiveShadow = true;
  out.add(mesh);
  return out;
}
// Hamnar och broar (Gustafs önskemål 2026-12-24): syns i Sammanknytning och Handel. Bron är låg, så att linjen går över den
const WOOD = [0xa9793f, 0x8a5f2e, 0xc79a5a], STONE = [0xb9b6ae, 0x8f8c85, 0xd3d0c8];
function linkWorks(map, { grid, at, heightOf }, P, sizeAt, toward) {
  const group = new THREE.Group(), roads = roadsOf({ map });
  const stand = (p, dx, dz, h, size, heading) => {   // en egen ram på marken: y uppåt, z i riktningen heading
    const lon = P.lon(p.x + dx), lat = P.lat(p.z + dz), up = new THREE.Vector3(...onSphere(lon, lat, 1)), east = new THREE.Vector3(Math.cos(lon), 0, -Math.sin(lon)), one = new THREE.Group();
    one.setRotationFromMatrix(new THREE.Matrix4().makeBasis(east, up, new THREE.Vector3().crossVectors(east, up)).multiply(new THREE.Matrix4().makeRotationY(heading)));
    one.position.set(...at(p.x + dx, p.z + dz, h)); one.scale.setScalar(size);
    group.add(one);
    return (geometry, color, x, y, z) => { const m = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, flatShading: true })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; one.add(m); return m; };
  };
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), place = i => { const c = grid.coord(i); return grid.pos(c.q, c.r); };
  for (const i of Object.keys(harborsOf({ map })).map(Number)) {
    const shore = harborShore({ map }, i), p = place(i);
    if (shore == null) continue;
    const { dx, dz } = toward(p, shore), sc = sizeAt(p.z), put = stand(p, 0, 0, 0, sc * 1.1, Math.atan2(dx * sc, dz)), frame = () => group.children.at(-1);
    // bryggan från stranden ut till mitten av rutan, med pålar och ett tvärstycke ytterst, och en segelbåt intill
    for (let k = 0; k < 7; k++) put(box(0.3, 0.05, 0.13), WOOD[k % 2 * 2], 0, 0.13, 0.98 - k * 0.15);
    for (let k = 0; k < 5; k++) put(box(0.15, 0.05, 0.26), WOOD[k % 2 * 2], -0.32 + k * 0.16, 0.13, -0.1);
    for (const [x, z] of [[-0.15, 0.7], [0.15, 0.7], [-0.15, 0.3], [0.15, 0.3], [-0.38, -0.2], [0.38, -0.2]]) put(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 6), WOOD[1], x, 0.12, z);
    // båten: skrovet i vattnet och två segel som lutar, så att de syns uppifrån
    const boat = new THREE.Group(), part = (geometry, color, x, y, z) => { const m = put(geometry, color, x, y, z); boat.add(m); return m; };
    part(new THREE.SphereGeometry(0.2, 10, 6, 0, 2 * Math.PI, Math.PI / 2, Math.PI / 2).scale(0.85, 0.9, 1.9), 0x5f3b1d, 0, 0.17, 0);
    part(new THREE.CircleGeometry(0.17, 14).rotateX(-Math.PI / 2).scale(0.85, 1, 1.9), 0x9a6a38, 0, 0.165, 0);
    const sails = new THREE.BufferGeometry().setFromPoints([[0, 0.75, 0], [0, 0.05, 0], [0, 0.05, -0.42], [0, 0.68, 0.04], [0, 0.1, 0.04], [0, 0.1, 0.32]].map(v => new THREE.Vector3(...v)));
    sails.computeVertexNormals();
    part(sails, 0xfbf5e4, 0, 0.17, 0).rotation.z = -0.95;
    boat.position.set(-0.62, 0, 0.05); boat.rotation.y = 0.35;
    frame().add(boat);
  }
  for (const i of Object.keys(roads).map(Number)) {
    if (!map.rivers?.[i]?.length) continue;
    const p = place(i), near = grid.neighbors(i).filter(n => n.j !== undefined), river = map.rivers[i], ends = near.filter(n => roads[n.j] || map.cityTiles?.has(n.j)).map(n => ({ ...toward(p, n.j), wet: river.includes(n.d) }));
    // brons riktning: de två vägar som ligger mest mitt emot varandra, helst inte längs floden; annars tvärs över floden
    let way = null, best = Infinity;
    for (const a of ends) for (const b of ends) { const v = a.dx * b.dx + a.dz * b.dz + (a.wet ? 1 : 0) + (b.wet ? 1 : 0); if (a !== b && v < best) { best = v; way = [b.dx - a.dx, b.dz - a.dz]; } }
    const flows = near.filter(n => river.includes(n.d)).map(n => toward(p, n.j));
    if (!way) { const [a, b = { dx: 0, dz: 0 }] = flows; way = [-(b.dz - a.dz), b.dx - a.dx]; }
    const long = Math.hypot(...way), ux = way[0] / long, uz = way[1] / long, bend = flows.length > 1 ? [(flows[0].dx + flows[1].dx) / 8, (flows[0].dz + flows[1].dz) / 8] : [0, 0], off = bend[0] * ux + bend[1] * uz;
    const sc = sizeAt(p.z), tone = map.bridges?.[i]?.kind === "stone" ? STONE : WOOD, put = stand(p, ux * off, uz * off, heightOf(i), sc, Math.atan2(ux * sc, uz));
    for (let k = 0; k < 8; k++) put(box(0.56, 0.05, 0.12), tone[k % 2 * 2], 0, 0.025, -0.455 + k * 0.13);
    for (const x of [-0.3, 0.3]) {
      for (let k = 0; k < 5; k++) put(box(0.06, 0.26 + 0.08 * Math.sin(k / 4 * Math.PI), 0.06), tone[1], x, 0.13, -0.46 + k * 0.23);
      for (let k = 0; k < 4; k++) { const y = u => 0.27 + 0.09 * Math.sin(u / 4 * Math.PI), a = y(k), b = y(k + 1), rail = put(box(0.07, 0.055, 0.25), tone[1], x, (a + b) / 2, -0.345 + k * 0.23); rail.rotation.x = -Math.atan2(b - a, 0.23); }
    }
  }
  return bake(group);
}
// lines: [{ points, color, opacity, still }]
// flow: delas med en annan grupp linjer, så att strecken går i takt. dim: hur starkt alla linjerna syns (när en boning är vald). glow: guldsken under linjerna
function dashedLines(lines, { land }, { flow = { value: 0 }, glow = null } = {}) {
  const group = new THREE.Group(), none = { value: 0 }, dim = { value: 1 };
  group.visible = false;
  const strip = (line, width, lift, color, opacity, dash, soft = false) => {
    const pos = [], run = [], over = [], up = new THREE.Vector3(), side = new THREE.Vector3(), { points } = line;
    let gone = 0;
    const edge = points.map((p, k) => {
      if (k) gone += p.distanceTo(points[k - 1]);
      up.copy(p).normalize();
      side.copy(points[Math.min(points.length - 1, k + 2)]).sub(points[Math.max(0, k - 2)]).cross(up).setLength(width);
      const i = land.tileAt(up), lay = v => { const way = v.clone().normalize(); return way.multiplyScalar(land.height(way, i) + lift); };
      return { a: lay(p.clone().add(side)), b: lay(p.clone().sub(side)), gone };
    });
    const put = (v, r, o) => { pos.push(v.x, v.y, v.z); run.push(r); over.push(o); };
    for (let k = 1; k < edge.length; k++) {
      const e = edge[k - 1], f = edge[k];
      for (const [v, r, o] of [[e.a, e.gone, 1], [e.b, e.gone, -1], [f.a, f.gone, 1], [e.b, e.gone, -1], [f.b, f.gone, -1], [f.a, f.gone, 1]]) put(v, r, o);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute("run", new THREE.Float32BufferAttribute(run, 1));
    geometry.setAttribute("over", new THREE.Float32BufferAttribute(over, 1));   // tvärs över linjen, −1 till 1
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { dim: soft ? glow : dim, soft: { value: soft ? 1 : 0 }, flow: line.still ? none : flow, color: { value: new THREE.Color(color) }, opacity: { value: opacity }, dash: { value: dash / PERIOD } },
      vertexShader: "attribute float run, over; varying float vRun, vOver; void main() { vRun = run; vOver = over; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float flow, opacity, dash, dim, soft; uniform vec3 color; varying float vRun, vOver; void main() { if (fract((vRun - flow) / ${PERIOD.toFixed(2)}) > dash) discard; gl_FragColor = vec4(color, opacity * dim * mix(1.0, pow(1.0 - abs(vOver), 1.5), soft));
        #include <colorspace_fragment>
        }`,
    }));
    mesh.renderOrder = (dash < PERIOD ? 3 : soft ? 1.5 : 2) + (glow ? 2 : 0);
    group.add(mesh);
  };
  if (glow) for (const line of lines) strip(line, 0.5, 0.04, 0xffbc0e, 1, PERIOD, true);
  for (const line of lines) { strip(line, 0.095, 0.05, 0x0c141d, 0.38, PERIOD); strip(line, 0.055, 0.06, line.color ?? CREAM, line.opacity ?? 1, DASH); }
  return { group, flow, dim, moving: lines.some(l => !l.still), points: lines.flatMap(l => l.points.filter((_, k) => k % 4 === 0)) };
}
// Sammanknytningen (Gustafs önskemål 2026-12-24): från boningarna längs den verkliga vägen till sätet (homeRoutes). Boningar som delar väg
// delar linje: varje sträcka ritas en gång
function linkLines(o, ground) {
  const drawn = new Set(), lines = [], spot = spots(ground);
  for (const route of o.world ? Object.values(homeRoutes(o.world, o.seat)) : []) {
    drawn.add(route.at(-1));
    const stop = route.findIndex(i => drawn.has(i)), tiles = route.slice(0, stop + 1), into = o.cities.some(c => ground.grid.index(c.q, c.r) === route[stop]) ? null : route[stop + 1];
    tiles.forEach(i => drawn.add(i));
    if (tiles.length > 1) lines.push({ points: alongTiles(tiles, spot, into) });
  }
  // of: linjerna som lyser när en boning är vald: hela dess väg till sätet; för sätet alla. Tomt utan förbindelse
  const homes = o.world ? homeRoutes(o.world, o.seat) : {}, seat = o.cities.find(c => c.owner === o.seat && isCapital(o.cities, c))?.id;
  const of = id => (id === seat ? lines : homes[id]?.length > 1 ? [{ points: alongTiles(homes[id], spot) }] : []);
  return { ...dashedLines(lines, ground), of };
}
// Handeln (Gustafs val efter provbild 2026-12-24): en linje per par av boningar längs den verkliga vägen, och resurserna på märken med en pil åt det håll de går. Finns
// ingen väg längre (bruten förbindelse) går den rakt. Grönt: i gång. Rött: står still. Blekt: på väg. Förbindelser utan handel: CREAM, och strecken står still (Gustafs önskemål 2026-12-26). goods: märkena med resurserna, som läggs på linjen (placeNames)
function tradeLinesOn(o, ground) {
  const { grid } = ground, spot = spots(ground), tile = id => { const c = o.cities.find(x => x.id === id); return grid.index(c.q, c.r); }, list = o.trade?.lines ?? [], lines = [], goods = [];
  const routes = list.map(l => homeRoutes(o.world, o.seat, o.cities.find(c => c.id === l.to))[l.from] ?? null);
  // två boningar som skickar till varandra delar en linje, vars streck står still (Gustafs önskemål 2026-12-24). back: handeln åt andra hållet
  const back = list.map(l => list.findIndex(m => m.from === l.to && m.to === l.from)), second = k => back[k] >= 0 && back[k] < k, lineOf = [];
  // delar flera handelsvägar samma väg läggs de bredvid varandra, var och en till höger i sin riktning
  const steps = routes.map((r, k) => new Set(second(k) ? [] : r?.slice(1).map((i, k) => `${r[k]}>${i}`) ?? [])), turned = s => s.split(">").reverse().join(">"), lane = [];
  list.forEach((l, k) => {
    const with_ = steps.flatMap((s, n) => (n !== k && [...steps[k]].some(x => s.has(x)) ? [n] : [])), against = steps.some((s, n) => n !== k && [...steps[k]].some(x => s.has(turned(x))));
    let n = 0;
    while (with_.some(m => lane[m] === n)) n++;
    lane[k] = n;
    let points;
    if (second(k)) { lineOf[k] = lineOf[back[k]]; goods.find(g => g.line === list[back[k]]).back = l; return; }   // en enda ruta med en rad för varje håll
    if (routes[k]) {
      points = alongTiles(routes[k], spot);
      const shift = against || with_.length ? (against ? 0.13 : 0) + n * 0.26 : 0;
      if (shift) points = points.map((p, m) => { const side = points[Math.min(points.length - 1, m + 6)].clone().sub(points[Math.max(0, m - 6)]).cross(p).setLength(shift); return p.clone().add(side); });
    } else points = straight(spot(tile(l.from)), spot(tile(l.to)), 0);
    const both = [l, list[back[k]]].filter(Boolean), stuck = both.every(m => m.state === "stuck");   // röd eller blek bara när det gäller åt båda hållen
    lines.push(lineOf[k] = { points, still: stuck || both.length > 1, color: stuck ? STUCK : both.some(m => m.state === "on") ? TRADING : CREAM, opacity: both.every(m => m.state === "new") ? 0.6 : 1 });
    // märket sitter mitt på linjen, eller så nära mitten det får plats, med en svart pil åt det håll resursen går
    const last = points.length - 1;
    goods.push({ line: l, spots: Array.from({ length: 25 }, (_, m) => {
      const k = Math.round((0.5 + (m % 2 ? 1 : -1) * Math.ceil(m / 2) * 0.033) * last);
      return { at: points[k], ahead: points[Math.min(last, k + 4)] };
    }) });
  });
  // förbindelserna utan handel, bara de sträckor där ingen handelsväg går; varje sträcka ritas en gång
  const drawn = new Set(steps.flatMap(s => [...s]).flatMap(x => [x, turned(x)]));
  for (const p of o.trade?.open ?? []) {
    const route = homeRoutes(o.world, o.seat, o.cities.find(c => c.id === p.to))[p.from] ?? [];
    let part = route.slice(0, 1);
    const put = () => { if (part.length > 1) lines.push({ points: alongTiles(part, spot), still: true }); };
    for (let k = 1; k < route.length; k++) {
      const x = `${route[k - 1]}>${route[k]}`;
      if (drawn.has(x)) { put(); part = [route[k]]; } else { part.push(route[k]); drawn.add(x).add(turned(x)); }
    }
    put();
  }
  return { ...dashedLines(lines, ground), goods, of: id => [...new Set(lineOf.filter((_, k) => list[k].from === id || list[k].to === id))] };
}
// En figur som två ytor med färgerna i hörnen: { foot: plattan den står på, body: resten }
function solid(model) {
  const parts = { foot: [], body: [] }, foot = model.getObjectByName("base");
  const seen = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; }, under = o => { for (let q = o; q; q = q.parent) if (q === foot) return true; return false; };
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh || !seen(o) || !o.geometry.attributes.position) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material, from = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, g = new THREE.BufferGeometry(), n = from.attributes.position.count, c = m.color ?? new THREE.Color(0xffffff), own = m.vertexColors && from.attributes.color;
    if (m.transparent && m.opacity < 0.9) return;
    g.setAttribute("position", from.attributes.position.clone());
    g.computeVertexNormals();   // kantiga ytor, som på kartan
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, k) => (own ? [c.r * own.getX(k), c.g * own.getY(k), c.b * own.getZ(k)] : [c.r, c.g, c.b])).flat(), 3));
    parts[foot && under(o) ? "foot" : "body"].push(g.applyMatrix4(o.matrixWorld));
  });
  const all = {};
  for (const [name, list] of Object.entries(parts)) if (list.length) { all[name] = mergeGeometries(list); for (const g of list) g.dispose(); }
  return all;
}
// Rakt ovanifrån syns bara hjässan: figurerna lutas lite bakåt i bilden, så att man ser dem snett framifrån. Plattan ligger kvar mot marken
const LEAN = 0.62, AFLOAT_LEAN = 0.45;
function faceUnits(units, turn) {
  const top = AY.clone().applyQuaternion(turn), eye = AZ.clone().applyQuaternion(turn), up = new THREE.Vector3(), east = new THREE.Vector3(), front = new THREE.Vector3(), m = new THREE.Matrix4();
  for (const u of units) {
    const flat = u.getObjectByName("foot");
    for (const part of u.children) {
      up.copy(u.position).normalize();
      if (part !== flat) up.addScaledVector(top, flat ? LEAN : AFLOAT_LEAN).normalize();
      // framåt i bilden: nedåt på skärmen, längs marken
      front.copy(top).negate().addScaledVector(eye, 0.3);
      east.crossVectors(up, front);
      if (east.lengthSq() < 1e-4) continue;
      front.crossVectors(east.normalize(), up);
      part.quaternion.setFromRotationMatrix(m.makeBasis(east, up, front));
    }
  }
}
// Boningarnas namn: små etiketter ovanpå klotet, ovanför husen och den som står där (lift). Döljs på baksidan, och när två krockar visas den egna eller den närmast mitten.
// Handelns märken läggs på sin linje, på första lediga plats efter de egna boningarna
// Utzoomat står bara boningarnas namn; resurserna och handelns märken dyker upp när man zoomat in (Gustafs önskemål 2026-12-26). CLOSE: g.dist
// där de tänds (1 = hela klotet, 0,45 = närmast); de släcks lite längre ut, så att de inte blinkar vid gränsen
const CLOSE = 0.6;
function placeNames(g) {
  const near = g.dist < CLOSE + (g.near ? 0.03 : 0);
  if (near !== g.near) { g.near = near; g.tags.classList.toggle("far", !near); for (const n of g.names) n.wide = n.high = null; }
  const w = g.renderer.domElement.clientWidth, h = g.renderer.domElement.clientHeight, eye = g.camera.position, taken = [], v = new THREE.Vector3(), top = AY.clone().applyQuaternion(g.turn);
  const seen = (at, lift = 0) => { v.copy(at).addScaledVector(top, lift).project(g.camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, front: at.dot(eye) > g.world.R * at.length() * 1.12 }; };
  const list = g.names.map(n => ({ n, tries: n.spots ? n.spots.map(p => { const a = seen(p.at), b = seen(p.ahead); return { ...a, way: Math.atan2(b.y - a.y, b.x - a.x) }; }) : [seen(n.at, n.lift)] })), off = t => Math.hypot(t.tries[0].x - w / 2, t.tries[0].y - h / 2);
  list.sort((a, b) => a.n.first - b.n.first || off(a) - off(b));
  // handelns märken täcker inte heller någon boning
  const towns = g.names.filter(n => !n.spots).map(n => { const a = seen(n.at), b = seen(n.at, n.lift), far = Math.hypot(a.x - b.x, a.y - b.y); return [a.x - far, a.y - far, a.x + far, a.y + far]; });
  for (const { n, tries } of list) {
    n.wide ??= n.el.offsetWidth; n.high ??= n.el.offsetHeight;
    const below = n.spots ? n.high / 2 : 0;
    n.box = null;
    for (const { x, y, front, way } of g.leaving || (n.spots && !near) ? [] : tries) {
      const pad = n.arrows ? 2 : 0, box = [x - n.wide / 2 - pad, y - n.high + below - pad, x + n.wide / 2 + pad, y + below + pad];
      if (!front || (n.spots ? [...taken, ...towns] : taken).some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      n.box = box;
      n.el.style.transform = `translate(${x}px, ${y + below}px) translate(-50%, -100%)`;
      for (const a of n.arrows ?? []) a.arrow.style.transform = `rotate(${way + (a.back ? Math.PI : 0)}rad)`;   // åt det håll resursen går på skärmen
      break;
    }
    n.el.style.visibility = n.box ? "visible" : "hidden";
    if (n.box) taken.push(n.box);
  }
}
// Överst i Handel: allt riket utvinner, lediga/alla, som på boningarna (Gustafs önskemål och val efter provbild 2026-12-26)
function showRealm(g) {
  const list = g.mode === "trade" ? g.trade?.all ?? [] : [];
  g.realm.replaceChildren(...list.map(([r, x]) => {
    const one = el("span"), name = resourceInfo(r)?.name ?? r;
    one.setAttribute("role", "img");
    one.setAttribute("aria-label", `${name}: ${x.free} av ${x.total} lediga`);
    one.append(pic(r), el("b", x.free ? "cw-res-free" : "cw-res-full", `${x.free}/${x.total}`));
    return one;
  }));
  g.realm.hidden = !list.length;
}
const pic = r => { const s = el("span", "cw-claim-icon"); s.innerHTML = RESOURCE_ICONS[r] ?? ""; return s; };
function makeNames(g) {
  g.tags.replaceChildren();
  g.names = g.world.names.map(n => {
    const e = el("span", g.mode === "links" && n.loose ? "gw-name loose" : "gw-name", g.mode !== "world" && n.seat ? `★ ${n.name}` : n.name), stock = g.mode === "trade" && n.own ? g.trade?.stock(n.id) ?? [] : [];
    if (stock.length) {   // boningens resurser, lediga/alla
      const res = el("span", "gw-res");
      res.style.setProperty("--cols", Math.min(2, stock.length));
      for (const [r, x] of stock) { const one = el("span"); one.append(pic(r), el("b", x.free ? "cw-res-free" : "cw-res-full", `${x.free}/${x.total}`)); res.append(one); }
      e.append(res);
    }
    e.style.setProperty("--owner", n.color); g.tags.append(e);
    return { ...n, el: e };
  });
  // en rad per resurs, med en egen pil (Gustafs önskemål 2026-12-26). back: handeln åt andra hållet på samma linje
  const badge = (line, x, back) => {
    const e = el("span", `tw-goods gw-goods ${x.state}`);
    const name = id => g.world.names.find(n => n.id === id)?.name ?? "", say = { on: "", new: ", på väg, framme nästa runda", stuck: ", står still" };
    e.setAttribute("role", "img");
    e.setAttribute("aria-label", `${name(line.from)} till ${name(line.to)}: ${x.n} ${(resourceInfo(x.resource)?.name ?? x.resource).toLowerCase()}${say[x.state]}`);
    const one = el("span");
    one.append(pic(x.resource), el("b", "", String(x.n)));
    e.append(one);
    const arrow = el("i", "gw-arrow");
    arrow.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7.500h8V3l8 7-8 7v-4.500H2z" fill="currentColor"/></svg>`;
    e.append(arrow);
    return { e, arrow, back };
  };
  if (g.mode === "trade") for (const { line, back, spots } of g.world.lines.trade.goods) {
    const parts = [line, back].filter(Boolean).flatMap(l => l.goods.map(x => badge(l, x, l === back))), e = parts.length > 1 ? el("span", "gw-pair") : parts[0].e;
    if (parts.length > 1) e.append(...parts.map(x => x.e));
    g.tags.append(e);
    g.names.push({ spots, line, el: e, arrows: parts, first: 0.5 });
  }
}
// Klotets läge är en fri vridning (turn): dess z pekar på platsen i mitten av bilden och y uppåt i bilden. Så går det att rulla åt alla håll, även
// rakt över polerna. facing: vridningen med en viss plats i mitten och norr uppåt.
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), spin = new THREE.Quaternion();
const roll = (turn, axis, angle) => turn.multiply(spin.setFromAxisAngle(axis, angle)).normalize();
const facing = (lon, lat) => {
  const up = new THREE.Vector3(...onSphere(lon, lat, 1)), east = new THREE.Vector3(Math.cos(lon), 0, -Math.sin(lon));
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, new THREE.Vector3().crossVectors(up, east), up));
};
const northUp = turn => { const up = AZ.clone().applyQuaternion(turn); return facing(Math.atan2(up.x, up.z), Math.asin(Math.max(-1, Math.min(1, up.y)))); };
const dispose = group => group.traverse(m => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); });

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
function clearTrees({ trees, lines }, mode) {
  const at = new THREE.Vector3(), points = lines[mode]?.points ?? [];
  for (const { mesh, list } of trees) {
    list.forEach((t, k) => { at.setFromMatrixPosition(t.matrix); mesh.setMatrixAt(k, points.some(p => p.distanceToSquared(at) < 0.2) ? GONE : t.matrix); });
    mesh.instanceMatrix.needsUpdate = true;
  }
}
// Markerar en egen boning i Sammanknytning eller Handel (Gustafs önskemål 2026-12-24): dess linjer lyser i guld och de andra bleknar. Ger false om den inte har
// några linjer. id null: ingen markerad
function pickCity(g, id) {
  const layer = g.world.lines[g.mode], own = id == null ? [] : layer?.of(id) ?? [];
  if (g.glow) { g.glow.group.removeFromParent(); dispose(g.glow.group); g.glow = null; }
  g.picked = own.length ? id : null;
  if (layer) layer.dim.value = own.length ? DIM : 1;
  if (own.length) {
    const shine = { value: 1 }, lit = dashedLines(own, g.world.ground, { flow: layer.flow, glow: shine }), n = g.names.find(x => x.own && x.id === id);
    // ett guldsken runt brickan också
    const ring = new THREE.Mesh(new THREE.CircleGeometry(DOT * 2.1, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { shine },
      vertexShader: "varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float shine; varying vec2 vP; void main() { float r = length(vP) / ${DOT.toFixed(2)}; gl_FragColor = vec4(1.0, 0.503, 0.0044, shine * pow(clamp((2.1 - r) / 1.1, 0.0, 1.0), 1.6));
        #include <colorspace_fragment>
        }` }));
    ring.quaternion.setFromUnitVectors(AY, n.at.clone().normalize());
    ring.position.copy(n.at).addScaledVector(n.at.clone().normalize(), 0.06);
    ring.scale.setScalar(g.world.coins[0]?.scale.x ?? 1);
    ring.renderOrder = 2.5;
    lit.group.add(ring);
    lit.group.visible = true;
    g.world.group.add(lit.group);
    g.glow = { group: lit.group, shine, lines: own };
  }
  for (const n of g.names ?? []) {
    n.el.classList.toggle("picked", !!n.own && n.id === g.picked);
    n.el.classList.toggle("faded", g.picked != null && !!n.line && n.line.from !== g.picked && n.line.to !== g.picked);
  }
  again();
  return own.length > 0;
}
const DIM = 0.35;
// Byter vad klotet visar: "world", "links" (sammanknytningen: linjer till sätet, röd etikett utan förbindelse) eller "trade" (handeln:
// linjer med resurserna, och boningarnas resurser på etiketterna). Enheterna syns bara i världen
function showMode(g, mode) {
  pickCity(g, null);
  g.mode = mode;
  for (const u of g.world.units) u.visible = mode === "world";
  for (const [k, l] of Object.entries(g.world.lines)) l.group.visible = k === mode;
  g.world.works.visible = mode !== "world";
  for (const b of g.modes.children) { const on = b.dataset.mode === mode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
  clearTrees(g.world, mode);
  showRealm(g);
  makeNames(g);
  again();
}
function draw() {
  const g = globe;
  g.timer = null;
  const now = performance.now(), dt = Math.min(0.05, (now - g.time) / 1000);
  g.time = now;
  if (g.leaving) stepAway(g, now);
  else if (g.to) {   // på väg till en vridning: när rutan öppnas, eller Norr uppåt
    g.turn.slerp(g.to, 1 - Math.exp(-4.5 * dt));
    if (g.turn.angleTo(g.to) < 0.002) g.to = null;
  } else if (g.dragX || g.dragY) {   // följer fingret, och glider mjukt i mål när man släpper
    const part = 1 - Math.exp(-dt / FOLLOW), x = g.dragX * part, y = g.dragY * part;
    roll(g.turn, AY, x); roll(g.turn, AX, y);
    g.dragX -= x; g.dragY -= y;
    if (Math.hypot(g.dragX, g.dragY) < 2e-4) g.dragX = g.dragY = 0;
  } else if (!g.fingers.size && (g.vx || g.vy)) {   // rullar vidare när man släpper
    const v = Math.hypot(g.vx, g.vy), k = spinShape(v, g.free += dt);
    roll(g.turn, AY, g.vx * k * dt); roll(g.turn, AX, g.vy * k * dt);
    if (v * k < 0.015 && g.free > 0.3) g.vx = g.vy = 0;
  }
  // bara strecken rör sig: skuggorna räknas inte om, och det räcker med 30 bilder i sekunden
  const line = g.world.lines[g.mode], flowing = !!(line?.moving || g.glow) && !g.still && !g.leaving;
  if (g.glow) g.glow.shine.value = g.still ? 0.9 : 0.8 + 0.2 * Math.sin(now / 2400 * Math.PI * 2);   // i takt med enheternas guldsken
  if (flowing) line.flow.value = now / 1000 * FLOW % PERIOD;
  g.renderer.shadowMap.autoUpdate = !g.calm;
  const up = AZ.clone().applyQuaternion(g.turn);
  g.camera.position.copy(up).multiplyScalar(g.dist * g.far * g.world.R);
  g.camera.up.copy(AY).applyQuaternion(g.turn);
  g.camera.lookAt(0, 0, 0);
  g.camera.updateMatrixWorld();
  g.sun.position.copy(new THREE.Vector3(-3, 3.5, 1.5 + Math.min(1, g.dist) * g.far).multiplyScalar(g.world.R).applyQuaternion(g.turn));
  // Norr uppåt visas när klotet ligger snett
  g.north.hidden = !!g.leaving || Math.abs(up.y) > 0.98 || g.turn.angleTo(northUp(g.turn)) < 0.3;
  faceUnits(g.world.units, g.turn); faceUnits(g.world.coins, g.turn);
  g.renderer.render(g.scene, g.camera);
  placeNames(g);
  if (g.leaving?.done) return end();
  g.calm = false;
  if (g.leaving || g.to || g.vx || g.vy || g.dragX || g.dragY) again();
  else if (flowing) { clearTimeout(g.pulse); g.pulse = setTimeout(() => { if (globe !== g || g.timer) return; again(); g.calm = true; }, 25); }
}
const again = () => { if (!globe) return; globe.calm = false; if (!globe.timer) globe.timer = requestAnimationFrame(draw); };
function size() {
  if (!globe) return;
  const w = globe.root.clientWidth || innerWidth, h = globe.root.clientHeight || innerHeight;
  globe.renderer.setSize(w, h);
  globe.camera.aspect = w / h;
  globe.camera.updateProjectionMatrix();
  // avståndet där hela klotet får plats med lite luft, på den kortaste ledden
  const half = Math.atan(Math.tan(globe.camera.fov * Math.PI / 360) * Math.min(1, w / h));
  globe.far = 1.1 / Math.sin(half);
  again();
}

/** Öppnar jordgloben, eller uppdaterar den om den redan är öppen.
 * @param {object} o { world (spelarens vy, till linjerna), trade (tradeOverview i trades.js, null utan handel), map, visible (rutorna man ser just nu), cities (alla kända), units (globeUnits i gameview.js), colorOf(säte), seat (den som tittar), focus ({ x, z }: platsen som vänds framåt), onPick(ruta), onCity(boningens id, läget: "links" eller "trade"), onClose } */
export function openGlobe(root, o) {
  if (globe?.leaving) end();
  const unitKey = (o.units ?? []).map(u => u.key).join("|");
  if (globe) {
    if (globe.map === o.map && globe.cities === o.cities && globe.unitKey === unitKey) return;
    pickCity(globe, null);
    globe.scene.remove(globe.world.group);
    dispose(globe.world.group);
    globe.world = buildWorld(o);
    globe.scene.add(globe.world.group);
    Object.assign(globe, { map: o.map, cities: o.cities, unitKey, trade: o.trade });
    return showMode(globe, globe.mode);
  }
  const box = el("div", "tw-box gw-box"), head = el("div", "tw-head"), close = el("button", "cw-close", "×"), stage = el("div", "gw-stage"), north = el("button", "gw-north", "Norr uppåt");
  north.type = "button";
  north.hidden = true;
  north.addEventListener("click", () => { globe.to = northUp(globe.turn); globe.vx = globe.vy = globe.dragX = globe.dragY = 0; globe.time = performance.now(); again(); });
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Den kända världen");
  close.type = "button";
  close.setAttribute("aria-label", "Stäng");
  close.addEventListener("click", o.onClose);
  const world = buildWorld(o), title = el("div");
  title.append(el("h2", "", "Den kända världen"), el("small", "", `${Math.max(1, Math.round(world.known * 100))} % utforskat`));
  head.append(title, close);
  // Världen | Sammanknytning | Handel, när man har minst en boning (Gustafs önskemål 2026-12-24; förut två). Börjar alltid i Världen
  const modes = el("div", "gw-modes");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Vad jordgloben visar");
  modes.hidden = o.cities.filter(c => c.owner === o.seat).length < 1;
  for (const [mode, text] of [["world", "Världen"], ["links", "Sammanknytning"], ...(o.trade ? [["trade", "Handel"]] : [])]) {
    const b = el("button", "", text);
    b.type = "button"; b.dataset.mode = mode;
    b.addEventListener("click", () => { if (globe && !globe.leaving) showMode(globe, mode); });
    modes.append(b);
  }
  box.append(stage, head, north, modes);
  root.replaceChildren(box);
  root.hidden = false;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  stage.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.5, 3000), sun = new THREE.DirectionalLight(0xfff4e0, 2.6), to = o.focus ? world.face(o.focus) : facing(0, 0);
  // skuggor från berg, träd och hus: solen följer betraktaren, så att den synliga sidan alltid är belyst
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -world.R * 1.2, right: world.R * 1.2, top: world.R * 1.2, bottom: -world.R * 1.2, near: 1, far: world.R * 9 });
  scene.add(world.group, sun, new THREE.HemisphereLight(0xdfeeff, 0x4a5a6a, 1.25));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  globe = { root, renderer, scene, camera, sun, world, north, unitKey, map: o.map, cities: o.cities, turn: to.clone(), to: null, dist: 1, far: 5, vx: 0, vy: 0, free: 0, time: performance.now(), fingers: new Map(), moved: 0, dragX: 0, dragY: 0, timer: null, modes, still, mode: "world", trade: o.trade };
  if (!still) { roll(globe.turn, AY, -1.6); globe.to = to; }   // snurrar fram till det egna sätet
  const g = globe;
  g.tags = el("div", "gw-names"); g.box = box; g.realm = el("div", "gw-realm"); box.append(g.realm);
  stage.append(g.tags);
  showMode(g, "world");
  document.fonts?.ready.then(() => { if (globe === g) { makeNames(g); again(); } });
  const spread = () => { const p = [...g.fingers.values()]; return p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0; };
  const angle = () => { const p = [...g.fingers.values()]; return Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x); };
  const zoom = k => { g.dist = Math.max(0.45, Math.min(1.6, g.dist * k)); again(); };
  stage.addEventListener("pointerdown", e => {
    if (e.isPrimary) { g.fingers.clear(); g.moved = 0; }
    if (g.fingers.size > 1) return;
    g.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    g.to = null; g.vx = g.vy = g.dragX = g.dragY = 0;
    try { stage.setPointerCapture(e.pointerId); } catch {}
  });
  stage.addEventListener("pointermove", e => {
    const was = g.fingers.get(e.pointerId);
    if (!was) return;
    const two = g.fingers.size > 1, before = spread(), turned = two ? angle() : 0, dx = e.clientX - was.x, dy = e.clientY - was.y, dt = Math.max(1, e.timeStamp - was.t) / 1000;
    g.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    g.moved += Math.hypot(dx, dy);
    if (two) {   // nyp zoomar, vrid fingrarna vrider klotet
      g.moved = 99;
      if (before > 10 && spread() > 10) { const a = angle() - turned; roll(g.turn, AZ, Math.atan2(Math.sin(a), Math.cos(a))); zoom(before / spread()); }
      return;
    }
    if (g.moved < TOUCH) return;
    // radianer per px där klotet är närmast; snabba drag rullar längre än fingret
    g.speed = 0.6 * (g.speed ?? 0) + 0.4 * Math.hypot(dx, dy) / dt;
    const k = PACE * 2 * Math.tan(g.camera.fov * Math.PI / 360) * (g.dist * g.far - 1) / g.renderer.domElement.clientHeight;
    if (!g.dragX && !g.dragY) g.time = performance.now() - 16;   // från stillastående: ingen lång första bild
    g.dragX -= dx * k; g.dragY -= dy * k;   // draw rullar klotet dit, mjukt
    g.vx = 0.6 * g.vx - 0.4 * dx * k / dt; g.vy = 0.6 * g.vy - 0.4 * dy * k / dt; g.last = e.timeStamp;
    const fast = Math.hypot(g.vx, g.vy);
    if (fast > TOP_SPEED) { g.vx *= TOP_SPEED / fast; g.vy *= TOP_SPEED / fast; }
    again();
  });
  for (const type of ["pointerup", "pointercancel"]) stage.addEventListener(type, e => {
    if (!g.fingers.delete(e.pointerId)) return;
    if (e.timeStamp - (g.last ?? 0) > 80 || g.fingers.size || type === "pointercancel" || !(g.speed >= SWIPE)) g.vx = g.vy = 0;   // höll still innan man släppte, eller drog lugnt
    else { g.vx *= THROW; g.vy *= THROW; g.dragX = g.dragY = 0; }   // svepet tar över
    g.time = performance.now();
    g.speed = g.free = 0;
    again();
    if (type !== "pointerup" || g.moved >= TOUCH || g.fingers.size) return;
    // ett tryck i Världen: dit på kartan. I Sammanknytning och Handel: en egen boning markeras så att dess linjer lyser, och ett tryck till öppnar dess fönster.
    // Har den inga linjer öppnas fönstret direkt. Ett tryck någon annanstans tar bort markeringen (Gustafs önskemål 2026-12-24)
    const go = spot => {
      if (g.mode === "world") { o.onPick?.(spot); return; }
      const own = g.names.find(n => n.own && n.spot.q === spot.q && n.spot.r === spot.r);
      if (!own) pickCity(g, null);
      else if (own.id === g.picked || !pickCity(g, own.id)) o.onCity?.(own.id, g.mode);
    };
    const b = stage.getBoundingClientRect(), tx = e.clientX - b.left, ty = e.clientY - b.top;
    const named = g.names.find(n => n.box && tx > n.box[0] - 6 && tx < n.box[2] + 6 && ty > n.box[1] - 6 && ty < n.box[3] + 6);
    if (named) { if (named.spot) go(named.spot); return; }
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), g.camera);
    const hit = ray.intersectObjects(g.mode === "world" ? [...g.world.pick, ...g.world.unitPick] : g.world.pick, false)[0];
    if (hit) go(g.world.spotAt(hit));
    else if (g.picked != null) pickCity(g, null);
  });
  stage.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.003)); }, { passive: false });
  addEventListener("resize", size);
  size();
}
/** Den valda platsen (Gustafs önskemål 2026-12-24): klotet krymper ned till den lilla globen medan spelplanen glider dit.
 * @param {object} o  { small(): den lilla globens ruta på skärmen, spot(): { x, z, azimuth } där spelplanen är just nu, done } */
export function leaveGlobe({ small, spot, done }) {
  if (!globe) return done();
  const g = globe;
  g.leaving = { small, spot, tell: done, start: performance.now(), turn: g.turn.clone(), dist: Math.max(g.dist, 1.02 / g.far), done: false };
  g.to = null; g.fingers.clear(); g.vx = g.vy = g.dragX = g.dragY = 0;
  g.box.classList.add("leaving");
  g.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));   // spelplanen ritas samtidigt
  size();
}
const LEAVE_MS = 1000;
function stepAway(g, now) {
  const a = g.leaving, t = Math.min(1, (now - a.start) / LEAVE_MS), k = t * t * (3 - 2 * t), at = a.spot(), canvas = g.renderer.domElement;
  g.turn.copy(a.turn).slerp(roll(g.world.face(at), AZ, at.azimuth), k);
  // kameran backar och bilden förskjuts, så att klotet landar precis på den lilla globen. half, w, h: det som syns; size: klotets radie på skärmen
  const w = canvas.clientWidth, h = canvas.clientHeight, half = Math.tan(g.camera.fov * Math.PI / 360), r = a.small(), b = g.box.getBoundingClientRect();
  const from = Math.tan(Math.asin(1 / (a.dist * g.far))) / half * h / 2, size = from * Math.pow((r.width / 2 - 0.5) / from, k);
  g.dist = 1 / Math.sin(Math.atan(size / (h / 2) * half)) / g.far;
  g.camera.setViewOffset(w, h, (b.left + w / 2 - r.left - r.width / 2) * k, (b.top + h / 2 - r.top - r.height / 2) * k, w, h);
  a.done = t >= 1;
}
export function closeGlobe() { if (!globe?.leaving) end(); }
function end() {
  if (!globe) return;
  const g = globe;
  globe = null;
  cancelAnimationFrame(g.timer);
  clearTimeout(g.pulse);
  removeEventListener("resize", size);
  dispose(g.world.group);
  g.renderer.dispose();
  g.renderer.forceContextLoss();   // telefonen har få grafikytor att dela på
  g.root.hidden = true;
  g.root.replaceChildren();
  g.leaving?.tell();
}
