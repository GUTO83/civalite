// Lågpolygonmodeller för resurserna på kartan (resources.js). Varje modell är en Group som
// står på y = 0 och är ungefär 0,25 hög; den ställs i ett hörn av rutan så att pjäser i
// mitten syns. Formen väljs med look.model och huvudfärgen med look.color, så att en ny
// resurs kan låna en befintlig form med en annan färg.
import * as THREE from "three";
import { COLORS, material, overlayMaterial, PIECE_STENCIL } from "./palette.js";

const R = COLORS.resource;
// färger och material i palette.js; märks som figurerna (stencil), så att gränserna inte ritas över
// resurser och byggnader (Gustafs beslut 2026-12-04)
const mats = new Map();
const mat = color => { if (!mats.has(color)) mats.set(color, material(color, "prop", PIECE_STENCIL)); return mats.get(color); };
const geos = new Map();
const geo = (k, make) => { if (!geos.has(k)) geos.set(k, make()); return geos.get(k); };
// Utbränd byggnad (Gustafs önskemål 2026-12-21): en förstörd utvinning ritas med samma byggnad, men allt brännbart är svart
// (trä, halm, skinn, lera), sten och metall sotiga, taken nedbrunna till takstolar, tält och segel borta och staketen glesa.
// burnt gäller medan en byggnad byggs (makeImprovementMarker, makeMineOpening).
let burnt = false;
const CHARRED = new THREE.Color(0x231d19), SOOT = new THREE.Color(0x3d3630);
const burnColor = c => {
  const col = new THREE.Color(c), hsl = {};
  col.getHSL(hsl);
  // grått (sten, berg, metall) blir sotigt, resten förkolnat; jorden under svedd
  return (c === B.plot ? col.lerp(SOOT, 0.45) : hsl.s < 0.2 ? col.lerp(SOOT, 0.4) : col.lerp(CHARRED, 0.8)).getHex();
};
function part(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(g, mat(burnt ? burnColor(color) : color));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  return m;
}
const darker = (c, k = 0.7) => new THREE.Color(c).multiplyScalar(k).getHex();

// Hästen: samma modell för resursen på kartan och för enheternas hästar (models.js; Gustafs önskemål 2026-12-19). Står på y = 0
// med huvudet framåt (+z); ryggen ligger på HORSE_TOP. Halsen är nästan lodrät och huvudet pekar lite nedåt, så att den syns
// vara en häst på håll (Gustafs önskemål 2026-12-19)
export const HORSE_TOP = 0.14;
export function horseModel(color) {
  const g = new THREE.Group();
  const bx = (w, h, d) => geo(`hb${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
  const dark = darker(color, 0.5);
  g.add(part(bx(0.06, 0.06, 0.15), color, 0, 0.11, 0));
  for (const [x, z] of [[-0.02, 0.055], [0.02, 0.055], [-0.02, -0.055], [0.02, -0.055]]) g.add(part(bx(0.016, 0.09, 0.016), color, x, 0.045, z));
  g.add(part(bx(0.034, 0.1, 0.042), color, 0, 0.16, 0.068, 0.12, 0, 0));      // hals
  g.add(part(bx(0.032, 0.036, 0.085), color, 0, 0.197, 0.103, 0.4, 0, 0));       // huvud
  g.add(part(bx(0.012, 0.09, 0.02), dark, 0, 0.18, 0.044, 0.12, 0, 0));         // man
  for (const x of [-0.01, 0.01]) g.add(part(bx(0.008, 0.024, 0.01), dark, x, 0.227, 0.076));   // öron
  g.add(part(bx(0.012, 0.07, 0.012), dark, 0, 0.1, -0.08, 0.35, 0, 0));
  return g;
}

// Enstaka figurer; MODELS längre ned ställer flera av dem i en klunga så att resursen syns
const ONE = {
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
    g.add(part(geo("band", () => new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8)), R.band, 0, 0.12, 0));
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
      g.add(part(horn, R.horn, s * 0.02, 0.3, 0.1, 0, 0, -s * 0.4));
      g.add(part(horn, R.horn, s * 0.035, 0.32, 0.12, 0.6, 0, -s * 0.2));
    }
    g.add(part(box(0.03, 0.03, 0.02), R.tail, 0, 0.15, -0.09));                  // vit svans
    g.rotation.y = 0.6;
    return g;
  },
  // Sten: en hög med större rektangulära, tillhuggna block (Gustafs beslut 2026-12-04)
  stones(color) {
    const g = new THREE.Group();
    const blk = geo("stoneBlock", () => new THREE.BoxGeometry(0.11, 0.06, 0.07));
    // [x, y, z, vridning, ljushet]: bottenlager, mellanlager, topp
    for (const [x, y, z, ry, c] of [
      [-0.06, 0.03, -0.04, 0.1, 1], [0.06, 0.03, -0.03, -0.2, 0.9], [0, 0.03, 0.06, 0.5, 0.95], [-0.1, 0.03, 0.07, -0.6, 0.85],
      [-0.02, 0.09, -0.01, 0.3, 1.05], [0.06, 0.09, 0.04, -0.4, 0.92],
      [0.02, 0.15, 0.01, 0.9, 1],
    ]) g.add(part(blk, darker(color, c), x, y, z, 0, ry, 0));
    return g;
  },
  // Flinta: en stor hög med många små, kantiga, ljusa stenar (Gustafs beslut 2026-12-04)
  shards(color) {
    const g = new THREE.Group();
    const bit = geo("flintBit", () => new THREE.TetrahedronGeometry(0.035, 0));
    const bit2 = geo("flintBit2", () => new THREE.OctahedronGeometry(0.03, 0));
    let k = 0;
    // varv efter varv uppåt, smalare mot toppen
    for (const [ring, y, n] of [[0.11, 0.02, 10], [0.075, 0.05, 8], [0.04, 0.08, 6], [0, 0.11, 1]]) {
      for (let m = 0; m < n; m++, k++) {
        const a = m * (Math.PI * 2 / n) + ring * 7;
        const r = ring * (0.85 + ((k * 37) % 10) / 33);
        const c = 0.82 + ((k * 53) % 10) / 40;
        g.add(part(k % 3 ? bit : bit2, darker(color, c), Math.cos(a) * r, y, Math.sin(a) * r, k * 1.3, k * 2.1, k * 0.7));
      }
    }
    return g;
  },
  // Koppar: en tacka (smalare upptill) i blank metall, med en ljusare blänk på ovansidan (Gustafs önskemål 2026-12-17); polerad och
  // speglande som kopparutrustningen (`shine`, samma färgton; Gustafs önskemål 2026-12-21)
  ingots(color) {
    const bar = geo("ingot", () => {
      const b = new THREE.CylinderGeometry(0.035, 0.05, 0.035, 4, 1);   // fyrsidig stympad pyramid
      b.rotateY(Math.PI / 4);
      b.scale(1, 1, 2.2);
      return b;
    });
    const shine = geo("ingotShine", () => new THREE.BoxGeometry(0.046, 0.003, 0.11));
    const g = new THREE.Group();
    const body = new THREE.Mesh(bar, material(color, "shine"));
    body.position.y = 0.018; body.castShadow = true;
    const top = new THREE.Mesh(shine, material(0xf0b47a, "shine"));
    top.position.y = 0.036;
    g.add(body, top);
    return g;
  },
  // Häst: en liten häst med man och svans (Gustafs beslut 2026-12-04)
  horse(color) {
    const g = horseModel(color);
    g.rotation.y = -0.5;
    return g;
  },
  // Ko (boskap, Gustafs önskemål 2026-12-14): brun med vit fläck, små horn
  cow(color) {
    const g = new THREE.Group();
    const bx = (w, h, d) => geo(`cb${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
    g.add(part(bx(0.075, 0.07, 0.16), color, 0, 0.11, 0));                                  // kropp
    // vit fläck: lite utanför kroppen på alla sidor, även ryggen, annars flimrar ytorna mot varandra (fel rättat 2026-12-19)
    g.add(part(bx(0.079, 0.052, 0.06), R.tail, 0, 0.121, -0.02));
    for (const [x, z] of [[-0.025, 0.055], [0.025, 0.055], [-0.025, -0.055], [0.025, -0.055]])
      g.add(part(bx(0.02, 0.08, 0.02), darker(color, 0.6), x, 0.04, z));                     // ben
    g.add(part(bx(0.045, 0.045, 0.055), color, 0, 0.15, 0.1));                                // huvud
    g.add(part(bx(0.035, 0.025, 0.02), R.tail, 0, 0.135, 0.13));                              // mule
    const horn = geo("cowHorn", () => new THREE.CylinderGeometry(0.005, 0.007, 0.035, 3));
    for (const s of [-1, 1]) g.add(part(horn, R.horn, s * 0.03, 0.18, 0.1, 0, 0, -s * 1.1));
    g.add(part(bx(0.01, 0.06, 0.01), darker(color, 0.6), 0, 0.1, -0.085, 0.3, 0, 0));        // svans
    g.rotation.y = 1.1;   // från sidan
    return g;
  },
  // Får (boskap): rund ullkropp, mörkt huvud och mörka ben
  sheep() {
    const g = new THREE.Group();
    const wool = part(geo("sheepWool", () => new THREE.IcosahedronGeometry(0.055, 0)), 0xeeeae0, 0, 0.1, 0);
    wool.scale.set(0.9, 0.85, 1.25);
    g.add(wool);
    const bx = (w, h, d) => geo(`sb${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
    for (const [x, z] of [[-0.02, 0.04], [0.02, 0.04], [-0.02, -0.04], [0.02, -0.04]]) g.add(part(bx(0.014, 0.06, 0.014), 0x3a3330, x, 0.03, z));
    g.add(part(bx(0.028, 0.032, 0.04), 0x3a3330, 0, 0.12, 0.075));                           // huvud
    g.rotation.y = -0.9;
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
    const ring = new THREE.Mesh(geo("splash", () => new THREE.RingGeometry(0.07, 0.1, 10)), overlayMaterial(R.splash, 0.6, { side: THREE.DoubleSide, depthWrite: true }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.04, 0.005, -0.06);
    const out = new THREE.Group();
    out.add(g, ring);
    return out;
  },
};

// Flera exemplar av en form i en klunga: [x, z, skala, vridning]
function cluster(one, color, spots) {
  const g = new THREE.Group();
  for (const [x, z, s, ry] of spots) {
    const m = one(color);
    m.position.set(x, 0, z);
    m.scale.setScalar(s);
    m.rotation.y += ry;
    g.add(m);
  }
  return g;
}

const MODELS = {
  sheaf: c => cluster(ONE.sheaf, c, [[0, 0, 1.4, 0], [0.22, 0.1, 1.2, 1], [-0.1, 0.22, 1.1, 2], [0.12, -0.2, 1.25, 3]]),
  deer: c => cluster(ONE.deer, c, [[0, 0, 1.6, 0], [0.24, 0.12, 1.35, -0.9], [-0.08, 0.26, 1, 0.8]]),
  stones: c => cluster(ONE.stones, c, [[0, 0, 1.6, 0]]),
  shards: c => cluster(ONE.shards, c, [[0, 0, 1.7, 0]]),
  // utspridda tackor; en ligger snett över en annan (Gustafs önskemål 2026-12-17)
  ingots: c => {
    const g = cluster(ONE.ingots, c, [[-0.24, -0.02, 1.75, 0.3], [0.02, 0.18, 1.7, -0.9], [0.24, -0.06, 1.75, 1.2], [-0.04, -0.22, 1.6, 2.1]]);
    const over = cluster(ONE.ingots, c, [[0.17, 0.02, 1.65, 0.4]]).children[0];   // vilar på tackan till höger, lite på sned
    over.position.y = 0.055; over.rotation.z = 0.22;
    g.add(over);
    return g;
  },
  horse: c => cluster(ONE.horse, c, [[0, 0, 1.6, 0], [0.24, 0.12, 1.35, 0.9], [-0.08, 0.26, 1.15, -0.7]]),
  fish: c => cluster(ONE.fish, c, [[0, 0, 1.7, 0], [0.22, 0.14, 1.4, 2.2], [-0.14, 0.2, 1.2, 4]]),
  // boskap: en ko och ett får
  cattle: c => { const g = cluster(ONE.cow, c, [[0, 0, 1.6, 0]]); g.add(cluster(ONE.sheep, c, [[0.26, 0.2, 1.5, 0]])); return g; },
};

// ---- Byggnader på förädlade rutor ----
// En förädlad ruta får en byggnad på en jordplatta bredvid resursen, större än resursen så att
// det syns på håll: gård (vete), jägartält med hägn (vilt), skogshuggarstuga (trä), stenbrott
// (sten), gruva (flinta), hage (hästar). Färgerna står i palette.js (COLORS.building).
const B = COLORS.building;
const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (r1, r2, h, n) => geo(`c${r1},${r2},${h},${n}`, () => new THREE.CylinderGeometry(r1, r2, h, n));
// halvklot (rundat tak), lågpoly
const dome = (r, n) => geo(`d${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.max(3, Math.round(n / 2)), 0, Math.PI * 2, 0, Math.PI / 2));
const cone = (r, h, n) => geo(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n));

// en stock mellan två punkter (förkolnade takstolar)
function beam(g, a, b, color, r = 0.007) {
  const A = new THREE.Vector3(...a), B2 = new THREE.Vector3(...b), m = part(cyl(r, r, A.distanceTo(B2), 4), color);
  m.position.copy(A).add(B2).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B2.sub(A).normalize());
  g.add(m);
}

// Hus med sadeltak; bredden längs x. Utbränt: lägre väggar med kvarstående hörn, inget tak, bara några takstolar och en nedfallen ås.
function house(g, x, z, w, h, d, wall, roof, ry = 0) {
  const h0 = new THREE.Group();
  if (burnt) {
    const r = d * 0.62;
    h0.add(part(box(w, h * 0.6, d), wall, 0, h * 0.3, 0));
    h0.add(part(box(w * 0.3, h * 0.35, d * 0.98), wall, -w * 0.35, h * 0.775, 0));            // kvarstående väggstycke
    for (const [ex, both] of [[-w / 2 + 0.01, true], [w / 2 - 0.01, false]]) {
      beam(h0, [ex, h, -d / 2], [ex, h + r * 0.75, 0], roof);
      if (both) beam(h0, [ex, h, d / 2], [ex, h + r * 0.75, 0], roof);
    }
    beam(h0, [-w / 2, h + r * 0.75, 0], [w / 2, h * 0.6, d * 0.15], roof, 0.009);            // åsen nedfallen i ena änden
    h0.position.set(x, 0, z);
    h0.rotation.y = ry;
    g.add(h0);
    return;
  }
  h0.add(part(box(w, h, d), wall, 0, h / 2, 0));
  const rg = new THREE.Group();
  const r = d * 0.62;
  const prism = part(cyl(r, r, w + 0.04, 3), roof, 0, 0, 0, -Math.PI / 2, 0, 0);   // ås längs z
  rg.add(prism);
  rg.rotation.y = Math.PI / 2;
  rg.position.set(0, h + r * 0.45, 0);
  h0.add(rg);
  h0.position.set(x, 0, z);
  h0.rotation.y = ry;
  g.add(h0);
}

// Staket mellan två punkter
function fence(g, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0);
  const rail = part(box(0.016, 0.016, len), darker(B.fence, 0.9), (x0 + x1) / 2, 0.075, (z0 + z1) / 2);
  const rail2 = part(box(0.016, 0.016, len), darker(B.fence, 0.9), (x0 + x1) / 2, 0.04, (z0 + z1) / 2);
  rail.rotation.y = rail2.rotation.y = ang;
  g.add(rail, rail2);
  if (burnt) g.remove(rail);   // utbränt: bara den nedre slån och glesa, avbrända stolpar
  const n = Math.max(2, Math.round(len / 0.1));
  for (let k = 0; k <= n; k++) {
    const h = burnt ? [0.08, 0, 0.05, 0.1, 0][k % 5] : 0.105;
    if (h) g.add(part(box(0.028, h, 0.028), B.fence, x0 + (x1 - x0) * k / n, h / 2, z0 + (z1 - z0) * k / n));
  }
}

const BUILDINGS = {
  // Gård: röd lada, höbal och några åkerrader
  farm(g) {
    house(g, -0.06, -0.04, 0.22, 0.12, 0.16, B.barn, B.roofDark, 0.2);
    g.add(part(cyl(0.045, 0.045, 0.07, 8), B.hay, 0.17, 0.045, 0.08, 0, 0, Math.PI / 2));
    for (let k = 0; k < 3; k++) g.add(part(box(0.3, 0.012, 0.035), k % 2 ? B.furrow : B.hay, 0.02, 0.016, 0.16 + k * 0.07));
    fence(g, -0.25, 0.12, -0.25, 0.34);
  },
  // Jägartält av skinn med hägn
  tent(g) {
    if (burnt) {   // skinnet har brunnit upp: tältstängerna står kvar lutade mot varandra, några skinnrester på marken
      for (let k = 0; k < 5; k++) { const a = 0.4 + k * 1.257; if (k !== 3) beam(g, [-0.02 + Math.cos(a) * 0.16, 0, -0.02 + Math.sin(a) * 0.16], [-0.02, 0.28, -0.02], B.fence, 0.007); }
      for (const [x, z, ry] of [[0.08, 0.06, 0.3], [-0.12, 0.04, 1.4]]) g.add(part(box(0.06, 0.008, 0.045), B.hide, x, 0.006, z, 0, ry, 0));
    } else g.add(part(cone(0.17, 0.27, 5), B.hide, -0.02, 0.135, -0.02, 0, 0.4, 0));
    g.add(part(cone(0.07, 0.1, 3), B.door, -0.02, 0.05, 0.12, 0.1, 0.4, 0));          // ingång
    for (const s of [-1, 1]) g.add(part(cyl(0.007, 0.007, 0.12, 3), B.fence, -0.02 + s * 0.012, 0.3, -0.02, 0.3 * s, 0, 0.35 * s));  // stakar
    fence(g, -0.26, -0.26, 0.26, -0.26);
    fence(g, 0.26, -0.26, 0.26, 0.24);
    fence(g, -0.26, -0.26, -0.26, 0.24);
    fence(g, -0.26, 0.24, -0.08, 0.24);
    fence(g, 0.12, 0.24, 0.26, 0.24);                                                    // grind i mitten
  },
  // Skogshuggarstuga: timmerstuga, vedtrave och huggkubbe med yxa
  lodge(g) {
    house(g, -0.04, -0.04, 0.24, 0.13, 0.17, B.logs, B.roofLog, 0.15);
    for (let k = 0; k < 3; k++) g.add(part(cyl(0.022, 0.022, 0.16, 6), darker(B.logs, 0.85 + k * 0.08), 0.05 + (k % 2) * 0.04, 0.025 + Math.floor(k / 2) * 0.04, 0.2, 0, 0, Math.PI / 2));
    g.add(part(cyl(0.028, 0.032, 0.05, 6), B.stump, -0.22, 0.025, 0.18));
    g.add(part(box(0.012, 0.07, 0.012), B.fence, -0.22, 0.08, 0.18, 0, 0, 0.5));
    g.add(part(box(0.04, 0.025, 0.008), B.metal, -0.2, 0.105, 0.18, 0, 0, 0.5));
  },
  // Stenbrott: ljus bergvägg i terrasser bakom en grusplan, en stapel tillhuggna block och en träkran
  // som lyfter ett block – tydligare på håll än den gamla gropen (Gustafs önskemål 2026-12-17)
  quarry(g) {
    g.add(part(cyl(0.25, 0.27, 0.014, 9), B.pit, 0, 0.008, 0.02));                     // grusplan
    // bergväggen: tre avsatser, ljusa brutna ytor och mörkare berg ovanpå
    for (const [w, h, d, z, c] of [[0.42, 0.1, 0.16, -0.1, B.cut], [0.34, 0.2, 0.12, -0.15, darker(B.cut, 0.92)],
                                   [0.26, 0.3, 0.08, -0.19, darker(B.cut, 0.84)]])
      g.add(part(box(w, h, d), c, -0.04, h / 2, z, 0, 0.12, 0));
    g.add(part(cone(0.16, 0.12, 5), B.rockHill, -0.06, 0.36, -0.2, 0, 0.4, 0));      // orört berg överst
    // stapel tillhuggna block framför väggen (3 + 2 + 1)
    const blk = (x, y, z, ry) => g.add(part(box(0.075, 0.06, 0.065), B.cut, x, y, z, 0, ry, 0));
    for (let k = 0; k < 3; k++) blk(-0.2 + k * 0.08, 0.044, 0.15, 0.15);
    for (let k = 0; k < 2; k++) blk(-0.16 + k * 0.08, 0.104, 0.15, 0.1);
    blk(-0.12, 0.164, 0.15, 0.25);
    // stenflisor på planen
    for (const [x, z] of [[0.05, 0.08], [0.0, 0.2], [0.12, 0.14], [-0.02, 0.04]])
      g.add(part(box(0.025, 0.012, 0.02), darker(B.cut, 0.8), x, 0.02, z, 0, x * 9, 0));
    // träkran: A-bock, bom och ett block i repet (utbränd: kranen har rasat, blocket ligger på marken)
    if (burnt) {
      beam(g, [0.12, 0, 0.02], [0.24, 0.2, -0.02], B.fence, 0.01);
      beam(g, [0.26, 0, 0.0], [0.05, 0.06, 0.12], B.fence, 0.01);
      g.add(part(box(0.07, 0.055, 0.055), B.cut, 0.2, 0.028, 0.14, 0, 0.3, 0));
      return;
    }
    for (const s of [-1, 1]) g.add(part(box(0.02, 0.38, 0.02), B.fence, 0.18 + s * 0.06, 0.19, 0.02, 0, 0, -s * 0.22));
    g.add(part(box(0.022, 0.022, 0.26), B.fence, 0.18, 0.37, 0.02));
    g.add(part(box(0.006, 0.13, 0.006), B.metal, 0.18, 0.3, 0.12));
    g.add(part(box(0.07, 0.055, 0.055), B.cut, 0.18, 0.21, 0.12, 0, 0.3, 0));
  },
  // Gruva: berg med timrad ingång och en vagn
  mine(g) {
    g.add(part(cone(0.24, 0.26, 6), B.rockHill, -0.02, 0.13, -0.08, 0, 0.3, 0));
    g.add(part(box(0.13, 0.12, 0.03), B.door, -0.02, 0.06, 0.1));
    for (const s of [-1, 1]) g.add(part(box(0.022, 0.14, 0.022), B.fence, -0.02 + s * 0.075, 0.07, 0.115));
    g.add(part(box(0.19, 0.025, 0.03), B.fence, -0.02, 0.145, 0.115));
    g.add(part(box(0.1, 0.05, 0.07), B.metal, 0.17, 0.065, 0.2, 0, 0.3, 0));
    for (const x of [0.13, 0.21]) g.add(part(cyl(0.022, 0.022, 0.012, 8), B.door, x, 0.03, 0.2, 0, 0, Math.PI / 2));
  },
  // Koppargruva: som flintans gruva men berget har ett rundat tak (Gustafs önskemål 2026-12-16)
  copperMine(g) {
    g.add(part(dome(0.25, 7), B.rockHill, -0.02, 0, -0.08, 0, 0.3, 0));
    // ingången framför kupolen (förut låg den inne i den och syntes inte; Gustafs önskemål 2026-12-17)
    g.add(part(box(0.13, 0.12, 0.06), B.door, -0.02, 0.06, 0.15));
    for (const s of [-1, 1]) g.add(part(box(0.022, 0.14, 0.022), B.fence, -0.02 + s * 0.075, 0.07, 0.185));
    g.add(part(box(0.19, 0.025, 0.03), B.fence, -0.02, 0.145, 0.185));
    g.add(part(box(0.1, 0.05, 0.07), B.metal, 0.17, 0.065, 0.2, 0, 0.3, 0));
    for (const x of [0.13, 0.21]) g.add(part(cyl(0.022, 0.022, 0.012, 8), B.door, x, 0.03, 0.2, 0, 0, Math.PI / 2));
  },
  // Hage för hästar: rund inhägnad med ett vattentråg
  pasture(g) {
    const n = 8, R = 0.26;
    for (let k = 0; k < n; k++) {
      const a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2;
      if (k === 2) continue;   // öppning
      fence(g, Math.cos(a0) * R, Math.sin(a0) * R, Math.cos(a1) * R, Math.sin(a1) * R);
    }
    g.add(part(box(0.14, 0.04, 0.05), B.fence, -0.06, 0.02, -0.06));
    g.add(part(box(0.12, 0.006, 0.035), 0x5c9fc4, -0.06, 0.042, -0.06));
  },
  // Fiskebåt (fisk, Gustafs önskemål 2026-12-09): skrov, mast med segel och en nätkorg; ligger på vattnet utan jordplatta
  boat(g) {
    g.add(part(box(0.16, 0.06, 0.4), B.logs, 0, 0.02, 0));                                // skrov
    g.add(part(box(0.12, 0.012, 0.34), darker(B.logs, 0.8), 0, 0.054, 0));                // durk
    g.add(part(cyl(0.0, 0.08, 0.1, 4), B.logs, 0, 0.02, 0.24, Math.PI / 2, Math.PI / 4, 0));   // för
    if (burnt) g.add(part(cyl(0.008, 0.008, 0.14, 4), B.fence, 0, 0.12, -0.02, 0, 0, 0.35));   // avbränd mast, seglet borta
    else {
      g.add(part(cyl(0.008, 0.008, 0.3, 4), B.fence, 0, 0.2, -0.02));                     // mast
      g.add(part(box(0.006, 0.16, 0.13), 0xeae3cf, 0.012, 0.22, -0.08));                  // segel
    }
    g.add(part(cyl(0.035, 0.03, 0.04, 6), B.hay, -0.03, 0.075, 0.12));                    // nätkorg
  },
  // Reserv: ett enkelt staket
  fallback(g) {
    fence(g, -0.15, 0, 0.15, 0);
  },
};

// Planen under en förädling på en kulle (Gustafs önskemål 2026-12-19): en plan yta i höjd med den högsta marken under byggnaden
// (kullen är redan utplanad där, campAt i terrain.js),
// med en sluttande kant ned till marken runt om, så att inget sjunker in i kullen och inget svävar. groundAt(dx, dz) = markens
// höjd runt byggnadens mitt. Ger { mesh, height }; mesh ska stå på höjd 0 (samma nolla som groundAt).
const CAMP_R = { mine: 0.33, copperMine: 0.33, quarry: 0.33, pasture: 0.33 };   // byggnadens yta; övriga har hägn längre ut
export const campRadius = kind => CAMP_R[kind] ?? 0.4;
export function makeTerrace(R, groundAt) {
  const N = 14;
  let height = groundAt(0, 0);
  for (let ring = 1; ring <= 4; ring++) for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, r = R * ring / 4;
    height = Math.max(height, groundAt(Math.cos(a) * r, Math.sin(a) * r));
  }
  height += 0.004;
  const top = [], foot = [];
  for (let k = 0; k < N; k++) {
    const a = -k / N * Math.PI * 2, r = R * (1 + 0.035 * Math.sin(k * 2.4) + 0.025 * Math.sin(k * 4.1)), c = Math.cos(a), s = Math.sin(a);
    top.push([c * r, height, s * r]);
    // foten ligger längre ut ju högre kanten är, och en bit under markytan
    const drop = Math.max(0, height - groundAt(c * r, s * r)), f = r + 0.015 + drop * 0.45;
    foot.push([c * f, groundAt(c * f, s * f) - 0.03, s * f]);
  }
  const mesh = (color, tris) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(2), 3));
    g.computeVertexNormals();
    const m = part(g, color);
    m.receiveShadow = true;
    m.userData.ownGeometry = true;   // tas bort med kartan (dispose)
    return m;
  };
  const g = new THREE.Group(), next = k => (k + 1) % N;
  g.add(mesh(B.pit, top.map((p, k) => [[0, height, 0], p, top[next(k)]])),
    mesh(B.terrace, top.flatMap((p, k) => [[p, foot[k], foot[next(k)]], [p, foot[next(k)], top[next(k)]]])));
  return { mesh: g, height };
}

// Gruva i en kulle (Gustafs önskemål 2026-12-19): kullen själv höjer sig (mineBump i terrain.js) och här är bara det som syns i
// öppningen framtill: mörkt hål, timrad ram, räls och en vagn. Förut stod ett eget berg eller en kupol ovanpå kullen.
export const isMine = kind => kind === "mine" || kind === "copperMine";
export const MINE_TURN = 0.3;   // öppningen vänd mot kameran, som de andra byggnaderna
export function makeMineOpening(ruined = false) {
  burnt = ruined;
  try { return mineOpening(); } finally { burnt = false; }
}
function mineOpening() {
  const g = new THREE.Group();
  g.add(part(box(0.14, 0.15, 0.12), B.door, 0, 0.065, 0.07));                                   // hålet in i kullen
  for (const s of [-1, 1]) g.add(part(box(0.026, 0.17, 0.03), B.fence, s * 0.08, 0.075, 0.14));   // stolpar
  g.add(part(box(0.215, 0.03, 0.04), B.fence, 0, 0.17, 0.14));                                  // bjälke överst
  for (const s of [-1, 1]) g.add(part(box(0.01, 0.008, 0.22), B.metal, s * 0.028, 0.014, 0.25));  // räls
  for (const z of [0.18, 0.24, 0.3, 0.35]) g.add(part(box(0.09, 0.006, 0.016), B.fence, 0, 0.009, z));
  g.add(part(box(0.085, 0.05, 0.1), B.metal, 0, 0.06, 0.29));                                   // vagn
  for (const s of [-1, 1]) for (const z of [0.26, 0.32]) g.add(part(cyl(0.018, 0.018, 0.01, 8), B.door, s * 0.044, 0.026, z, 0, 0, Math.PI / 2));
  g.rotation.y = MINE_TURN;
  return g;
}

// Byggnaden för en förädlad ruta (look-fältet improvement i resources.js; okänd form: ett staket)
// ruined: utbränd (förstörd utvinning, Gustafs önskemål 2026-12-21)
export function makeImprovementMarker(kind, ruined = false) {
  const g = new THREE.Group();
  burnt = ruined;
  try {
    if (kind !== "boat") g.add(part(cyl(0.3, 0.32, 0.012, 10), B.plot, 0, 0.006, 0));   // jordplatta (inte på vattnet)
    (BUILDINGS[kind] ?? BUILDINGS.fallback)(g);
  } finally { burnt = false; }
  g.rotation.y = 0.3;
  return g;
}

// Modellen för en resurs, eller null om formen saknas
export function makeResourceModel(look) {
  const make = MODELS[look?.model];
  return make ? make(look.color ?? R.fallback) : null;
}
