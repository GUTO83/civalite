// Lågpolygonmodeller för enheter och städer. Varje modell är en Group som står på y = 0
// och är ungefär 0,6 hög; placera den på rutans standHeight. Spelarens färg syns på
// foten, kläderna och flaggorna.
import * as THREE from "three";
import { unitLook, settlementLook, peopleLook } from "./looks.js";
import { COLORS, material, tone, PIECE_STENCIL } from "./palette.js";
import { horseModel, HORSE_TOP } from "./resources.js";
import { conformedHex, groundPlate, plateColor, TOWN_R } from "./ground.js";
import { RESOURCES } from "../../shared/resources.js";
import { CIV_UNITS } from "../../shared/civunits.js";

export { PLAYER_COLORS } from "../../shared/game.js";
export const UNIT_TYPES = ["settler", "warrior", "archer", "horseman", "spearman"];

// färger och material i palette.js
const mat = color => Object.assign(material(color, "figure"), PIECE_STENCIL);   // märks så att gränser inte går igenom
const F = COLORS.figure, C = COLORS.city;
// hud och hår: sätts av makeUnit efter civilisationens folkgrupp medan figuren byggs (peopleLook i looks.js); null = figurens vanliga hårfärg
let SKIN = F.skin, HAIR_OF = null;
const WOOD = F.wood, DARK = F.dark, METAL = F.metal, CLOTH = F.cloth;

function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  return m;
}
const cyl = (rt, rb, h, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ico = r => new THREE.IcosahedronGeometry(r, 0);
const cone = (r, h, seg = 6) => new THREE.ConeGeometry(r, h, seg);

// En led: en grupp som vrids kring punkten (x, y, z), så att en arm, ett ben eller ett hjul kan röras
// (motions.js hittar den på namnet). Delarna läggs in med koordinater relativt leden.
function joint(name, x, y, z, ...parts) {
  const j = new THREE.Group();
  j.name = name;
  j.position.set(x, y, z);
  j.add(...parts);
  return j;
}

// En arm från axeln (origo) till handen: axelkula (utelämnas om shoulder är null), överarm, armbåge, underarm och hand.
// elbow: hur långt armbågen ligger från den raka linjen mellan axel och hand, så att armen är lätt böjd (Gustafs val 2026-12-22)
function limb(to, r, shoulder, elbow) {
  const from = new THREE.Vector3(), end = new THREE.Vector3(...to);
  const bend = end.clone().multiplyScalar(0.5).add(new THREE.Vector3(...elbow));
  const bone = (p, q, r0, r1) => {
    const d = q.clone().sub(p), m = part(cyl(r0, r1, d.length(), 6), SKIN, ...p.clone().add(q).multiplyScalar(0.5).toArray());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize());
    return m;
  };
  return [...(shoulder != null ? [part(ico(r), shoulder, 0, 0, 0)] : []),
    bone(from, bend, r * 0.88, r * 0.78), part(ico(r * 0.82), SKIN, ...bend.toArray()), bone(bend, end, r * 0.8, r * 0.66),
    part(ico(r * 0.9), SKIN, ...to)];
}

// Fot i spelarens färg med en ljus kant, så att det syns vems pjäsen är
function base(color) {
  const g = new THREE.Group();
  g.add(part(cyl(0.3, 0.32, 0.05, 12), DARK, 0, 0.025, 0));
  g.add(part(cyl(0.27, 0.27, 0.06, 12), color, 0, 0.04, 0));
  return g;
}

// Flotte i stället för sockeln, för en arbetare på kustvatten (Gustafs önskemål 2026-12-09, flotte 2026-12-10): fem stockar
// sida vid sida, lite olika långa, surrade med två band i spelarens färg. Figuren står kvar på y = 0.07.
function boatBase(color) {
  const g = new THREE.Group();
  const lengths = [0.44, 0.5, 0.52, 0.49, 0.42], offs = [0.01, -0.01, 0, 0.015, -0.005];
  lengths.forEach((len, i) => {
    const x = (i - 2) * 0.082;
    g.add(part(cyl(0.04, 0.04, len, 6), i % 2 ? F.raft : WOOD, x, 0.03, offs[i], Math.PI / 2, 0, 0));   // stock
    g.add(part(cyl(0.032, 0.032, 0.006, 6), F.raftEnd, x, 0.03, offs[i] + len / 2, Math.PI / 2, 0, 0));      // ljus ände
  });
  for (const z of [-0.15, 0.15]) g.add(part(box(0.43, 0.014, 0.035), color, 0, 0.068, z));   // surrning
  return g;
}
// Kanot (Kanotbygge, Gustafs beslut 2026-12-14): en urgröpt stock med öppningen uppåt; stridande enheter sitter i den utan
// underkropp, som på hästen. Gustafs önskemål 2026-12-15: figuren sitter djupare (höftskynket under relingen och vattnet), kanoten
// är bredare så att kroppen ryms, har tjocka kanter (en rund reling ovanpå, insidan i mörkare trä) och rundad för och akter
// (skrovet är en halv ellipsoid).
const CANOE_SEAT = -0.01;   // där bålens botten hamnar (under vattenytan, nere i stocken)
const CANOE_W = 0.16, CANOE_D = 0.11, CANOE_L = 0.42, CANOE_Y = 0.09, CANOE_WALL = 0.022;   // halva bredden, djupet, halva längden
// Kanotens form ur en punkt på enhetsklotet (z = -1..1 längs kanoten): en rak urholkad stock (Gustafs önskemål 2026-12-16) –
// lika bred hela vägen och tvärt avskuren i båda ändar (klotets ändar trycks ihop till plana gavlar vid ±80 %)
const canoeShape = (x, y, z, w, d, l) => {
  const zz = Math.max(-0.8, Math.min(0.8, z)), round = Math.sqrt(Math.max(0.09, 1 - z * z));
  return new THREE.Vector3(w * x / round, CANOE_Y + d * y, l * zz);
};
const CANOE_NARROW = 0.88;   // kanoten lite smalare än ekan
// Ekan i tidiga antiken (Gustafs önskemål 2026-12-16): som kanoten men kortare, spetsig i fören (+z, smalnar fortare och
// reser sig) och tvär i aktern (−z, avskuren vid 70 %)
const ekaShape = (x, y, z, w, d, l) => {
  const zz = Math.max(z, -0.7), taper = zz > 0 ? 1 - zz * zz : Math.sqrt(Math.max(0, 1 - zz * zz));
  return new THREE.Vector3(w * x * taper, CANOE_Y + d * y + (zz > 0 ? 0.045 * zz ** 3 : 0.01 * zz * zz), l * zz);
};
function canoeHull(w, d, l, shape = canoeShape) {
  const geo = new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);   // nedre halvklotet
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k);
    pos.setXYZ(k, ...shape(v.x, v.y, v.z, w, d, l).toArray());
  }
  geo.computeVertexNormals();
  return geo;
}
// Osynligt lock i relingens höjd: skriver bara djup, ritat före det gröna skenet (renderOrder 1 mot 2), så att skenet
// under båten inte lyser upp genom botten. Det som redan är ritat (båten och figuren) påverkas inte.
const LID_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide });
function canoeLid(pts) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, CANOE_Y, 0), ...pts]);
  geo.setIndex(pts.flatMap((_, k) => [0, 1 + k, 1 + (k + 1) % pts.length]));
  const lid = new THREE.Mesh(geo, LID_MAT);
  lid.renderOrder = 1;
  lid.name = "lid";
  return lid;
}
const EKA = { hull: 0x7a5232, inside: 0x5a3b22, rim: 0x8e6442 };   // ekan: kortare och brun
// Insidan i spelarens färg, så att man ser vems båten är (Gustafs önskemål 2026-12-21; förut brun). Ekan lika stor som kanoten
// men med sin egen form (samma dag; förut kortare och bredare, EKA.len 0,33).
function canoeBase(eka = false, color = null) {
  const g = new THREE.Group();
  const shape = eka ? ekaShape : canoeShape, L = CANOE_L, W = CANOE_W * CANOE_NARROW;
  const outer = part(canoeHull(W, CANOE_D, L, shape), eka ? EKA.hull : WOOD);       // skrovet utanpå
  const inner = part(canoeHull(W - CANOE_WALL, CANOE_D - CANOE_WALL, L - CANOE_WALL, shape), color != null ? new THREE.Color(color).multiplyScalar(0.8).getHex() : eka ? EKA.inside : F.raft);   // insidan, mörkare
  inner.material = inner.material.clone(); inner.material.side = THREE.BackSide;
  // relingen: en rund list runt öppningen, så att kanterna blir tjocka
  const pts = [];
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    pts.push(shape(Math.cos(a), 0, Math.sin(a), W - CANOE_WALL / 2, 0, L - CANOE_WALL / 2));
  }
  const rim = part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, CANOE_WALL * 0.62, 6, true), eka ? EKA.rim : F.raftEnd);
  g.add(outer, inner, rim, canoeLid(pts));
  return g;
}
// Fiskebåten på en utvunnen fisk (Gustafs önskemål 2026-12-22): samma eka som stridande enheter har från tidiga antiken, med ett
// buktande snedsegel längs båten, en korg med fångst och ett nät som hänger från relingen ut i vattnet, där flöten håller det
// i en båge. Seglet står diagonalt ut över relingen. Ligger med bredsidan mot kameran, så att segel och nät syns. ruined:
// avbruten på mitten och sjunken, så att bara för och akter sticker upp ur vattnet, med några små vrakdelar som flyter intill.
const FISHING = { sail: 0xf0e4cc, band: 0xcdb98a, net: 0xe6d9b4, float: 0xd9782f, fish: 0xc3d0d6 };
const twoSided = new Map();   // delas mellan båtarna, så att dunklet inte sparar nya material för varje karta
export const bothSides = color => twoSided.get(color) ?? twoSided.set(color, Object.assign(material(color, "figure").clone(), { side: THREE.DoubleSide })).get(color);
// Yta av ett rutnät: at(u, v) ger punkten, u och v från 0 till 1
function sheet(at, nu, nv, color, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
  const pos = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) pos.push(...at(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * k / nv).toArray());
  for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) {
    const q = i * (nv + 1) + k;
    idx.push(q, q + nv + 1, q + 1, q + 1, q + nv + 1, q + nv + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, bothSides(color));
}
const rod = (from, to, r, color) => {
  const d = to.clone().sub(from), m = part(new THREE.CylinderGeometry(r * 0.8, r, d.length(), 6), color);
  m.position.copy(from).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};
export function makeFishingBoat(ruined = false) {
  const g = new THREE.Group(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const addHull = () => {
    const hull = canoeBase(true);
    hull.children[1].material.dispose();
    hull.children[1].material = bothSides(EKA.inside);
    g.add(hull);
    return hull;
  };
  if (ruined) {   // två lutande skrov: resten av vart och ett ligger under vattenytan
    const bow = addHull(), stern = addHull();
    bow.rotation.set(-0.8, 0.15, 0.14, "YXZ"); bow.position.set(0.02, -0.155, 0.06);
    stern.rotation.set(0.75, -0.25, -0.2, "YXZ"); stern.position.set(-0.02, -0.12, -0.06);
    for (const [x, z, ry, w, l, c] of [[-0.2, 0.06, 0.7, 0.034, 0.17, EKA.hull], [-0.27, -0.13, -0.5, 0.028, 0.11, EKA.rim], [0.17, 0.02, 1.9, 0.03, 0.13, EKA.hull]])
      g.add(part(new THREE.BoxGeometry(w, 0.018, l), c, x, 0.008, z, 0.05, ry, 0.08));   // brädor
    g.add(rod(V(-0.34, 0.01, 0.13), V(-0.14, 0.014, 0.2), 0.011, F.wood));   // en bit av masten
    g.add(part(new THREE.IcosahedronGeometry(0.021, 1), FISHING.float, -0.33, 0.012, 0.01));   // ett flöte
  } else {
    addHull();
    g.add(part(new THREE.BoxGeometry(0.2, 0.012, 0.05), EKA.rim, 0, 0.075, -0.13));   // toft
    // mast och ett trekantigt segel: halsen i fören, skotet vid aktern, toppen vid masten
    const swing = p => p.sub(V(0, 0, 0.06)).applyAxisAngle(V(0, 1, 0), 0.6).add(V(0, 0, 0.06));   // seglet vridet kring masten
    const tack = swing(V(0, 0.17, 0.29)), top = swing(V(0, 0.6, 0.02)), clew = swing(V(0, 0.18, -0.27));
    g.add(rod(V(0, 0, 0.06), V(0, 0.56, 0.06), 0.011, F.wood));
    g.add(rod(tack.clone().lerp(top, -0.06), tack.clone().lerp(top, 1.06), 0.009, F.wood));   // rå längs förkanten
    const sail = (u, v) => {   // u: från rån till akterkanten, v: nedifrån och upp
      const p = tack.clone().lerp(clew, u).lerp(top, v);
      p.x += 0.1 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.2)) + 0.012;
      return p;
    };
    g.add(sheet(sail, 10, 4, FISHING.sail, 0, 1, 0, 0.3), sheet(sail, 10, 3, FISHING.band, 0, 1, 0.3, 0.48), sheet(sail, 10, 6, FISHING.sail, 0, 1, 0.48, 1));
    // korg med fångst i fören
    g.add(part(new THREE.CylinderGeometry(0.055, 0.043, 0.07, 8), COLORS.building.hay, 0, 0.07, 0.15));
    for (const [x, z, ry] of [[-0.018, 0.14, 0.4], [0.016, 0.165, 1.5], [0.012, 0.13, 2.5]]) {
      const f = part(new THREE.IcosahedronGeometry(0.026, 0), FISHING.fish, x, 0.112, z, 0, ry, 0);
      f.scale.set(0.55, 0.55, 1.4);
      g.add(f);
    }
    // nätet: u längs relingen, v från relingen ut till flötena; trådarna går på snedden i rutor
    const net = (u, v) => {
      const a = (u - 0.5) * 2.3, r = 0.13 + 0.3 * v;
      return V(-(0.02 + r * Math.cos(a * (0.35 + 0.65 * v))), 0.012 + 0.09 * (1 - v) ** 3, 0.02 + 0.06 * v + (0.1 + 0.24 * v) * Math.sin(a));
    };
    const N = 8, R = 5, S = 3, pos = [], up = V(0, 1, 0);
    for (let k = -R; k < N + R; k++) for (const dir of [1, -1]) for (let i = 0; i < R * S; i++) {
      const u0 = (k + dir * i / S) / N, u1 = (k + dir * (i + 1) / S) / N;
      if (Math.min(u0, u1) < -1e-6 || Math.max(u0, u1) > 1 + 1e-6) continue;
      const p = net(u0, i / S / R), q = net(u1, (i + 1) / S / R), o = q.clone().sub(p).cross(up).setLength(0.0042);
      const [A, B, C, D] = [p.clone().add(o), q.clone().add(o), q.clone().sub(o), p.clone().sub(o)];
      for (const c of [A, B, C, A, C, D]) pos.push(c.x, c.y, c.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, bothSides(FISHING.net)));
    const edge = Array.from({ length: 21 }, (_, i) => net(i / 20, 1));
    g.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 40, 0.007, 5), FISHING.net));
    for (let i = 0; i <= 8; i++) { const p = net(i / 8, 1); g.add(part(new THREE.IcosahedronGeometry(0.021, 1), FISHING.float, p.x, 0.016, p.z)); }
  }
  const out = mergeByMaterial(g);   // en mesh per färg: få ritanrop
  g.traverse(m => m.geometry?.dispose());
  for (const m of out.children) {
    m.userData.ownGeometry = true;   // tas bort med kartan
    if (m.material === bothSides(FISHING.band)) m.name = "band";   // randen: ägarens färg (paintBoat i terrain.js)
  }
  out.scale.setScalar(1.15);   // som de stridande enheternas till havs
  out.rotation.y = 1.15;
  return out;
}
// En stridande enhet i kanoten: sockel, ben och häst döljs och bålen sänks ned i stocken (och tillbaka i land)
function seatInCanoe(model, afloat) {
  const seat = model.userData.seat;
  if (!seat || seat.afloat === afloat) return;
  seat.afloat = afloat;
  const dy = afloat ? CANOE_SEAT - seat.low : seat.low - CANOE_SEAT;
  for (const p of seat.parts) p.position.y += dy;
  model.traverse(o => { if (o.name === "legL" || o.name === "legR" || o.name === "horse") o.visible = !afloat; });
  const lap = model.getObjectByName("lap");
  if (lap) lap.visible = afloat || !!model.getObjectByName("horse");
}
// Byt sockeln mot en båt (afloat = true) eller tillbaka. ms > 0: båten växer fram (eller krymper bort) under så lång tid.
// Arbetare får en flotte, stridande enheter en kanot.
// Ställer en enhet på galärens däck (Gustafs beslut 2026-12-16): 0,72 av sin storlek, utan sockel; framför seglet, mot fören
// (Gustafs önskemål 2026-12-21; förut bakom masten)
// galären 0,99 och sedan 10 % mindre, 0,891, som alla enheter till havs (Gustafs önskemål 2026-12-20); enheten på däck krymper med skeppet
const GALLEY_SCALE = 0.891;
// Storleken på en hel figur: skeppen 1,3 och landenheterna 10 % mindre, 1,17 (Gustafs önskemål 2026-12-22; förut 1,3 för alla)
const SHIP_SIZE = 1.3, LAND_SIZE = 1.17;
export const unitSize = model => (model.userData.naval ? SHIP_SIZE : LAND_SIZE);
const DECK_SCALE = 0.72 / 0.99 * 1.25;   // 25 % större på däck (Gustafs önskemål 2026-12-22)
export function putAboard(ship, unit) {
  const deck = ship.getObjectByName("ship");
  const foot = unit.getObjectByName("base");
  if (!deck) return;
  if (foot) foot.visible = false;
  const k = DECK_SCALE;
  unit.scale.setScalar(k);
  unit.position.set(0, 0.13 - 0.07 * k, 0.27);   // seglet buktar ut till z ≈ 0,12
  unit.rotation.set(0, 0, 0);
  deck.add(unit);
}
export function setAfloat(model, afloat, ms = 0) {
  if (model.userData.naval) return;   // ett skepp flyter redan
  let boat = model.getObjectByName("boat");
  const foot = model.getObjectByName("base");
  if (!foot || !!(boat?.visible) === afloat) return;
  if (!boat) {
    const color = foot.children[1]?.material?.color?.getHex?.() ?? 0xffffff;
    // stridande enheter: kanot i stenåldern, eka från tidiga antiken (Gustafs önskemål 2026-12-16)
    boat = model.userData.seat ? canoeBase(!!model.userData.era && model.userData.era !== "stone", color) : boatBase(color);
    boat.name = "boat";
    boat.visible = false;
    model.add(boat);
  }
  seatInCanoe(model, afloat);
  const show = afloat ? boat : foot, hide = afloat ? foot : boat;
  if (!ms) { show.visible = true; show.scale.setScalar(1); hide.visible = false; return; }
  const t0 = performance.now();
  show.visible = true;
  show.scale.setScalar(0.01);
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 3;
    show.scale.setScalar(Math.max(0.01, e * (1 + 0.15 * Math.sin(k * Math.PI))));   // växer fram med en liten guppning
    hide.scale.setScalar(Math.max(0.01, 1 - e));
    if (k < 1) requestAnimationFrame(step);
    else { hide.visible = false; hide.scale.setScalar(1); show.scale.setScalar(1); }
  };
  requestAnimationFrame(step);
}

// Överkropp med rundade axlar, grunden för alla landenheter (Gustafs önskemål 2026-12-20, efter kopparharnesket). rb, rt: radien
// nedtill och vid axlarna; y0, y1: höjden nedtill och vid halsen.
const TORSO = [[0, 0], [0.3, 0.45], [0.62, 1], [0.8, 0.97], [0.91, 0.82], [1, 0.45]];   // [andel av höjden, andel på väg från rb till rt; efter 0,62 andel av rt]
const torsoProfile = (rb, rt, y0, y1) => TORSO.map(([t, k], i) => new THREE.Vector2(i < 3 ? rb + (rt - rb) * k : rt * k, y0 + (y1 - y0) * t));
function torso(color, rb, rt, y0, y1) {
  const m = part(new THREE.LatheGeometry(torsoProfile(rb, rt, y0, y1), 18), color);
  m.material = Object.assign(material(color, "torso"), PIECE_STENCIL);
  return m;
}
// En rem (w bred) snett runt den rundade överkroppen: från höften (höjden low) till motsatta axeln (high). side: 1 = axeln på +x
function chestStrap(color, w, low, high, side, ...shape) {
  const prof = torsoProfile(...shape), N = 32, pos = [], idx = [];
  const radius = h => {
    const i = Math.max(1, Math.min(prof.length - 1, prof.findIndex(p => p.y >= h))), a = prof[i - 1], b = prof[i];
    return a.x + (b.x - a.x) * Math.max(0, Math.min(1, (h - a.y) / (b.y - a.y)));
  };
  for (let k = 0; k <= N; k++) {
    const a = (k / N) * Math.PI * 2, mid = (low + high) / 2 + side * Math.cos(a) * (high - low) / 2;
    for (const [dy, out] of [[-w / 2, -0.004], [-w / 2, 0.006], [w / 2, 0.006], [w / 2, -0.004]]) {
      const r = radius(mid + dy) + out;
      pos.push(Math.cos(a) * r, mid + dy, Math.sin(a) * r);
    }
  }
  for (let k = 0; k < N; k++) for (let e = 0; e < 3; e++) { const p = k * 4 + e, q = p + 4; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return part(facets(geo), color);
}

// En gubbe: ben, kropp i spelarfärg, huvud. Står på y = 0.07 (ovanpå foten).
function figure(color, { x = 0, z = 0, hat = null } = {}) {
  const g = new THREE.Group();
  g.add(joint("legL", -0.035, 0.21, 0, part(cyl(0.045, 0.05, 0.14, 5), DARK, 0, -0.07, 0)));   // ben, led i höften
  g.add(joint("legR", 0.035, 0.21, 0, part(cyl(0.045, 0.05, 0.14, 5), DARK, 0, -0.07, 0)));
  g.add(torso(color, 0.1, 0.086, 0.2, 0.39));
  g.add(part(ico(0.065), SKIN, 0, 0.43, 0));
  if (hat === "helmet") g.add(part(cone(0.075, 0.08, 6), METAL, 0, 0.49, 0));
  if (hat === "hood") g.add(part(cone(0.08, 0.12, 6), F.hood, 0, 0.5, -0.01));
  if (hat === "cap") g.add(part(cyl(0.07, 0.075, 0.04, 6), CLOTH, 0, 0.48, 0));
  g.position.set(x, 0, z);
  return g;
}

// Grottmänniskan (krigare, med klubba eller flintyxa) med ett vapen i höger hand (handtaget nedtill vid y = 0)
function caveman(color, weapon) {
  const g = new THREE.Group();
  const FUR = F.fur, HAIR = HAIR_OF ?? F.hair;
  g.add(joint("legL", -0.038, 0.21, 0, part(cyl(0.04, 0.046, 0.14, 6), SKIN, 0, -0.07, 0)));   // bara ben, led i höften
  g.add(joint("legR", 0.038, 0.21, 0, part(cyl(0.04, 0.046, 0.14, 6), SKIN, 0, -0.07, 0)));
  g.add(part(cyl(0.085, 0.115, 0.1, 7), FUR, 0, 0.2, 0));                              // pälshöftskynke
  g.add(part(cyl(0.09, 0.09, 0.026, 18), color, 0, 0.255, 0));                        // bälte
  g.add(torso(SKIN, 0.078, 0.103, 0.245, 0.424));                             // bar överkropp
  g.add(chestStrap(color, 0.034, 0.272, 0.402, -1, 0.078, 0.103, 0.245, 0.424));              // rem över bröstet
  // vänster arm: fäst i axeln (överänden inne i bålen) och hänger lite utåt, med en hand
  g.add(joint("armL", -0.088, 0.392, 0,                                                // led i axeln
    ...limb([-0.034, -0.142, 0.03], 0.03, SKIN, [-0.014, 0, -0.02])));
  g.add(part(ico(0.068), SKIN, 0, 0.465, 0));                                          // huvud
  const hair = part(ico(0.078), HAIR, 0, 0.49, -0.018);                                // rufsigt hår
  hair.scale.set(1.05, 0.85, 1);
  g.add(hair);
  g.add(part(cone(0.05, 0.085, 6), HAIR, 0, 0.405, 0.04, Math.PI, 0, 0));               // skägg
  // vapnet (klubba eller yxa) i handen
  const club = weapon;
  club.position.set(0.168 - 0.097, 0.252 - 0.402, 0.034 - 0.028);
  club.rotation.z = -0.32;
  // höger arm med knytnäven och klubban, led i högra axeln
  g.add(joint("armR", 0.097, 0.402, 0.028,
    ...limb([0.083, -0.112, 0.006], 0.032, null, [0.008, -0.008, -0.025]),
    club));
  return [g];
}

// Klubban: tjock knölig ände uppe, smalt handtag i handen
function clubWeapon() {
  const club = new THREE.Group();
  club.add(part(cyl(0.046, 0.018, 0.32, 6), WOOD, 0, 0.16, 0));
  club.add(part(ico(0.05), WOOD, 0, 0.32, 0));
  club.add(part(ico(0.022), F.clubKnots, 0.04, 0.27, 0.02));
  club.add(part(ico(0.02), F.clubKnots, -0.035, 0.24, -0.02));
  club.add(part(ico(0.02), F.clubKnots, 0.01, 0.3, -0.045));
  return club;
}
// Flintyxan: en klassisk stenyxa (Gustafs beslut 2026-12-04) – rakt träskaft och ett stort, platt stenblad
// som är smalt vid skaftet och vidgar sig till en bred, böjd egg; surrat fast med läderremmar i kors
const AXE_BLADE = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.02, -0.035);
  s.lineTo(0.09, -0.085);                                     // nedre kanten vidgar sig
  s.quadraticCurveTo(0.165, 0, 0.09, 0.085);                  // bred, böjd egg
  s.lineTo(-0.02, 0.035);                                     // övre kanten
  s.quadraticCurveTo(-0.045, 0, -0.02, -0.035);               // nacken bakom skaftet
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -0.011);
  return g;
})();
function axeWeapon() {
  const axe = new THREE.Group();
  axe.add(part(cyl(0.021, 0.018, 0.4, 6), WOOD, 0, 0.2, 0));                     // skaft
  // bladet och remmarna vridna kring skaftet så att eggen pekar framåt (+z; Gustafs beslut 2026-12-05)
  const head = new THREE.Group();
  head.add(part(AXE_BLADE, F.flint, 0.012, 0.33, 0));                              // bladet, platt
  head.add(part(box(0.05, 0.016, 0.034), F.lashing, 0.004, 0.36, 0, 0, 0, 0.5));   // remmar i kors över bladet
  head.add(part(box(0.05, 0.016, 0.034), F.lashing, 0.004, 0.3, 0, 0, 0, -0.5));
  head.rotation.y = -Math.PI / 2;
  axe.add(head);
  axe.add(part(cyl(0.025, 0.021, 0.03, 6), WOOD, 0, 0.405, 0));                    // skaftets topp
  return axe;
}

// Galär (Gustafs önskemål 2026-12-16, förebild en lågpolygon-galär): ett loftat skrov med raka, lite utåtlutande sidor och
// platt botten (+z = fören), som reser sig i höga uppsvepta ändar (aktern högst); två mörka bordläggningslister, en
// balustrad längs relingen, en rad årportar med fjorton åror per sida, bronsramm vid vattenlinjen i fören, mast med rå, stag
// och ett buktande segel med lodräta ränder i ägarens färg och en vimpel i ägarens färg i masttoppen. Origo på vattenytan.
const GAL = { W: 0.15, L: 0.62 };
const galW = t => GAL.W * (1 - Math.abs(t) ** 2.6) + 0.005;                              // halva bredden; t = -1 akter … 1 för
const galTop = t => 0.14 + (t > 0 ? 0.24 * t ** 7 : 0.32 * (-t) ** 6);                   // relingen; höga ändar
const galBottom = t => -0.04 + (t > 0 ? 0.03 * t ** 4 : 0.12 * (-t) ** 3);               // kölen reser sig i aktern
const GAL_SECTION = [[-1, 1], [-1, 0.6], [-0.8, 0.18], [-0.4, 0], [0.4, 0], [0.8, 0.18], [1, 0.6], [1, 1]];   // tvärsnitt [x, höjd]
const galPoint = (t, xf, hf) => new THREE.Vector3(galW(t) * xf, galBottom(t) + (galTop(t) - galBottom(t)) * hf, GAL.L * t);
function galleyHullGeo() {
  const NZ = 40, S = GAL_SECTION.length, pos = [], idx = [];
  for (let i = 0; i <= NZ; i++) {
    const t = -1 + (2 * i) / NZ;
    for (const [xf, hf] of GAL_SECTION) pos.push(...galPoint(t, xf, hf).toArray());
  }
  for (let i = 0; i < NZ; i++) for (let k = 0; k < S - 1; k++) {
    const a = i * S + k, b = a + 1, c = a + S, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
// En list längs skrovsidan i höjden hf (0 = kölen, 1 = relingen), från t0 till t1
function galStrake(sx, hf, t0, t1, r, color) {
  const pts = [];
  for (let i = 0; i <= 30; i++) { const t = t0 + ((t1 - t0) * i) / 30, p = galPoint(t, sx, hf); p.x += sx * 0.004; pts.push(p); }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r, 5), mat(color));
}
// Slår ihop en grupps delar till en mesh per färg och sida (färre ritanrop: galären går från ~170 till ~9).
// Delarnas lägen bakas in i geometrin; bara position och normal behålls.
function mergeByMaterial(g) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), groups = new Map();
  g.traverse(o => {
    if (!o.isMesh) return;
    const key = `${o.material.color.getHex()}|${o.material.side}`;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    (groups.get(key) ?? groups.set(key, { mat: o.material, geos: [] }).get(key)).geos.push(geo);
  });
  const out = new THREE.Group();
  for (const { mat: m, geos } of groups.values()) {
    const n = geos.reduce((s, x) => s + x.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let at = 0;
    for (const x of geos) { pos.set(x.attributes.position.array, at * 3); nor.set(x.attributes.normal.array, at * 3); at += x.attributes.position.count; x.dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    out.add(mesh);
  }
  return out;
}
export function makeGalley(color) {
  return mergeByMaterial(galleyParts(color));
}
function galleyParts(color) {
  const g = new THREE.Group();
  const HULL = 0x9a6634, STRAKE = 0x6e4422, DECK = 0xb3824e, OAR = 0xa8743f, SAIL = 0xf0e4cc, ROPE = 0x6b5236, PORT = 0x3a2614;
  const hull = new THREE.Mesh(galleyHullGeo(), mat(HULL));
  hull.material = hull.material.clone(); hull.material.side = THREE.DoubleSide; hull.castShadow = true;
  g.add(hull);
  // däck mellan ändarna, strax under relingen
  const deck = new THREE.Shape(), D0 = -0.78, D1 = 0.8;
  for (let i = 0; i <= 24; i++) { const t = D0 + ((D1 - D0) * i) / 24; (i ? deck.lineTo : deck.moveTo).call(deck, galW(t) * 0.98, GAL.L * t); }
  for (let i = 24; i >= 0; i--) { const t = D0 + ((D1 - D0) * i) / 24; deck.lineTo(-galW(t) * 0.98, GAL.L * t); }
  const deckMesh = part(new THREE.ShapeGeometry(deck), DECK, 0, 0.13, 0, Math.PI / 2, 0, 0);
  deckMesh.material = deckMesh.material.clone(); deckMesh.material.side = THREE.DoubleSide;
  g.add(deckMesh);
  for (const sx of [-1, 1]) {
    g.add(galStrake(sx, 0.62, -0.97, 0.98, 0.008, STRAKE));                                     // bordläggningslister
    g.add(galStrake(sx, 0.9, -0.95, 0.97, 0.007, STRAKE));
    // balustrad: stolpar och överliggare längs relingen
    for (let i = 0; i <= 26; i++) {
      const t = -0.72 + (1.48 * i) / 26, p = galPoint(t, sx, 1);
      g.add(part(box(0.008, 0.036, 0.008), STRAKE, p.x, p.y + 0.018, p.z));
    }
    const rail = [];
    for (let i = 0; i <= 20; i++) { const t = -0.74 + (1.52 * i) / 20, p = galPoint(t, sx, 1); rail.push(new THREE.Vector3(p.x, p.y + 0.036, p.z)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 40, 0.006, 4), mat(STRAKE)));
    // årportar och åror (bakåtlutade, bladen i vattnet)
    for (let k = 0; k < 14; k++) {
      const t = 0.62 - k * 0.093, p = galPoint(t, sx, 0.5);
      g.add(part(box(0.006, 0.022, 0.03), PORT, p.x + sx * 0.002, p.y, p.z));
      const oar = new THREE.Group();
      oar.add(part(cyl(0.005, 0.005, 0.27, 4), OAR, 0, -0.135, 0));
      oar.add(part(box(0.007, 0.06, 0.022), OAR, 0, -0.28, 0));
      oar.position.copy(p);
      oar.rotation.set(-0.5, 0, sx * 1.2);
      g.add(oar);
    }
  }
  // rammen i fören vid vattenlinjen, fäst i stäven
  g.add(part(cone(0.026, 0.13, 6), BRONZE, 0, 0.0, GAL.L + 0.04, Math.PI / 2, 0, 0));
  // mast, rå, segel med lodräta ränder, vimpel och stag
  const mz = 0.02, mastTop = 0.86;
  g.add(part(cyl(0.013, 0.016, mastTop - 0.13, 6), STRAKE, 0, (mastTop + 0.13) / 2, mz));
  g.add(part(cyl(0.008, 0.008, 0.66, 5), STRAKE, 0, mastTop - 0.08, mz + 0.016, 0, 0, Math.PI / 2));
  const stripes = 9, sw = 0.62, sh = 0.4, sTop = mastTop - 0.09;
  for (let k = 0; k < stripes; k++) {
    const w = sw / stripes, geo = new THREE.PlaneGeometry(w, sh, 1, 6), p = geo.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const x = -sw / 2 + w * k + w / 2 + p.getX(v), y = sTop - sh / 2 + p.getY(v);
      const belly = 0.07 * (1 - (2 * x / sw) ** 2) * Math.sin(Math.PI * (sTop - y) / sh * 0.9 + 0.15);
      p.setXYZ(v, x, y, mz + 0.026 + belly);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat(k % 2 ? color : SAIL));
    m.material = m.material.clone(); m.material.side = THREE.DoubleSide; m.castShadow = true;
    g.add(m);
  }
  const pennant = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.16, -0.02), new THREE.Vector2(0.11, -0.035), new THREE.Vector2(0.15, -0.06), new THREE.Vector2(0, -0.055)]);
  const pen = part(new THREE.ShapeGeometry(pennant), color, 0.01, mastTop + 0.07, mz, 0, Math.PI / 2, 0);
  pen.material = pen.material.clone(); pen.material.side = THREE.DoubleSide;
  g.add(pen, part(cyl(0.006, 0.006, 0.08, 4), STRAKE, 0, mastTop + 0.04, mz));
  const stay = (from, to) => {
    const len = from.distanceTo(to), m = part(cyl(0.0025, 0.0025, len, 3), ROPE, 0, 0, 0);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    g.add(m);
  };
  const top = new THREE.Vector3(0, mastTop, mz);
  stay(top, galPoint(0.92, 0, 1)); stay(top, galPoint(-0.9, 0, 1));
  for (const sx of [-1, 1]) { stay(new THREE.Vector3(sx * 0.3, mastTop - 0.08, mz + 0.016), galPoint(-0.55, sx, 1)); stay(new THREE.Vector3(sx * 0.29, sTop - sh, mz + 0.03), galPoint(0.35, sx, 1)); }
  return g;
}

// Hamn (Gustafs beslut 2026-12-16): en kaj av trä längs kanten mot land (+z, mot land; spelvyn vrider den), ett litet
// sjöbod-hus på kajen, och en brygga på pålar från kajen ut mot rutans mitt med en pollare och en flagga i ägarens färg.
// Origo på vattenytan i rutans mitt; kanten mot land ligger vid z = 0,866 (Gustafs önskemål 2026-12-16: kaj och hus).
export function makeHarbor(color) {
  const g = new THREE.Group();
  const PLANK = 0x8a6440, PLANK2 = 0x93704a, POST = 0x5e4128, STONE = 0x8d8a82;
  // kajen: stenskoning mot vattnet och ett däck av stenhällar i landets höjd, längs hela kanten (stenfärgad som stenmuren,
  // Gustafs önskemål 2026-12-18; förut trädäck). Bryggan ut mot mitten är fortfarande av trä.
  const SLAB = 0xaaa39a, SLAB2 = 0xa0998f;
  g.add(part(box(0.98, 0.07, 0.2), STONE, 0, 0.025, 0.77));
  for (let k = 0; k < 9; k++) g.add(part(box(0.105, 0.016, 0.2), k % 2 ? SLAB : SLAB2, -0.44 + k * 0.11, 0.068, 0.77));
  for (const x of [-0.45, -0.15, 0.15, 0.45]) g.add(part(cyl(0.016, 0.018, 0.05, 6), POST, x, 0.09, 0.68));   // pollare längs kajkanten
  // sjöboden på kajen: väggar av plank, sadeltak, dörr mot bryggan
  const house = new THREE.Group();
  house.add(part(box(0.2, 0.12, 0.14), 0xa07a52, 0, 0.136, 0));
  const roof = new THREE.Shape([new THREE.Vector2(-0.12, 0), new THREE.Vector2(0.12, 0), new THREE.Vector2(0, 0.075)]);
  house.add(part(new THREE.ExtrudeGeometry(roof, { depth: 0.17, bevelEnabled: false }).translate(0, 0, -0.085), 0x6b4a30, 0, 0.196, 0, 0, Math.PI / 2, 0));
  house.add(part(box(0.045, 0.075, 0.01), DARK, 0, 0.115, -0.071));
  house.position.set(0.28, 0, 0.79);
  g.add(house);
  // bryggan från kajen ut mot mitten
  for (let k = 0; k < 6; k++) g.add(part(box(0.24, 0.018, 0.075), k % 2 ? PLANK : PLANK2, -0.12, 0.05, 0.63 - k * 0.08));
  for (const x of [-0.23, -0.01]) for (const z of [0.6, 0.4, 0.24]) g.add(part(cyl(0.017, 0.019, 0.12, 6), POST, x, 0.0, z));
  g.add(part(box(0.27, 0.02, 0.04), POST, -0.12, 0.068, 0.22));                            // tvärslå längst ut
  g.add(part(cyl(0.017, 0.021, 0.05, 6), POST, -0.03, 0.085, 0.27));                       // pollare
  g.add(part(cyl(0.007, 0.007, 0.22, 4), POST, -0.22, 0.16, 0.27));                         // flaggstång
  g.add(part(box(0.005, 0.05, 0.08), color, -0.22, 0.24, 0.31));                            // flagga i ägarens färg
  return g;
}

// Förstörd hamn (Gustafs önskemål 2026-12-20), som den förstörda bron: kajens ändar står kvar men mitten har rasat ned i vattnet, av
// sjöboden återstår svedda väggar och fallna takbjälkar, och bryggan är av – en stump lutar ned i vattnet, pålarna står snett och
// plankor flyter omkring. Ingen flagga. Samma origo och mått som makeHarbor.
export function makeHarborWreck() {
  const g = new THREE.Group();
  const PLANK = 0x7a5a3c, PLANK2 = 0x84633f, POST = 0x4e3826, STONE = 0x85827a, SLAB = 0x9d968d, SLAB2 = 0x938c82, CHAR = 0x33291f, EMBER = 0x4a382a;
  // kajen: två stumpar, och i gapet block på sned under och vid ytan
  g.add(part(box(0.3, 0.07, 0.2), STONE, -0.34, 0.025, 0.77), part(box(0.36, 0.07, 0.2), STONE, 0.31, 0.025, 0.77));
  for (const [k, dy, rx, rz] of [[0, 0, 0, 0], [1, 0, 0, 0.03], [2, -0.006, 0.05, -0.1], [6, -0.004, -0.04, 0.12], [7, 0, 0, 0], [8, 0, 0.03, -0.03]])
    g.add(part(box(0.105, 0.016, 0.2), k % 2 ? SLAB : SLAB2, -0.44 + k * 0.11, 0.068 + dy, 0.77, rx, 0, rz));
  for (const [x, y, z, s, a, b] of [[-0.13, 0.0, 0.76, 0.09, 0.4, 0.5], [-0.03, 0.012, 0.81, 0.1, -0.3, 0.9], [0.07, -0.004, 0.74, 0.085, 0.6, -0.5], [-0.07, -0.004, 0.64, 0.07, 0.8, 0.3],
    [0.04, -0.006, 0.6, 0.055, -0.5, 1.1], [0.2, -0.004, 0.6, 0.05, 0.3, 0.7]]) g.add(part(box(s, s * 0.6, s * 0.8), STONE, x, y, z, a, b, a * 0.6));
  for (const [x, rz] of [[-0.45, 0.1], [0.45, -0.35]]) g.add(part(cyl(0.016, 0.018, 0.05, 6), POST, x, 0.09, 0.68, 0, 0, rz));
  // sjöboden: svedda väggrester och fallna bjälkar
  const house = new THREE.Group();
  house.add(part(box(0.2, 0.1, 0.018), CHAR, 0, 0.12, 0.06), part(box(0.018, 0.13, 0.13), EMBER, 0.09, 0.135, 0, 0, 0, -0.06), part(box(0.018, 0.05, 0.11), CHAR, -0.09, 0.1, 0.01));
  for (const [x, y, z, len, ry, rz] of [[0, 0.13, 0.01, 0.24, 0.5, 0.45], [-0.02, 0.1, -0.03, 0.2, -0.4, 0.16], [0.03, 0.15, 0.03, 0.2, 1.2, -0.5]])
    house.add(part(box(len, 0.018, 0.02), CHAR, x, y, z, 0, ry, rz));
  house.add(part(box(0.11, 0.012, 0.09), 0x5a3f2a, -0.05, 0.094, -0.05, 0.2, 0.5, 0.1));       // en bit av taket
  house.position.set(0.28, 0, 0.79);
  g.add(house);
  // bryggan: en stump som lutar ned i vattnet, sneda pålar och avbrutna stolpar
  for (const [k, y, rx, rz] of [[0, 0.046, 0.12, 0], [1, 0.032, 0.22, 0.08], [2, 0.01, 0.34, -0.14]])
    g.add(part(box(k === 2 ? 0.17 : 0.24, 0.018, 0.072), k % 2 ? PLANK : PLANK2, k === 2 ? -0.16 : -0.12, y, 0.63 - k * 0.08, -rx, 0, rz));
  for (const [x, z, h, rx, rz] of [[-0.23, 0.6, 0.12, 0, 0.06], [-0.01, 0.6, 0.11, 0, -0.1], [-0.24, 0.4, 0.13, -0.25, 0.2], [0.0, 0.39, 0.08, 0.1, -0.35], [-0.21, 0.23, 0.1, -0.2, 0.3], [-0.03, 0.25, 0.14, 0.2, -0.16]])
    g.add(part(cyl(0.015, 0.019, h, 6), z < 0.3 ? CHAR : POST, x, 0.01 + h * 0.2, z, rx, 0, rz));
  // plankor som flyter i vattnet
  for (const [x, z, ry, len, c] of [[0.16, 0.36, 0.7, 0.22, PLANK], [-0.4, 0.34, -0.5, 0.2, PLANK2], [-0.1, 0.08, 1.4, 0.24, PLANK], [0.3, 0.1, -0.2, 0.16, CHAR], [-0.34, 0.02, 0.4, 0.14, PLANK], [0.1, 0.2, -1.0, 0.13, PLANK2]])
    g.add(part(box(len, 0.014, 0.05), c, x, 0.008, z, 0.05, ry, 0.04));
  return g;
}

// Krigare i tidiga antiken (Gustafs önskemål 2026-12-15): vit tunika, läderbälte, sandalben, kort hår, kort
// bronssvärd i höger hand och en rund brun sköld (bronsbuckla och kant) på vänster arm. Samma leder som grottmänniskan.
const TUNIC = 0xf7f4ec;   // vita tunikor, inte spelarfärg (Gustafs önskemål 2026-12-18); sockeln visar ägaren
const BRONZE = 0xb48a4a, LEATHER = 0x6b4a2e, HAIR_DARK = 0x3b2a1e, SHIELD_BROWN = 0x7a5232;
// kopparvapen (Gustafs beslut 2026-12-17): polerad koppar på harnesk, hjälm, sköld, svärd och spjutspets. Ytan speglar en ljus himmel och
// solen (`shine` i palette.js), så att den glimmar när man vrider kameran (Gustafs önskemål 2026-12-20)
// kopparresursens färgton i polerad metall, som tackorna; 30 % mörkare sedan 2026-12-22 (Gustafs val; förut 0xcd7f32) (Gustafs önskemål 2026-12-21; förut gyllene brons 0xc99a3e och
// orangeröd 0xe8904f)
const COPPER = 0x905923, COPPER_RIM = 0x9a6639, COPPER_BLADE = 0xa1734d;
const cpart = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color = COPPER) => {
  const m = part(geo, color, x, y, z, rx, ry, rz);
  m.material = Object.assign(material(color, "shine"), PIECE_STENCIL);
  return m;
};
// slipade, plana fasetter (klinga och spets): ytan är annars mjuk
const facets = geo => { const g = geo.toNonIndexed(); g.computeVertexNormals(); return g; };
// Klingan (0,24 lång med spetsen, från y = 0): fyra slipade sidor. Ljuset räknas som om sidorna vore lätt välvda på längden, så att
// en ljus glimt löper längs klingan när man vrider kameran i stället för att hela sidan får en enda ton.
let blade = null;
function bladeGeo() {
  if (blade) return blade;
  const profile = [[1, 0], [1, 0.04], [1, 0.08], [1, 0.12], [1, 0.16], [0.96, 0.19], [0.02, 0.24]].map(([r, y]) => new THREE.Vector2(r, y));
  blade = facets(new THREE.LatheGeometry(profile, 4).scale(0.02, 1, 0.009));
  const pos = blade.attributes.position, nor = blade.attributes.normal, n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(nor, i);
    n.y += (pos.getY(i) - 0.1) * 7;
    nor.setXYZ(i, ...n.normalize().toArray());
  }
  return blade;
}
function swordWeapon(copper = false) {
  const sw = new THREE.Group();
  sw.scale.setScalar(1.3);   // lite större (Gustafs önskemål 2026-12-17)
  sw.add(part(cyl(0.011, 0.011, 0.05, 5), LEATHER, 0, 0.025, 0));                    // fäste
  sw.add(part(ico(0.016), BRONZE, 0, 0.002, 0));                                     // knapp
  sw.add((copper ? cpart(box(0.075, 0.014, 0.02), 0, 0.056, 0) : part(box(0.075, 0.014, 0.02), BRONZE, 0, 0.056, 0)));                        // parerstång
  if (copper) {   // slipad klinga med en ås längs mitten, lite bredare: minst en sida fångar alltid ljus
    sw.add(cpart(bladeGeo(), 0, 0.063, 0, 0, 0, 0, COPPER_BLADE));
    return sw;
  }
  sw.add(part(box(0.026, 0.19, 0.008), BRONZE, 0, 0.158, 0));                        // klinga
  sw.add(part(cone(0.013, 0.04, 4), BRONZE, 0, 0.273, 0, 0, Math.PI / 4, 0));         // spets
  return sw;
}
function spearWeapon(copper = false) {
  const sp = new THREE.Group();
  sp.add(part(cyl(0.011, 0.011, 0.62, 6), WOOD, 0, 0.2, 0));                         // långt brunt skaft (håll nedtill)
  sp.add((copper ? cpart(facets(cone(0.026, 0.085, 4)), 0, 0.552, 0, 0, Math.PI / 4, 0) : part(cone(0.022, 0.07, 4), BRONZE, 0, 0.545, 0, 0, Math.PI / 4, 0)));         // spjutspets
  sp.add((copper ? cpart(cyl(0.014, 0.014, 0.02, 6), 0, 0.505, 0) : part(cyl(0.014, 0.014, 0.02, 6), BRONZE, 0, 0.505, 0)));                      // hylsa
  return sp;
}
function swordsman(color, weapon = null, copper = false) {
  const g = new THREE.Group();
  if (copper) {
    // bröstharnesk över tunikans överdel och en rundad hjälm med kant och nackskydd
    const chest = [[0.09, 0.303], [0.093, 0.325], [0.102, 0.36], [0.106, 0.39], [0.1, 0.415], [0.082, 0.432], [0.045, 0.441]];   // [radie, höjd], välvt
    g.add(cpart(new THREE.LatheGeometry(chest.map(([r, y]) => new THREE.Vector2(r, y)), 20)));
    const helm = cpart(new THREE.SphereGeometry(0.076, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.5, -0.004);
    g.add(helm, cpart(cyl(0.083, 0.083, 0.012, 16), 0, 0.5, -0.004, 0, 0, 0, COPPER_RIM), cpart(box(0.1, 0.05, 0.014), 0, 0.475, -0.07));
  }
  g.add(joint("legL", -0.036, 0.21, 0, part(cyl(0.036, 0.04, 0.14, 6), SKIN, 0, -0.07, 0),
    part(box(0.05, 0.02, 0.075), LEATHER, 0, -0.135, 0.01)));                         // ben med sandal
  g.add(joint("legR", 0.036, 0.21, 0, part(cyl(0.036, 0.04, 0.14, 6), SKIN, 0, -0.07, 0),
    part(box(0.05, 0.02, 0.075), LEATHER, 0, -0.135, 0.01)));
  g.add(part(cyl(0.085, 0.115, 0.13, 8), TUNIC, 0, 0.215, 0));                       // tunikans kjol
  g.add(part(cyl(0.093, 0.093, 0.024, 18), LEATHER, 0, 0.28, 0));                        // bälte
  // tunikans överdel; under harnesket lägre, annars låg ovansidorna på samma höjd och flimrade (rättat 2026-12-20)
  g.add(copper ? part(cyl(0.092, 0.084, 0.12, 8), TUNIC, 0, 0.345, 0) : torso(TUNIC, 0.084, 0.102, 0.285, 0.442));
  g.add(part(cyl(0.035, 0.04, 0.03, 6), SKIN, 0, 0.44, 0));                           // hals
  g.add(part(ico(0.066), SKIN, 0, 0.485, 0));                                         // huvud
  const hair = part(ico(0.07), HAIR_OF ?? HAIR_DARK, 0, 0.505, -0.012);                          // kort hår
  hair.scale.set(1, 0.72, 1);
  if (copper) { hair.scale.set(0.9, 0.6, 0.9); hair.position.set(0, 0.49, -0.006); }   // ryms under hjälmen
  g.add(hair);
  // sköld på vänster arm, vänd utåt och lite framåt
  const shield = new THREE.Group();
  // brun, inte spelarfärg (Gustafs önskemål 2026-12-17); med kopparvapen större och i koppar
  shield.add(copper ? cpart(new THREE.SphereGeometry(0.134, 20, 6, 0, Math.PI * 2, 0, 0.64), 0, -0.1, 0) : part(cyl(0.08, 0.08, 0.016, 14), SHIELD_BROWN, 0, 0, 0));
  if (copper) { shield.scale.setScalar(1.25); shield.add(part(cyl(0.079, 0.079, 0.01, 14), SHIELD_BROWN, 0, -0.002, 0)); }   // välvd framsida, trä bakom
  shield.add(copper ? cpart(new THREE.TorusGeometry(0.08, 0.009, 8, 24), 0, 0, 0, Math.PI / 2, 0, 0, COPPER_RIM) : part(new THREE.TorusGeometry(0.08, 0.009, 4, 16), BRONZE, 0, 0, 0, Math.PI / 2, 0, 0));   // kant
  shield.add(copper ? cpart(new THREE.SphereGeometry(0.024, 12, 8), 0, 0.032, 0, 0, 0, 0, COPPER_RIM) : part(ico(0.026), BRONZE, 0, 0.012, 0));                                   // buckla
  shield.rotation.set(0, 0, Math.PI / 2);
  shield.rotation.y = 0;   // rakt ut åt sidan (Gustafs önskemål 2026-12-15)
  shield.position.set(-0.052, -0.13, 0.02);
  g.add(joint("armL", -0.092, 0.405, 0,
    ...limb([-0.03, -0.14, 0.03], 0.03, TUNIC, [-0.005, 0, -0.022]),
    shield));
  const sword = weapon ?? swordWeapon(copper);
  sword.position.set(0.168 - 0.097, 0.252 - 0.402, 0.034 - 0.028);
  // spjutet nästan rakt upp; svärdet lutat lätt framåt med eggen framåt, så att de skiljer sig tydligt (Gustafs önskemål 2026-12-19)
  if (weapon) sword.rotation.z = -0.08;
  else sword.rotation.set(0.6, Math.PI / 2, -0.12, "ZXY");
  g.add(joint("armR", 0.097, 0.405, 0.028,
    ...limb([0.083, -0.112, 0.006], 0.031, TUNIC, [0.008, -0.008, -0.025]),
    sword));
  return [g];
}

// Hopliten, Greklands spjutman med kopparvapen (Gustafs val 2026-12-25 efter provbild): korintisk hjälm som täcker ansiktet, röd tagelkam
// framifrån och bak, harnesk, läderflikar, benskydd och en större kopparsköld med ett rött lambda. Samma leder som spjutmannen (motions.js).
const HOPLITE_RED = 0xa8281f, HOPLITE_DARK = 0x26211d, HELM_Y = 0.5, HELM_Z = -0.004;
// Ett målat band på den välvda skölden från p till q ([upp, åt sidan] från mitten), w brett; följer kopparskivans yta
function shieldStripe(p, q, w, color, N = 8) {
  const pos = [], idx = [], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
  for (let i = 0; i <= N; i++) for (const s of [-1, 1]) {
    const x = p[0] + dx * i / N - dz / l * w / 2 * s, z = p[1] + dz * i / N + dx / l * w / 2 * s;
    pos.push(x, Math.sqrt(0.134 ** 2 - x * x - z * z) - 0.097, z);
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return part(geo, color);
}
// En båge över hjälmen från pannan till nacken: ri och ro är inre och yttre radien, w bredden
function crestArc(ri, ro, w, from = 25, to = 205, N = 14) {
  const sh = new THREE.Shape(), at = (r, k) => { const a = (from + (to - from) * k / N) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
  sh.moveTo(...at(ro, 0));
  for (let k = 1; k <= N; k++) sh.lineTo(...at(ro, k));
  for (let k = N; k >= 0; k--) sh.lineTo(...at(ri, k));
  return new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2);
}
function hoplite() {
  const g = new THREE.Group(), still = new THREE.Group();   // still: allt utom lederna, sammanslaget till en del per färg
  const lathe = (pts, open = 0) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 24, open, Math.PI * 2 - open * 2);
  still.add(cpart(lathe([[0.09, 0.285], [0.093, 0.325], [0.102, 0.36], [0.106, 0.39], [0.1, 0.415], [0.082, 0.432], [0.045, 0.441]])),   // harnesk
    part(cyl(0.085, 0.115, 0.13, 8), TUNIC, 0, 0.215, 0), part(cyl(0.097, 0.097, 0.022, 18), LEATHER, 0, 0.288, 0),                      // kjol och bälte
    part(cyl(0.035, 0.04, 0.03, 6), SKIN, 0, 0.44, 0));
  for (let i = 0; i < 12; i++) {   // läderflikar runt midjan
    const a = i / 6 * Math.PI, f = part(box(0.036, 0.075, 0.008), LEATHER, Math.sin(a) * 0.103, 0.245, Math.cos(a) * 0.103);
    f.rotation.set(-0.2, a, 0, "YXZ");
    still.add(f);
  }
  // hjälmen: kalott, öppning för ögonen, kindskydd med en springa och näsben; mörkt innanför i stället för ett ansikte
  still.add(part(ico(0.069), HOPLITE_DARK, 0, 0.478, HELM_Z), cpart(new THREE.SphereGeometry(0.076, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, HELM_Y, HELM_Z),
    cpart(lathe([[0.0755, 0.476], [0.076, 0.501]], 0.72), 0, 0, HELM_Z), cpart(lathe([[0.083, 0.415], [0.077, 0.44], [0.0755, 0.477]], 0.2), 0, 0, HELM_Z),
    cpart(box(0.013, 0.05, 0.008), 0, 0.478, 0.072, 0, 0, 0, COPPER_RIM),
    cpart(crestArc(0.066, 0.09, 0.016), 0, HELM_Y, HELM_Z, 0, 0, 0, COPPER_RIM), part(crestArc(0.088, 0.132, 0.026), HOPLITE_RED, 0, HELM_Y, HELM_Z));
  g.add(mergeByMaterial(still));
  for (const [name, x] of [["legL", -0.036], ["legR", 0.036]])
    g.add(joint(name, x, 0.21, 0, part(cyl(0.036, 0.04, 0.14, 6), SKIN, 0, -0.07, 0), part(box(0.05, 0.02, 0.075), LEATHER, 0, -0.135, 0.01),
      cpart(cyl(0.046, 0.041, 0.075, 10), 0, -0.088, 0.002), cpart(new THREE.SphereGeometry(0.02, 8, 6), 0, -0.05, 0.036, 0, 0, 0, COPPER_RIM)));   // benskydd
  const shield = new THREE.Group();
  shield.add(cpart(new THREE.SphereGeometry(0.134, 28, 6, 0, Math.PI * 2, 0, 0.64), 0, -0.1, 0), part(cyl(0.079, 0.079, 0.01, 18), SHIELD_BROWN, 0, -0.002, 0),
    cpart(new THREE.TorusGeometry(0.08, 0.008, 8, 28), 0, 0, 0, Math.PI / 2, 0, 0, COPPER_RIM),
    ...[1, -1].map(s => shieldStripe([0.056, 0], [-0.05, 0.04 * s], 0.018, HOPLITE_RED)));   // lambda
  shield.scale.setScalar(1.5);
  shield.rotation.z = Math.PI / 2;
  shield.position.set(-0.056, -0.13, 0.025);
  g.add(joint("armL", -0.092, 0.405, 0, ...limb([-0.03, -0.14, 0.03], 0.03, TUNIC, [-0.005, 0, -0.022]), shield));
  const spear = spearWeapon(true);
  spear.position.set(0.071, -0.15, 0.006);
  spear.rotation.z = -0.08;
  g.add(joint("armR", 0.097, 0.405, 0.028, ...limb([0.083, -0.112, 0.006], 0.031, TUNIC, [0.008, -0.008, -0.025]), spear));
  return [g];
}

// Bågskytt i tidiga antiken (Gustafs önskemål 2026-12-15): kortare vit tunika, läderbälte, sandaler, pannband, en
// sammansatt båge med svängda ändar och ett koger med fjädrade pilar på ryggen. Samma led för bågen som förut (bow).
function ancientArcher(color) {
  const g = new THREE.Group();
  g.add(joint("legL", -0.036, 0.21, 0, part(cyl(0.036, 0.04, 0.14, 6), SKIN, 0, -0.07, 0),
    part(box(0.05, 0.02, 0.075), LEATHER, 0, -0.135, 0.01)));
  g.add(joint("legR", 0.036, 0.21, 0, part(cyl(0.036, 0.04, 0.14, 6), SKIN, 0, -0.07, 0),
    part(box(0.05, 0.02, 0.075), LEATHER, 0, -0.135, 0.01)));
  g.add(part(cyl(0.082, 0.105, 0.1, 8), TUNIC, 0, 0.23, 0));                         // tunikans kjol (kortare)
  g.add(part(cyl(0.09, 0.09, 0.022, 18), LEATHER, 0, 0.285, 0));                     // bälte
  g.add(torso(TUNIC, 0.08, 0.098, 0.285, 0.442));                          // tunikans överdel
  g.add(chestStrap(LEATHER, 0.026, 0.302, 0.42, 1, 0.08, 0.098, 0.285, 0.442));           // kogerrem över bröstet
  g.add(part(cyl(0.035, 0.04, 0.03, 6), SKIN, 0, 0.44, 0));                           // hals
  g.add(part(ico(0.066), SKIN, 0, 0.485, 0));                                         // huvud
  const hair = part(ico(0.07), HAIR_OF ?? HAIR_DARK, 0, 0.505, -0.012);
  hair.scale.set(1, 0.72, 1);
  g.add(hair);
  g.add(part(cyl(0.069, 0.069, 0.018, 10), color, 0, 0.51, 0));                       // pannband
  // armarna hänger som krigarens; bågen hålls vid höger sida
  g.add(joint("armL", -0.092, 0.405, 0, ...limb([-0.03, -0.14, 0.03], 0.03, TUNIC, [-0.014, 0, -0.02])));
  // sammansatt båge med svängda ändar (bakåt, bort från skytten), strängen rak mellan ändarna
  const pts = [[-0.012, -0.17], [0.022, -0.145], [0.04, -0.08], [0.046, 0], [0.04, 0.08], [0.022, 0.145], [-0.012, 0.17]]
    .map(([z, y]) => new THREE.Vector3(0, y, z));
  const bowMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.009, 5), mat(LEATHER));
  bowMesh.castShadow = true;
  const bow = new THREE.Group();
  bow.add(bowMesh, part(cyl(0.013, 0.013, 0.045, 6), BRONZE, 0, 0, 0.046));             // grepp
  // handen håller om greppet, och bågen följer armen (Gustafs önskemål 2026-12-19)
  const hand = [0.03, -0.062, 0.145];   // armen sträckt framåt, bågen framför kroppen (2026-12-19)
  bow.position.z = -0.046;
  g.add(joint("armR", 0.092, 0.405, 0, ...limb(hand, 0.03, TUNIC, [0.02, -0.02, -0.008]),
    joint("bow", ...hand, bow, part(cyl(0.003, 0.003, 0.34, 3), CLOTH, 0, 0, -0.058))));
  // koger på ryggen med pilar
  const quiver = new THREE.Group();
  quiver.add(part(cyl(0.035, 0.03, 0.2, 7), LEATHER, 0, 0, 0));
  quiver.add(part(cyl(0.038, 0.038, 0.02, 7), BRONZE, 0, 0.09, 0));
  for (const [x, z] of [[-0.012, 0.008], [0.012, -0.004], [0, -0.016]]) {
    quiver.add(part(cyl(0.003, 0.003, 0.06, 3), WOOD, x, 0.13, z));
    quiver.add(part(box(0.016, 0.03, 0.004), 0xf3ede1, x, 0.16, z));                    // fjädrar
  }
  quiver.position.set(-0.05, 0.37, -0.09);
  quiver.rotation.set(0.25, 0, 0.35);
  g.add(quiver);
  return [g];
}

const BUILDERS = {
  // civilisationernas egna enheter (build i civunits.js)
  hoplite() { return hoplite(); },
  // Grottmänniska: bar överkropp, pälshöftskynke, hår och skägg, stor klubba över axeln.
  // Spelarfärgen syns på remmen över bröstet och på bältet.
  warrior(color) { return caveman(color, clubWeapon()); },
  // Krigare med flintyxa (utrustning, Gustafs beslut 2026-12-04): samma grottmänniska, med yxan i stället för klubban
  axeman(color) { return caveman(color, axeWeapon()); },
  // tidiga antiken: tunika, svärd och rund sköld
  swordsman(color, gear = {}) { return swordsman(color, null, !!gear.copper); },
  ancientArcher(color) { return ancientArcher(color); },
  archer(color) {
    const g = figure(F.fur);   // utan mössa (Gustafs beslut 2026-12-04); brun som krigarens skinn, sockeln visar ägaren (2026-12-19)
    // dräkten över låren, bara när benen är kapade (till häst och i kanot): annars satt han mycket lägre än de andra figurerna,
    // vars höftskynke och tunika går längre ned (Gustafs önskemål 2026-12-19)
    const lap = part(cyl(0.1, 0.112, 0.08, 6), F.fur, 0, 0.165, 0);
    lap.name = "lap"; lap.visible = false;
    g.add(lap);
    // armar (Gustafs önskemål 2026-12-19): axlar i hudfärg, armen rakt ut från axeln, och höger hand håller om bågens grepp
    g.add(joint("armL", -0.084, 0.352, 0, ...limb([-0.03, -0.132, 0.03], 0.028, SKIN, [-0.014, 0, -0.02])));
    // bågen med strängen i en led i greppet, så att den följer handen och kan siktas (motions.js)
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 4, 10, Math.PI), mat(WOOD)), R = 0.16;
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2); bow.castShadow = true;   // lodrät, bågen buktar framåt (+z), strängen bakom
    bow.position.z = -R;
    const hand = [0.034, -0.058, 0.138];   // armen sträckt framåt, bågen framför kroppen (2026-12-19)
    g.add(joint("armR", 0.084, 0.352, 0, ...limb(hand, 0.028, SKIN, [0.02, -0.02, -0.008]),
      joint("bow", ...hand, bow, part(cyl(0.004, 0.004, 0.32, 3), CLOTH, 0, 0, -R))));   // båge och sträng
    g.add(part(cyl(0.035, 0.03, 0.18, 6), F.quiver, -0.06, 0.34, -0.08, 0.3, 0, 0.2));  // koger
    const hair = part(ico(0.074), HAIR_OF ?? F.hair, 0, 0.455, -0.016);   // rufsigt brunt hår som krigarens (Gustafs önskemål 2026-12-21)
    hair.scale.set(1.05, 0.85, 1);
    g.add(hair);
    return [g];
  },
  // Spjutman (Gustafs önskemål 2026-12-16): som krigaren i tidiga antiken, med ett långt brunt spjut i stället för svärdet
  spearman(color, gear = {}) { return swordsman(color, spearWeapon(!!gear.copper), !!gear.copper); },
  horseman(color) {
    const g = new THREE.Group();
    const HORSE = F.horse, MANE = F.mane;
    g.add(part(box(0.15, 0.15, 0.36), HORSE, 0, 0.27, 0));                             // kropp
    g.add(part(box(0.1, 0.18, 0.1), HORSE, 0, 0.39, 0.17, -0.5, 0, 0));                // hals
    g.add(part(box(0.08, 0.08, 0.16), HORSE, 0, 0.47, 0.26, 0.15, 0, 0));              // huvud
    g.add(part(box(0.03, 0.12, 0.12), MANE, 0, 0.43, 0.13, -0.5, 0, 0));               // man
    for (const [lx, lz] of [[-0.05, 0.13], [0.05, 0.13], [-0.05, -0.13], [0.05, -0.13]])
      g.add(part(box(0.04, 0.16, 0.04), HORSE, lx, 0.13, lz));                          // ben
    g.add(part(box(0.03, 0.14, 0.03), MANE, 0, 0.25, -0.2, 0.5, 0, 0));                // svans
    g.add(part(box(0.17, 0.03, 0.14), color, 0, 0.36, -0.01));                         // sadeltäcke
    g.add(part(cyl(0.06, 0.08, 0.15, 6), color, 0, 0.45, -0.02));                      // ryttare
    g.add(part(ico(0.055), SKIN, 0, 0.57, -0.02));
    g.add(part(cone(0.06, 0.07, 6), METAL, 0, 0.62, -0.02));
    g.add(part(cyl(0.01, 0.01, 0.5, 4), WOOD, 0.09, 0.5, 0.06, 0.9, 0, 0));            // lans
    g.scale.setScalar(1.05);
    return [g];
  },
  // Murbräcka (Gustafs beslut 2026-12-25): en stock med bronsspets som hänger i rep under ett tak av hudar, på hjul (Gustafs val).
  // Ingen egen rörelse: den gör bara utfallet mot muren (lunge i animate.js)
  ram(color) {
    const g = new THREE.Group(), W = 0.115, L = 0.19, TOP = 0.4;
    for (const x of [-W, W]) {
      g.add(part(box(0.035, 0.04, 0.46), WOOD, x, 0.12, 0));                                       // underrede
      for (const z of [-L, L]) g.add(part(cyl(0.016, 0.02, TOP - 0.12, 5), WOOD, x * 0.96, 0.12 + (TOP - 0.12) / 2, z));   // stolpar
      g.add(part(box(0.03, 0.03, 0.46), WOOD, x * 0.96, TOP, 0));                                  // hammarband
      for (const z of [-0.15, 0.15]) g.add(Object.assign(part(cyl(0.075, 0.075, 0.03, 10), DARK, x + Math.sign(x) * 0.035, 0.075, z, 0, 0, Math.PI / 2), { name: "wheel" }),
        part(cyl(0.022, 0.022, 0.045, 6), BRONZE, x + Math.sign(x) * 0.035, 0.075, z, 0, 0, Math.PI / 2));
    }
    for (const z of [-L, L]) g.add(part(box(W * 2.1, 0.028, 0.03), WOOD, 0, TOP + 0.005, z));      // tvärbjälkar
    for (const s of [-1, 1]) g.add(part(box(0.2, 0.022, 0.5), LEATHER, s * 0.079, TOP + 0.075, 0, 0, 0, -s * 0.72),   // tak av hudar
      part(box(0.205, 0.024, 0.045), color, s * 0.08, TOP + 0.077, 0.2, 0, 0, -s * 0.72));       // färgad kant
    g.add(part(cyl(0.014, 0.014, 0.52, 5), WOOD, 0, TOP + 0.143, 0, Math.PI / 2, 0, 0));         // nock
    const ropes = [-0.13, 0.13].flatMap(z => [-1, 1].map(s => part(cyl(0.006, 0.006, 0.17, 4), CLOTH, s * 0.05, -0.08, z, 0, 0, s * 0.35)));
    g.add(joint("log", 0, TOP, 0, ...ropes, part(cyl(0.045, 0.05, 0.62, 8), F.quiver, 0, -0.17, 0.05, Math.PI / 2, 0, 0),   // stocken
      ...[-0.13, 0.13].map(z => part(cyl(0.054, 0.054, 0.03, 8), DARK, 0, -0.17, z, Math.PI / 2, 0, 0)),
      part(cyl(0.062, 0.056, 0.08, 8), BRONZE, 0, -0.17, 0.35, Math.PI / 2, 0, 0), part(cone(0.06, 0.075, 8), BRONZE, 0, -0.17, 0.425, Math.PI / 2, 0, 0)));   // spets
    return [g];
  },
  // Arbetare: mössa, förkläde i spelarfärg och en hacka över axeln
  worker(color) {
    const g = figure(color, { hat: "cap" });
    const pick = new THREE.Group();
    pick.add(part(cyl(0.011, 0.011, 0.36, 5), WOOD, 0, 0.18, 0));                         // skaft
    // hackans huvud böjt i en båge som i Minecraft (Gustafs önskemål 2026-12-11): sju bitar längs en båge med
    // ändarna nedåt, smalare mot spetsarna; bågen går framåt–bakåt så att en spets pekar framåt (2026-12-11)
    const R = 0.12, top = 0.37;
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.21, thick = 0.03 - Math.abs(k) * 0.004;
      pick.add(part(box(0.024, thick, 0.042), METAL, 0, top - R * (1 - Math.cos(a)), R * Math.sin(a), a, 0, 0));
    }
    pick.position.set(0.11, 0.2, -0.02);
    pick.rotation.set(0.25, 0, -0.45);
    pick.name = "tool";
    g.add(pick);
    // dammoln vid hackan, syns bara när arbetaren hugger (motions.js)
    const dust = new THREE.Mesh(ico(0.05), new THREE.MeshBasicMaterial({ color: F.dust, transparent: true, opacity: 0, depthWrite: false }));
    dust.position.set(0.14, 0.04, 0.2);
    dust.name = "dust";
    g.add(dust);
    g.add(joint("arm", 0.074, 0.357, 0.02, ...limb([0.062, -0.114, 0], 0.028, null, [0.008, -0.008, -0.025])));   // arm mot skaftet
    // överkroppen (allt utom benen och dammet) i en led vid höften, så att han kan luta sig när han hugger (motions.js)
    const body = new THREE.Group();
    body.name = "body";
    body.position.set(0, 0.21, 0);
    for (const o of [...g.children]) {
      if (["legL", "legR", "dust"].includes(o.name)) continue;
      o.position.y -= 0.21;
      body.add(o);
    }
    g.add(body);
    return [g];
  },
  settler(color) {
    const g = new THREE.Group();
    g.add(Object.assign(part(box(0.2, 0.08, 0.3), WOOD, 0.04, 0.17, -0.02), { name: "cart" }));   // vagnens flak
    for (const [wx, wz] of [[-0.07, 0.08], [0.15, 0.08], [-0.07, -0.12], [0.15, -0.12]])
      g.add(Object.assign(part(cyl(0.055, 0.055, 0.025, 8), DARK, wx, 0.11, wz, 0, 0, Math.PI / 2), { name: "wheel" }));   // hjul
    g.add(part(box(0.2, 0.025, 0.03), color, 0.04, 0.215, 0.135));                     // färgad list
    const walker = figure(color, { x: -0.16, z: 0.12, hat: "cap" });
    walker.scale.setScalar(0.85);
    g.add(walker);
    return [g];
  },
};

// En figur: sockel i spelarens färg och figuren ovanpå. Vilken figur står i utseendetabellen
// (looks.js): en modellfil om en sådan har laddats, annars procedurmodellen nedan.
// Häst (utrustning, Gustafs beslut 2026-12-04): samma modell som resursen på kartan (resources.js), uppförstorad så att ryggen
// hamnar i rätt höjd; ryttaren sitter ovanpå
const HORSE_BACK = 0.29;   // där ryttaren sitter: strax under hästryggens ovansida (HORSE_LIFT + HORSE_HEIGHT)
const HORSE_LIFT = 0.05, HORSE_HEIGHT = 0.255;
function horse() {
  const h = horseModel(RESOURCES.horse.look.color);
  h.scale.setScalar(HORSE_HEIGHT / HORSE_TOP);
  h.name = "horse";
  return h;
}

// civ: spelarens civilisation (looks.js, CIV_LOOKS), för civilisationsspecifikt utseende
// era: ägarens era (vyns eras) – krigaren i tidiga antiken och senare har tunika, svärd och sköld (Gustafs önskemål 2026-12-15)
// id: enhetens nummer, som väljer hårnyans
export function makeUnit(...args) {
  const root = buildUnit(...args);
  root.getObjectByName("base")?.traverse(o => { o.userData.onBase = true; });
  setStanding(root, false);
  return root;
}
// Enhetens skugga (Gustafs beslut 2026-12-23): står den på en ruta kastar den samma fasta skugga som byggnader och terräng (scene.js).
// Medan den går, anfaller eller spelas upp har den ingen skugga.
export function setStanding(root, stands) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.userData.casts ??= o.castShadow;
    o.castShadow = stands && o.userData.casts;
    if (o.userData.onBase) o.receiveShadow = stands;   // figurens skugga syns på dess egen platta
  });
}
function buildUnit(type, color, gear = {}, civ = null, era = null, id = 0) {
  const look = unitLook(type, civ);
  const root = new THREE.Group();
  const foot = base(color);
  foot.name = "base";
  root.add(foot);
  if (type === "galley") {
    // galären (Gustafs beslut 2026-12-16): ingen sockel; skeppet i 1,12 × GALLEY_SCALE av sin egen storlek (root har 1,3)
    foot.visible = false;
    const ship = makeGalley(color);
    ship.name = "ship";
    ship.scale.setScalar(1.12 * GALLEY_SCALE / SHIP_SIZE);
    root.add(ship);
    root.scale.setScalar(SHIP_SIZE);
    Object.assign(root.userData, { type, civ, era, naval: true });
    return root;
  }
  const file = look.model ? modelFiles.get(look.model) : null;
  if (file?.status === "ready") {
    const m = file.clone(file.scene);
    m.scale.multiplyScalar(look.scale ?? 1);
    m.traverse(o => {   // spelarens färg på det material looks.js pekar ut
      if (o.isMesh && look.tint && o.material?.name === look.tint) { o.material = o.material.clone(); o.material.color.set(color); }
      if (o.isMesh) { o.castShadow = true; Object.assign(o.material, PIECE_STENCIL); }
    });
    m.position.y += 0.07;
    root.add(m);
    root.userData.clips = file.clips;
  } else {
    if (look.model && !file) loadModelFile(look.model);
    // en krigare med flintyxa har yxan i stället för klubban
    const ancient = era && era !== "stone";   // tidiga antiken och senare (Gustafs önskemål 2026-12-15)
    const build = CIV_UNITS[gear.kind]?.build ?? (type === "warrior" && ancient ? "swordsman" : type === "archer" && ancient ? "ancientArcher"
      : type === "warrior" && gear.flintaxe ? "axeman" : look.build ?? type);
    const people = peopleLook(civ, id);
    SKIN = people?.skin ?? F.skin; HAIR_OF = people?.hair ?? null;
    const parts = (BUILDERS[build] ?? BUILDERS.warrior)(color, gear);
    SKIN = F.skin; HAIR_OF = null;
    for (const p of parts) { p.position.y += 0.07; p.name ||= "body"; }
    if (gear.horse) {
      // till häst: underkroppen (benen) kapas och ryttaren sitter med höften på hästryggen (Gustafs beslut 2026-12-05)
      for (const p of parts) {
        const legs = [];
        p.traverse(o => { if (o.name === "legL" || o.name === "legR") legs.push(o); });
        for (const o of legs) o.parent.remove(o);
        p.traverse(o => { if (o.name === "lap") o.visible = true; });
      }
      // bålens botten: lägsta punkten på delarna nära figurens mitt (inte en båge eller ett vapen som hänger ned)
      let low = Infinity;
      const b = new THREE.Box3();
      for (const p of parts) { p.updateMatrixWorld(true); p.traverse(o => {
        if (!o.isMesh) return;
        b.setFromObject(o);
        if (Math.abs((b.min.x + b.max.x) / 2) < 0.06 && Math.abs((b.min.z + b.max.z) / 2) < 0.06) low = Math.min(low, b.min.y);
      }); }
      if (low < Infinity) for (const p of parts) p.position.y += HORSE_BACK - low;
    }
    for (const p of parts) root.add(p);
    // stridande enheter kan sitta i en kanot (setAfloat): bålens botten, utan benen
    if (type !== "worker" && type !== "settler") {
      let low = Infinity;
      const b = new THREE.Box3();
      for (const p of parts) { p.updateMatrixWorld(true); p.traverse(o => {
        if (!o.isMesh) return;
        let leg = false;
        for (let q = o; q && q !== p.parent; q = q.parent) if (q.name === "legL" || q.name === "legR") leg = true;
        if (leg) return;
        b.setFromObject(o);
        if (Math.abs((b.min.x + b.max.x) / 2) < 0.06 && Math.abs((b.min.z + b.max.z) / 2) < 0.06) low = Math.min(low, b.min.y);
      }); }
      if (low < Infinity) root.userData.seat = { low, parts, afloat: false };
    }
  }
  if (gear.horse) { const h = horse(); h.position.y = HORSE_LIFT; root.add(h); }
  root.scale.setScalar(LAND_SIZE);
  root.userData.type = type;
  root.userData.civ = civ;
  root.userData.era = era;
  return root;
}

// Modellfiler (glTF) från looks.js: laddas första gången de behövs. När en fil har laddats
// anropas lyssnarna (onModelsLoaded), så att spelvyn kan rita om figurerna.
const modelFiles = new Map();   // sökväg -> { status: "loading" | "ready" | "failed", scene, clips, clone }
const modelListeners = new Set();
export const onModelsLoaded = f => modelListeners.add(f);
async function loadModelFile(path) {
  modelFiles.set(path, { status: "loading" });
  try {
    const [{ GLTFLoader }, { clone }] = await Promise.all([
      import("three/addons/loaders/GLTFLoader.js"), import("three/addons/utils/SkeletonUtils.js")]);
    const gltf = await new GLTFLoader().loadAsync(path);
    modelFiles.set(path, { status: "ready", scene: gltf.scene, clips: gltf.animations, clone });
    for (const f of modelListeners) f();
  } catch (e) {
    console.warn("Kunde inte ladda modellen", path, e);
    modelFiles.set(path, { status: "failed" });   // procedurmodellen används i stället
  }
}

// Hälsostapel bredvid en figur (Gustafs beslut 2026-12-04): en enda stapel vars fyllda höjd är
// hälsan (hp/max) och som sjunker när figuren tar skada; grön, gul under 2/3, röd under 1/3.
// Stapeln är en bild som alltid vänder sig mot kameran och sitter på figurens mittaxel, förskjuten
// åt höger i bilden (sprite.center): sett från vilket håll som helst står den till höger om figuren.
// Den ritas ovanpå allt annat (depthTest av), så att inget skymmer den.
const hpMats = new Map();   // fyllnad i procent -> material
function hpMaterial(pct, wall = false) {
  const key = wall ? `mur${pct}` : pct;
  if (!hpMats.has(key)) {
    const S = 4, w = 14 * S, h = 40 * S, pad = 2 * S;
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(20, 26, 32, 0.92)";
    ctx.beginPath(); ctx.roundRect(0, 0, w, h, 3 * S); ctx.fill();
    ctx.fillStyle = "#3a4048";
    ctx.beginPath(); ctx.roundRect(pad, pad, w - 2 * pad, h - 2 * pad, 1.5 * S); ctx.fill();
    const full = h - 2 * pad, fill = wall && !pct ? 0 : Math.max(1.5 * S, full * pct / 100);
    ctx.fillStyle = wall ? "#3f8fe8" : pct > 200 / 3 ? "#4fbf4a" : pct > 100 / 3 ? "#f2c230" : "#e0412f";
    if (fill) { ctx.beginPath(); ctx.roundRect(pad, h - pad - fill, w - 2 * pad, fill, 1.5 * S); ctx.fill(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    hpMats.set(key, new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  }
  return hpMats.get(key);
}
// Murens hälsa (regelversion 60, Gustafs beslut 2026-12-19): en blå stapel som enheternas, till vänster om boningen så att den inte
// krockar med en enhets stapel till höger
export function addWallBar(root, hp, max) {
  const bar = new THREE.Sprite(hpMaterial(Math.max(0, Math.min(100, Math.round(100 * hp / max))), true));
  const W = 0.11, SIDE = 0.62;
  bar.scale.set(W, 0.31, 1);
  bar.position.set(0, 0.32, 0);
  bar.center.set(0.5 + SIDE / W, 0.5);
  bar.renderOrder = 10;
  bar.name = "wallhealth";
  root.add(bar);
  return bar;
}
export function addHealthBar(model, hp, max) {
  model.children.find(o => o.name === "health")?.removeFromParent();   // bara figurens egen, inte lastens på däck
  const pct = Math.max(0, Math.min(100, Math.round(100 * hp / max)));
  const bar = new THREE.Sprite(hpMaterial(pct));
  const W = 0.085, SIDE = 0.4;   // bredd, och hur långt till höger om figurens mitt (i bilden)
  bar.scale.set(W, 0.24, 1);
  bar.position.set(0, 0.24, 0);
  bar.center.set(0.5 - SIDE / W, 0.5);
  bar.renderOrder = 10;
  bar.name = "health";
  model.add(bar);
  return bar;
}
// Hälsan för enheten på galärens däck (Gustafs önskemål 2026-12-22): till vänster, tätt intill enheten, så att den inte krockar med
// galärens egen stapel till höger. Stapeln krymper med enheten, så galärens är alltid störst (Gustafs önskemål 2026-12-22)
export function addCargoHealthBar(model, hp, max) {
  const bar = addHealthBar(model, hp, max), SIDE = 0.2;
  bar.position.set(0, 0.32, 0);
  bar.center.set(0.5 + SIDE / bar.scale.x, 0.5);
  return bar;
}

// Styrkan som en siffra vid figurens fot (Gustafs beslut 2026-12-04; inte för arbetare och
// bosättare): en liten rund bricka som vänder sig mot kameran, mitt på foten (framkanten i bilden).
const strengthMats = new Map();
function strengthMaterial(n) {
  if (!strengthMats.has(n)) {
    const S = 128;   // skarp även när brickan är större (Gustafs önskemål 2026-12-06)
    const c = Object.assign(document.createElement("canvas"), { width: S, height: S });
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";   // vit bricka med svart siffra (Gustafs beslut 2026-12-04)
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.55)"; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = "#111111";
    // stor siffra; krymps om den (t.ex. två siffror) annars inte ryms i cirkeln
    let px = 92;
    ctx.font = `bold ${px}px Georgia, serif`;
    while (px > 40 && ctx.measureText(String(n)).width > S * 0.74) ctx.font = `bold ${(px -= 4)}px Georgia, serif`;
    // exakt i mitten: siffrans egen bildruta mäts, så att den hamnar mitt i cirkeln åt alla håll
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const m = ctx.measureText(String(n));
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    ctx.fillText(String(n), S / 2 - w / 2 + m.actualBoundingBoxLeft, S / 2 + h / 2 - m.actualBoundingBoxDescent);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    strengthMats.set(n, new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  }
  return strengthMats.get(n);
}
export function addStrengthBadge(model, strength) {
  const b = new THREE.Sprite(strengthMaterial(strength));
  const W = 0.19, DOWN = 0.2;   // större bricka (Gustafs önskemål 2026-12-06, tidigare 0,13)
  b.scale.set(W, W, 1);
  b.position.set(0, 0.04, 0);
  b.center.set(0.5, 0.5 + DOWN / W);   // mitt på foten, på dess framkant i bilden (Gustafs beslut 2026-12-04)
  b.renderOrder = 10;
  b.name = "strength";
  model.add(b);
  return b;
}

// Pil för bågskyttens skott (animate.js, shoot): skaft, spets och fjädrar, pekar åt +z
export function makeArrow() {
  const a = new THREE.Group();
  a.add(part(cyl(0.006, 0.006, 0.26, 4), WOOD, 0, 0, 0, Math.PI / 2, 0, 0));
  a.add(part(cone(0.016, 0.05, 4), METAL, 0, 0, 0.15, Math.PI / 2, 0, 0));
  a.add(part(box(0.03, 0.004, 0.05), CLOTH, 0, 0, -0.11));
  a.add(part(box(0.004, 0.03, 0.05), CLOTH, 0, 0, -0.11));
  return a;
}

// Sköld över en förskansad figur (syns för alla): rund, i spelarens färg med metallkant och
// buckla. Den svävar ovanför huvudet och vrider sig sakta, så att den syns från alla håll
// (animateShields varje bildruta).
const shields = new Set();
export function addFortifyShield(model, color) {
  const s = new THREE.Group();
  s.add(part(cyl(0.085, 0.085, 0.018, 10), color, 0, 0, 0, Math.PI / 2, 0, 0));        // skölden
  s.add(part(new THREE.TorusGeometry(0.085, 0.011, 4, 14), METAL, 0, 0, 0));            // kant
  s.add(part(ico(0.026), METAL, 0, 0, 0.014));                                          // buckla fram
  s.add(part(ico(0.026), METAL, 0, 0, -0.014));                                         // och bak
  s.position.y = 0.8;
  s.name = "shield";
  model.add(s);
  shields.add(s);
  return s;
}
// t i sekunder: skölden vrider sig sakta och gungar lite
export function animateShields(t) {
  for (const s of shields) {
    let o = s, inScene = false;
    while (o) { if (o.isScene) { inScene = true; break; } o = o.parent; }
    if (!inScene) { if (!s.parent) shields.delete(s); continue; }
    s.rotation.y = t * 1.2;
    s.position.y = 0.8 + Math.sin(t * 2) * 0.015;
  }
}

// Boningens pjäs: hyddorna (lite vridna efter boningens id) och namnskylten under.
// city: { id, name, size }
// Ruiner efter en raserad boning (Gustafs beslut 2026-12-04): nertrampad mark, kullfallna och svedda
// väggrester och en stenhög, i gråbrunt
// Liten flagga i spelarens färg (Gustafs beslut 2026-12-05): en tunn stång med en vimpel, över förädlade rutor
export function makeFlag(color) {
  const g = new THREE.Group();
  // högre och större än förut (Gustafs önskemål 2026-12-06), så att den syns över skogens träd
  g.add(part(cyl(0.009, 0.012, 0.56, 5), COLORS.city.palisadeRail, 0, 0.28, 0));
  const cloth = new THREE.Shape();
  cloth.moveTo(0, 0); cloth.lineTo(0.17, -0.04); cloth.lineTo(0, -0.1);
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(cloth), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, flatShading: true, roughness: 0.8 }));
  flag.position.set(0.005, 0.55, 0);
  flag.castShadow = true;
  g.add(flag);
  return g;
}

// Ruiner efter en förstörd förädling (Gustafs beslut 2026-12-05): några utbrända svarta stockar på marken och
// rök som stiger långsamt (tre puffar som växer, bleknar och börjar om). Står vid sidan av rutans mitt, så att
// resursen och figurer syns. groundAt(lx, lz): markens höjd på en kulle i förhållande till rutans mitt.
// building { ox, oz }: byggnaden står kvar utbränd där (terrain.js, Gustafs önskemål 2026-12-21); då bara röken, ur byggnaden.
export function makePillageRuins(seed = 0, groundAt = null, building = null) {
  const g = new THREE.Group();
  const C = COLORS.city, at = (x, z) => (groundAt ? groundAt(x, z) ?? 0 : 0);
  const ox = building?.ox ?? 0.42, oz = building?.oz ?? -0.3;   // en bit från mitten
  if (!building) for (const [x, z, ry, len, col] of [[-0.08, 0, 0.3, 0.26, C.charred], [0.07, 0.04, -0.9, 0.22, C.charred],
    [0, -0.07, 1.6, 0.2, C.ember], [0.02, 0.07, 2.4, 0.16, C.charred]]) {
    const log = part(cyl(0.026, 0.03, len, 5), col, ox + x, at(ox + x, oz + z) + 0.03, oz + z, 0, ry, Math.PI / 2);
    g.add(log);
  }
  // röken: halvgenomskinliga puffar som stiger
  const smokeMat = new THREE.MeshStandardMaterial({ color: C.smoke, transparent: true, opacity: 0.45, depthWrite: false, flatShading: true, roughness: 1 });
  const puffGeo = new THREE.IcosahedronGeometry(0.06, 0);
  const base = at(ox, oz) + (building ? 0.14 : 0.08), puffs = [];
  for (let k = 0; k < 3; k++) {
    const m = new THREE.Mesh(puffGeo, smokeMat.clone());
    m.position.set(ox, base, oz);
    m.userData.phase = (k / 3 + (seed % 7) * 0.13) % 1;
    puffs.push(m);
    g.add(m);
  }
  puffs[0].onBeforeRender = () => {   // en gång per bildruta flyttas alla puffar
    const t = performance.now() / 1000;
    for (const m of puffs) {
      const f = (t * 0.22 + m.userData.phase) % 1;   // 0 → 1 under ungefär 4,5 sekunder
      m.position.set(ox + Math.sin((f + m.userData.phase) * 5) * 0.04, base + f * 0.5, oz + f * 0.05);
      m.scale.setScalar(0.7 + f * 1.6);
      m.material.opacity = 0.5 * Math.sin(Math.PI * f);
    }
  };
  return g;
}

// Fackla (Gustafs önskemål 2026-12-07): en figur som bränner något (en utvinning eller en bro) håller en brinnande
// fackla i stället för sitt vapen och vevar med den (rörelsen "raze" i motions.js). Handtaget nedtill vid y = 0, som
// klubban. Grottmänniskan får facklan i högra handen (leden armR), bågskytten där bågen sitter, andra figurer en egen
// led vid höger sida. Lågan är olyst (lyser själv) och fladdrar; några gnistor stiger.
export function addTorch(model) {
  const torch = new THREE.Group();
  torch.add(part(cyl(0.012, 0.015, 0.26, 5), WOOD, 0, 0.13, 0));                       // skaft
  torch.add(part(cyl(0.024, 0.019, 0.055, 6), F.torchWrap, 0, 0.262, 0));              // lindning med beck
  const glow = color => Object.assign(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false }), PIECE_STENCIL);
  const flame = new THREE.Group();
  flame.name = "flame";
  flame.position.y = 0.29;
  flame.add(new THREE.Mesh(cone(0.038, 0.13, 7).translate(0, 0.065, 0), glow(F.torchFlame)));
  flame.add(new THREE.Mesh(cone(0.022, 0.08, 6).translate(0, 0.04, 0), glow(F.torchCore)));
  torch.add(flame);
  for (let k = 0; k < 3; k++) {   // gnistor
    const e = new THREE.Mesh(ico(0.009), glow(F.torchCore));
    e.name = "ember";
    e.userData.k = k;
    e.position.y = 0.32;
    torch.add(e);
  }
  const arm = model.getObjectByName("armR"), bow = model.getObjectByName("bow");
  if (arm && arm.children.length) {   // grottmänniskan: vapnet (sista delen i armen) byts mot facklan
    const weapon = arm.children[arm.children.length - 1];
    weapon.visible = false;
    torch.position.copy(weapon.position);
    torch.rotation.copy(weapon.rotation);
    arm.add(torch);
    model.userData.torchJoint = "armR";
  } else {
    const holder = new THREE.Group();
    holder.name = "torchArm";
    if (bow) { bow.visible = false; holder.position.copy(bow.position); bow.parent.add(holder); }
    else { holder.position.set(0.12, 0.39, 0.04); model.add(holder); }
    holder.add(torch);
    model.userData.torchJoint = "torchArm";
  }
  return model;
}

// Dammoln runt en figur som arbetar (förädlar, bygger väg eller träfästning) eller förskansar sig (Gustafs önskemål
// 2026-12-06): låga, halvgenomskinliga puffar som virvlar upp runt foten och löses upp. Läggs på figuren.
let dustGeo = null;
export function makeDust(seed = 0) {
  dustGeo ??= new THREE.IcosahedronGeometry(0.07, 0);
  const g = new THREE.Group(), puffs = [];
  const N = 6;
  for (let k = 0; k < N; k++) {
    const m = new THREE.Mesh(dustGeo, new THREE.MeshStandardMaterial({ color: C.dust, transparent: true, opacity: 0, depthWrite: false, flatShading: true, roughness: 1 }));
    m.userData.angle = (k / N) * Math.PI * 2 + (seed % 11) * 0.37;
    m.userData.phase = (k / N + (seed % 7) * 0.11) % 1;
    puffs.push(m);
    g.add(m);
  }
  puffs[0].onBeforeRender = () => {   // en gång per bildruta flyttas alla puffar
    const t = performance.now() / 1000;
    for (const m of puffs) {
      const f = (t * 0.45 + m.userData.phase) % 1;   // 0 → 1 under drygt 2 sekunder
      const a = m.userData.angle + f * 0.8, r = 0.18 + f * 0.22;
      m.position.set(Math.cos(a) * r, 0.04 + f * 0.16, Math.sin(a) * r);
      m.scale.setScalar(0.6 + f * 1.4);
      m.material.opacity = 0.55 * Math.sin(Math.PI * f);
    }
  };
  g.name = "dust";
  return g;
}

// (Bondgårdarna på fälten inom en bonings gräns togs bort 2026-12-15, v0.484, Gustafs önskemål.)

// Boningarnas procedurmodeller, efter namn (looks.js, settlementLook): standard är hyddorna
const SETTLEMENT_BUILDERS = {
  huts: (color, ground, size, river, ruined) => makeSettlement(color, ground, size, river, "huts", ruined),
  // tidiga antiken (Gustafs önskemål 2026-12-15): kalkvita hus med tegeltak och ett tempel med kolonner
  classical: (color, ground, size, river, ruined) => makeSettlement(color, ground, size, river, "classical", ruined),
};
// civ: spelarens civilisation (civilisationsspecifikt utseende, looks.js)
// city.palisade: boningen har en pallisad (trämur runt sig). groundAt(lx, lz): markens höjd i en punkt
// på rutan i förhållande till boningens mitt (kullar), så att muren står på marken.
// river(lx, lz): hur långt det är till flodens mitt i en punkt på rutan (eller null utan flod): hyddor, eldstad, mark och
// pallisad hålls borta från floden så att den syns rinna genom boningen (Gustafs önskemål 2026-12-14).
export function makeCityPiece(city, color, civ = null, groundAt = null, river = null) {
  const root = new THREE.Group();
  // markens höjd i hyddornas egna koordinater (de är vridna och, med pallisad, lite mindre)
  const walled = city.palisade || city.stonewall;
  const rot = (city.id % 6) * Math.PI / 3, sc = walled ? 0.85 : 1, cr = Math.cos(rot), sr = Math.sin(rot);
  const hutGround = groundAt ? (x, z) => (groundAt(sc * (x * cr + z * sr), sc * (-x * sr + z * cr)) ?? 0) / sc : null;
  const hutRiver = river ? (x, z) => river(sc * (x * cr + z * sr), sc * (-x * sr + z * cr)) / sc : null;
  // city.era: ägarens era (vyns eras); från tidiga antiken antika byggnader i stället för hyddor
  const build = city.era && city.era !== "stone" ? "classical" : settlementLook(civ).build;
  // city.ruined: raserad (Gustafs önskemål 2026-12-21): samma boning men utbränd, utan namnskylt
  const huts = (SETTLEMENT_BUILDERS[build] ?? SETTLEMENT_BUILDERS.huts)(color, hutGround ?? (() => 0), city.size ?? 1, hutRiver, !!city.ruined);
  huts.rotation.y = rot;
  root.add(huts);
  if (!city.ruined) {
    const plate = makeNamePlate(city.name, city.size, color, false, !!city.capital);
    plate.position.set(0, 0.1, PLATE_OUT);
    root.userData.plate = plate;   // flyttas när kameran vrids (placeNamePlates i gameview.js)
    root.add(plate);
  }
  if (walled) {   // hyddorna lite mindre så att taken inte går igenom muren
    huts.scale.setScalar(0.85);
    // city.wallDown: muren är nedslagen (hälsa 0, regelversion 60) och ritas som en ruin
    const ruined = !!city.wallDown || !!city.ruined;
    root.add(city.stonewall ? makeStoneWall(groundAt, city.gates, river, { ruined, seed: city.id }) : makePalisade(groundAt, city.id, city.gates, { river, ruined }));
  }
  return root;
}

// Pallisad och träfästning (Gustafs beslut 2026-12-05): en trämur av spetsade stockar längs rutans sexkant,
// strax innanför rutans kant, med portar (öppning mellan två högre stolpar) och en tvärslå på insidan.
// gates: sidorna (0–5) där en väg går ut ur rutan får en port; utan vägar en port på den främre högra sidan.
// Sida k ligger mellan hörnen k och k+1 (mitt i riktningen 120° + 60°·k). Stockarna är instanser av samma form
// (få ritanrop); höjd och lutning varierar lite.
const PALISADE_R = 0.91;   // hörnens avstånd från mitten (rutans hörn ligger på 1, sidorna på 0,87)
const STAKE_GAP = 0.058;   // avstånd mellan stockarna
const GATE_EDGE = 5;       // sidan mellan hörn 5 och 0 (framåt till höger i bilden)
let palisadeGeo = null;
// radius: hörnens avstånd från mitten (standard PALISADE_R). rampart: en låg jordvall under muren (träfästningen).
const RAMPART_H = 0.05, RAMPART_W = 0.065;   // vallens höjd och halva bredd vid foten
// river(x, z): avståndet till en flods mitt; där floden går ut och in genom muren står inga stockar
export function makePalisade(groundAt = null, seed = 0, gates = null, { radius = PALISADE_R, rampart = false, river = null, ruined = false } = {}) {
  // ruined: nedbränd (Gustafs önskemål 2026-12-19): svarta, avbrända och lutande stockar, luckor, nedfallna stockar och sotig vall
  const lift = rampart ? RAMPART_H : 0;   // stockarna och slån står uppe på vallen
  const gate = new Set(gates?.length ? gates : [GATE_EDGE]);
  palisadeGeo ??= {
    stake: new THREE.CylinderGeometry(0.024, 0.027, 1, 5).translate(0, 0.5, 0),   // höjd 1, skalas
    tip: new THREE.ConeGeometry(0.026, 0.06, 5).translate(0, 0.03, 0),
    rail: new THREE.BoxGeometry(1, 0.026, 0.02),
  };
  const ground = (x, z) => (groundAt ? groundAt(x, z) ?? 0 : 0);
  const corner = k => { const a = Math.PI / 2 + k * Math.PI / 3; return [Math.cos(a) * radius, Math.sin(a) * radius]; };
  let n = seed * 9301 + 49297;
  const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  const stakes = [];   // [x, z, höjd, lutning x, lutning z, tjocklek]
  for (let k = 0; k < 6; k++) {
    const [ax, az] = corner(k), [bx, bz] = corner(k + 1);
    const len = Math.hypot(bx - ax, bz - az), count = Math.round(len / STAKE_GAP);
    for (let s = 0; s < count; s++) {
      const t = s / count;
      if (gate.has(k) && t > 0.36 && t < 0.64) continue;   // porten
      if (river && river(ax + (bx - ax) * t, az + (bz - az) * t) < RIVER_CLEAR) continue;   // floden rinner igenom
      const gatePost = gate.has(k) && (Math.abs(t - 0.36) < 0.03 || Math.abs(t - 0.64) < 0.03);
      stakes.push([ax + (bx - ax) * t, az + (bz - az) * t, gatePost ? 0.3 : 0.19 + rnd() * 0.05,
        (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05, s === 0 || gatePost ? 1.25 : 0.9 + rnd() * 0.2]);
    }
  }
  const g = new THREE.Group();
  if (ruined) {
    const left = stakes.filter(() => rnd() > 0.3);
    stakes.length = 0;
    for (const [x, z, h, , , w] of left) {
      const lean = rnd() < 0.2 ? 0.9 : 0.25;
      stakes.push([x, z, h * (0.3 + rnd() * 0.6), (rnd() - 0.5) * lean, (rnd() - 0.5) * lean, w]);
    }
    // nedfallna stockar innanför och utanför muren
    for (let k = 0; k < 9; k++) {
      const a = (k + rnd() * 0.7) / 9 * Math.PI * 2, r = radius * (rnd() < 0.5 ? 0.76 : 0.97), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (river && river(x, z) < RIVER_CLEAR) continue;
      const len = 0.14 + rnd() * 0.1, log = new THREE.Mesh(palisadeGeo.stake, mat(k % 3 ? C.charred : C.ember));
      log.scale.set(1, len, 1);
      log.position.set(x, ground(x, z) + 0.026, z);
      log.rotation.set(Math.PI / 2, 0, rnd() * 6.28);
      log.castShadow = true;
      g.add(log);
    }
  }
  const shafts = new THREE.InstancedMesh(palisadeGeo.stake, mat(ruined ? C.charred : C.palisade), stakes.length);
  const tips = new THREE.InstancedMesh(palisadeGeo.tip, mat(ruined ? C.ember : C.palisadeTip), stakes.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  stakes.forEach(([x, z, h, tx, tz, w], i) => {
    const y = ground(x, z) + lift - 0.04;   // en bit ned i marken (eller vallen)
    q.setFromEuler(e.set(tx, 0, tz));
    shafts.setMatrixAt(i, m.compose(v.set(x, y, z), q, sc.set(w, h, w)));
    const top = new THREE.Vector3(0, h, 0).applyQuaternion(q);
    tips.setMatrixAt(i, m.compose(v.set(x + top.x, y + top.y, z + top.z), q, sc.set(w, ruined ? 0.35 : 1, w)));
  });
  for (const im of [shafts, tips]) { im.castShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); }
  g.add(shafts, tips);
  // tvärslå på insidan av varje sida (två bitar på sidan med porten)
  for (let k = 0; k < (ruined ? 0 : 6); k++) {
    const [ax, az] = corner(k), [bx, bz] = corner(k + 1);
    const pieces = gate.has(k) ? [[0.02, 0.36], [0.64, 0.98]] : [[0.02, 0.98]];
    for (const [t0, t1] of pieces) {
      const mx = ax + (bx - ax) * (t0 + t1) / 2, mz = az + (bz - az) * (t0 + t1) / 2;
      const inward = 0.97;   // en aning in mot mitten
      const rail = new THREE.Mesh(palisadeGeo.rail, mat(C.palisadeRail));
      rail.scale.x = Math.hypot(bx - ax, bz - az) * (t1 - t0);
      rail.position.set(mx * inward, ground(mx, mz) + lift + 0.1, mz * inward);
      rail.rotation.y = -Math.atan2(bz - az, bx - ax);
      rail.castShadow = true;
      g.add(rail);
    }
  }
  if (rampart) g.add(makeRampart(corner, gate, ground, ruined));
  return g;
}

// Stenmur (Gustafs beslut 2026-12-18): en grå mur av huggna block längs rutans sexkant, samma linje som pallisaden, med
// murkrön (tänder) överst och öppningar vid portarna (tornen tas bort tills vidare, Gustafs önskemål 2026-12-18). Blocken är
// instanser (få ritanrop). Används också för stenfästningen.
let stoneGeo = null;
// ruined: förstörd (Gustafs önskemål 2026-12-19): murarna är raserade till olika höjd, med luckor och nedfallna block
export function makeStoneWall(groundAt = null, gates = null, river = null, { ruined = false, seed = 0 } = {}) {
  const gate = new Set(gates?.length ? gates : [GATE_EDGE]);
  stoneGeo ??= { block: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0) };
  const ground = (x, z) => (groundAt ? groundAt(x, z) ?? 0 : 0);
  const corner = k => { const a = Math.PI / 2 + k * Math.PI / 3; return [Math.cos(a) * PALISADE_R, Math.sin(a) * PALISADE_R]; };
  const H = 0.2, T = 0.055, SEG = 0.07;   // murens höjd (0,15 till 2026-12-19, Gustafs önskemål: högre), tjocklek och blockens längd
  const wall = [], crown = [];   // [x, z, vinkel, längd]
  for (let k = 0; k < 6; k++) {
    const [ax, az] = corner(k), [bx, bz] = corner(k + 1);
    const len = Math.hypot(bx - ax, bz - az), count = Math.round(len / SEG), ang = -Math.atan2(bz - az, bx - ax);
    for (let s = 0; s < count; s++) {
      const t = (s + 0.5) / count, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (gate.has(k) && t > 0.38 && t < 0.62) continue;   // porten
      if (river && river(x, z) < RIVER_CLEAR) continue;   // floden rinner igenom
      wall.push([x, z, ang, len / count + 0.004]);
      if (s % 2 === 0) crown.push([x, z, ang, len / count * 0.7]);
    }
  }
  const g = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const inst = (list, color, size) => {
    const im = new THREE.InstancedMesh(stoneGeo.block, mat(color), list.length);
    list.forEach((it, i) => { const [x, z, a, , ] = it; const [w, h, d, y0] = size(it);
      im.setMatrixAt(i, m.compose(v.set(x, ground(x, z) + y0, z), q.setFromEuler(e.set(0, a, 0)), sc.set(w, h, d))); });
    im.castShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    return im;
  };
  if (ruined) {
    let n = seed * 9301 + 49297;
    const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
    const p1 = rnd() * 6, p2 = rnd() * 6, rubble = [], loose = [];
    const left = wall.map(([x, z, a, l], k) => [x, z, a, l, 0.1 + 0.09 * Math.sin(k * 0.42 + p1) + 0.05 * Math.sin(k * 1.1 + p2) + (rnd() - 0.5) * 0.05]).filter(w => w[4] > 0.045);
    for (let k = 0; k < 34; k++) {
      const w = wall[Math.floor(rnd() * wall.length)], f = 1 + (rnd() - 0.5) * 0.34, x = w[0] * f, z = w[1] * f;
      if (river && river(x, z) < RIVER_CLEAR) continue;
      (k % 3 ? rubble : loose).push([x, z, rnd() * 3, 0.035 + rnd() * 0.035]);
    }
    g.add(inst(left, C.stoneWall, ([, , , l, h]) => [l, Math.min(H, h + 0.03), T, -0.03]));
    g.add(inst(rubble, C.stoneWall, ([, , , l]) => [l, 0.04, 0.04, -0.008]), inst(loose, C.stoneWallTop, ([, , , l]) => [l * 1.2, 0.05, 0.045, -0.008]));
    return g;
  }
  g.add(inst(wall, C.stoneWall, ([, , , l]) => [l, H, T, -0.03]));
  g.add(inst(crown, C.stoneWallTop, ([, , , l]) => [l, 0.035, T * 1.1, H - 0.03]));
  return g;
}

// Jordvallen under muren: en låg vall längs sexkanten (genomskärning: fot inne, krön, fot ute), som följer
// marken och har öppningar vid portarna. Punkterna skalas radiellt, så att hörnen möts utan glipor.
let rampartMat = null, burntRampartMat = null;
function makeRampart(corner, gate, ground, burnt = false) {
  const pos = [], STEPS = 10;
  const r0 = Math.hypot(...corner(0));
  const prof = [[-RAMPART_W, -0.01], [-RAMPART_W * 0.35, RAMPART_H], [RAMPART_W * 0.35, RAMPART_H], [RAMPART_W, -0.01]];
  const ring = (x, z) => prof.map(([d, h]) => { const f = 1 + d / r0, px = x * f, pz = z * f; return [px, ground(px, pz) + h, pz]; });
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let k = 0; k < 6; k++) {
    const [ax, az] = corner(k), [bx, bz] = corner(k + 1);
    const pieces = gate.has(k) ? [[0, 0.36], [0.64, 1]] : [[0, 1]];
    for (const [t0, t1] of pieces) {
      const n = Math.max(2, Math.round(STEPS * (t1 - t0)));
      let prev = null;
      for (let s = 0; s <= n; s++) {
        const t = t0 + (t1 - t0) * s / n;
        const cur = ring(ax + (bx - ax) * t, az + (bz - az) * t);
        if (prev) for (let j = 0; j < 3; j++) quad(prev[j], cur[j], cur[j + 1], prev[j + 1]);
        // gavlar där vallen tar slut vid en port
        if (s === 0 && t0 > 0) quad(cur[0], cur[1], cur[2], cur[3]);
        if (s === n && t1 < 1) quad(cur[3], cur[2], cur[1], cur[0]);
        prev = cur;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  rampartMat ??= Object.assign(material(C.rampart, "figure", { side: THREE.DoubleSide }), PIECE_STENCIL);
  burntRampartMat ??= Object.assign(material(C.rampartBurnt, "figure", { side: THREE.DoubleSide }), PIECE_STENCIL);
  const m = new THREE.Mesh(geo, burnt ? burntRampartMat : rampartMat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// Boning: några runda hyddor med halmtak runt en eldstad, och en stång med flagga i
// spelarens färg. Står på y = 0; mitten lämnas fri så att en enhet kan stå där.
// Boningen (Gustafs önskemål 2026-12-11): hyddor runt en eldstad mitt i byn. Fler hyddor ju större boningen är (size 1: 3,
// sedan en till per storlek, högst 8), blandat rundhyddor med takskägg och långhus med sadeltak. Detaljer: stigar från
// eldstaden till dörrarna, rök från elden, brunn, vedtrave, torkställning med en hud, ett staketstycke och flaggstången.
// ground(x, z): markens höjd i boningens egna koordinater (kullar); allt står på marken där det står, och hyddorna har en
// låg stengrund som går ned till marken i sluttningen.
const RIVER_CLEAR = 0.15;   // fri bredd från flodens mitt (floden är 0,2 bred)
// lediga platser när floden tar några av de vanliga (vinkel, avstånd, storlek, sort)
const HUT_SPARE = Array.from({ length: 12 }, (_, k) => [k * Math.PI / 6 + 0.2, k % 2 ? 0.42 : 0.66, 0.75, "round"]);
const HUT_SLOTS = [   // vinkel, avstånd från mitten, storlek, sort – i den ordning de byggs
  [0.4, 0.62, 1, "round"], [2.45, 0.66, 0.9, "round"], [4.35, 0.6, 1, "long"], [1.45, 0.65, 0.85, "round"],
  [3.4, 0.65, 0.95, "round"], [5.35, 0.62, 0.9, "long"], [0.95, 0.33, 0.72, "round"], [3.9, 0.33, 0.72, "round"],
];
// Hyddorna i boningen 80 % av sin förra storlek, i proportion till gårdarna på fälten (Gustafs önskemål 2026-12-15)
const HUT_SCALE = 0.8;
export const hutCount = size => Math.min(HUT_SLOTS.length, 2 + Math.max(1, size ?? 1));
let longRoofGeo = null;
// river(x, z): avståndet till flodens mitt (null utan flod); hyddorna, eldstaden och den trampade marken håller sig borta
// style: "huts" (stenåldern) eller "classical" (tidiga antiken: kalkvita hus med låga tegeltak på de runda hyddornas platser,
// tempel med kolonner på långhusens)
const LIME = [0xefe6d2, 0xe4d6ba, 0xf3ede1], TILES = [0xb75a3c, 0xa64e33, 0xc26a40], MARBLE = 0xf1ebdc;
let templeRoofGeo = null;
// Utbränd boning (Gustafs önskemål 2026-12-21): en raserad boning ritas som den såg ut, men husen är utbrända ruiner: taken har
// brunnit ned (förkolnade takstolar och en nedfallen takås), väggarna är lägre, ojämna och svarta av sot, elden i eldstaden är
// släckt och flaggan borta.
const CHARRED = new THREE.Color(0x231d19), SOOT = new THREE.Color(0x3d3630);
const charred = (c, k = 0.8) => new THREE.Color(c).lerp(CHARRED, k).getHex();   // bränt trä, halm, lera
const sooty = (c, k = 0.45) => new THREE.Color(c).lerp(SOOT, k).getHex();      // sten och kalk med sot
// en stock eller bjälke mellan två punkter
const beam = (a, b, color, r = 0.009) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = part(cyl(r, r * 1.15, A.distanceTo(B), 4), color);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return m;
};
export function makeSettlement(color, ground = null, size = 1, river = null, style = "huts", ruined = false) {
  const g = new THREE.Group();
  const WALLS = ruined ? C.hutWalls.map(c => charred(c, 0.62)) : C.hutWalls, THATCH = C.thatch;
  const WOODEN = ruined ? charred(WOOD) : WOOD, STONES = ruined ? sooty(C.fireStones) : C.fireStones;
  const LIMED = ruined ? LIME.map(c => sooty(c, 0.5)) : LIME, MARBLED = ruined ? sooty(MARBLE, 0.4) : MARBLE;
  const at = (x, z) => (ground ? ground(x, z) ?? 0 : 0);
  const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  const wet = (x, z, rad = 0) => !!river && river(x, z) < RIVER_CLEAR + rad;
  // nertrampad mark som följer marken (inte över floden)
  // på en kulle (ojämn mark) finare, annars sticker kullens yta upp genom den (2026-12-19)
  const fine = !!river || [0, 1, 2, 3, 4, 5].some(k => Math.abs(at(...polar(k * Math.PI / 3, 0.75)) - at(0, 0)) > 0.02);
  const count = hutCount(size);
  // på en kulle hellre uppe på kanten än i ravinens sluttning (2026-12-22)
  const dry = !river ? [] : [[0, 0], ...[0.22, 0.34].flatMap(r => Array.from({ length: 12 }, (_, k) => polar(k * Math.PI / 6, r)))].filter(([x, z]) => !wet(x, z, 0.08));
  const firePos = dry.length ? dry.reduce((a, b) => (at(...b) > at(...a) + 0.02 ? b : a)) : [0, 0];
  const slots = river
    ? [...HUT_SLOTS, ...HUT_SPARE].filter(([a, r, s, kind]) => { const [x, z] = polar(a, r); return !wet(x, z, (kind === "long" ? 0.24 : 0.18) * s); }).slice(0, count)
    : HUT_SLOTS.slice(0, count);
  // jordplattan (Gustafs beslut 2026-12-23: tillbaka i stället för mark som tonade ut, men med mjuk kant)
  const floor = groundPlate({ at, r: TOWN_R, color: plateColor("city", ruined), lift: 0.018, fine, keep: river ? (x, z) => river(x, z) - (RIVER_CLEAR - 0.02) : null });
  g.add(floor);
  // Huset står på den högsta punkten under sig, så att det inte sjunker in i en sluttning (Gustafs önskemål 2026-12-19), och
  // stengrunden når ned till den lägsta. På plan mark blir det som förut.
  const footing = (hx, hz, rad) => {
    const under = [at(hx, hz), ...[0.6, 1].flatMap(f => [0, 1, 2, 3, 4, 5, 6, 7].map(j => at(hx + Math.cos(j * 0.785) * rad * f, hz + Math.sin(j * 0.785) * rad * f)))];
    const base = Math.max(...under);
    return { base, drop: base - Math.min(...under) };
  };
  // stig från eldstaden till dörren: korta platta bitar som följer marken
  const path = (x1, z1, x2, z2) => {
    const n = 5, dx = (x2 - x1) / n, dz = (z2 - z1) / n, len = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
    for (let k = 0; k < n; k++) {
      const x = x1 + dx * (k + 0.5), z = z1 + dz * (k + 0.5);
      const m = part(box(0.06, 0.006, len * 1.08), C.path, x, at(x, z) + 0.024, z, 0, ang, 0);
      m.castShadow = false;
      g.add(m);
    }
  };
  // ett utbränt hus (ruined): samma grund och dörr, men lägre svarta väggar med ojämn överkant och bara förkolnade takstolar
  const ruinedHut = (hut, style, kind, k, d) => {
    const R = WOODEN, rag = (w, h, x, z, color, ry = 0) => hut.add(part(box(w, h, 0.02), color, x, h / 2 + 0.04, z, 0, ry, 0));
    if (style === "classical" && kind === "round") {
      hut.add(part(box(0.3, 0.05 + d, 0.26), STONES, 0, 0.04 - (0.05 + d) / 2, 0));
      hut.add(part(box(0.26, 0.1, 0.22), LIMED[k % 3], 0, 0.09, 0));                         // väggarna lägre
      rag(0.09, 0.15, -0.085, -0.1, LIMED[k % 3]); rag(0.06, 0.13, 0.1, 0.1, LIMED[k % 3]);  // kvarstående väggstycken
      hut.add(part(box(0.06, 0.095, 0.02), DARK, 0, 0.088, 0.111));
      hut.add(beam([-0.12, 0.14, -0.06], [0.11, 0.2, 0.02], R));                              // takstolar
      hut.add(beam([-0.1, 0.14, 0.08], [0.14, 0.05, -0.04], R));
      for (const [x, z, ry] of [[0.17, 0.05, 0.4], [-0.16, 0.1, 1.2], [0.05, -0.15, 2]])      // nedfallet tegel
        hut.add(part(box(0.04, 0.012, 0.03), charred(TILES[k % 3], 0.45), x, 0.046, z, 0.2, ry, 0.1));
    } else if (style === "classical") {
      hut.add(part(box(0.32, 0.04 + d, 0.52), STONES, 0, 0.04 - (0.04 + d) / 2, 0));
      hut.add(part(box(0.3, 0.03, 0.5), MARBLED, 0, 0.055, 0));
      hut.add(part(box(0.27, 0.03, 0.47), MARBLED, 0, 0.085, 0));
      hut.add(part(box(0.15, 0.09, 0.28), LIMED[k % 3], 0, 0.145, -0.04));                    // cellan lägre
      hut.add(part(box(0.05, 0.08, 0.01), DARK, 0, 0.14, 0.101));
      // kolonnerna: några står kvar hela, andra är avbrutna
      const cols = [[-0.115, -0.2], [-0.115, -0.067], [-0.115, 0.067], [-0.115, 0.2], [0.115, -0.2], [0.115, -0.067], [0.115, 0.067], [0.115, 0.2], [-0.04, 0.2], [0.04, 0.2]];
      cols.forEach(([x, z], n) => {
        const h = [0.14, 0.06, 0.14, 0.09, 0.03, 0.14, 0.05, 0.14, 0.1, 0.14][n];
        hut.add(part(cyl(0.014, 0.016, h, 6), MARBLED, x, 0.1 + h / 2, z));
      });
      hut.add(part(box(0.06, 0.03, 0.48), MARBLED, -0.115, 0.255, 0));                       // bjälklaget kvar på ena sidan
      hut.add(beam([-0.12, 0.27, -0.15], [0.12, 0.1, -0.05], R));
      hut.add(beam([-0.12, 0.27, 0.12], [0.02, 0.1, 0.24], R));
      for (const [x, z] of [[0.16, -0.12], [0.18, 0.1], [0, 0.3]]) hut.add(part(cyl(0.015, 0.015, 0.05, 6), MARBLED, x, 0.05, z, 0, 0, Math.PI / 2));   // nedfallna kolonntrummor
    } else if (kind === "round") {
      hut.add(part(cyl(0.165, 0.18, 0.05 + d, 8), STONES, 0, 0.04 - (0.05 + d) / 2, 0));
      hut.add(part(cyl(0.15, 0.16, 0.07, 8), WALLS[k % 3], 0, 0.075, 0));                    // väggarna nedbrunna
      rag(0.08, 0.12, -0.1, -0.1, WALLS[k % 3], 0.8); rag(0.07, 0.1, 0.12, -0.06, WALLS[k % 3], -0.9);
      hut.add(part(box(0.07, 0.07, 0.02), DARK, 0, 0.075, 0.155));
      hut.add(beam([0, 0.04, 0], [0.04, 0.3, -0.03], R, 0.008));                                // mittstolpen, lutande
      for (const a of [0.4, 2.5, 4.4]) hut.add(beam([Math.cos(a) * 0.15, 0.11, Math.sin(a) * 0.15], [0.03, 0.27, -0.02], R, 0.006));
    } else {
      hut.add(part(box(0.44, 0.05 + d, 0.24), STONES, 0, 0.04 - (0.05 + d) / 2, 0));
      hut.add(part(box(0.4, 0.07, 0.2), WALLS[k % 3], 0, 0.075, 0));
      rag(0.12, 0.12, -0.12, -0.09, WALLS[k % 3]); rag(0.08, 0.1, 0.14, 0.09, WALLS[k % 3]);
      hut.add(part(box(0.07, 0.07, 0.02), DARK, 0.06, 0.075, 0.105));
      for (const [x, both] of [[-0.19, true], [0, false], [0.19, true]]) {                     // takstolar, en del nedbrunna
        hut.add(beam([x, 0.11, -0.1], [x, 0.3, 0], R));
        if (both) hut.add(beam([x, 0.11, 0.1], [x, 0.3, 0], R));
      }
      hut.add(beam([-0.2, 0.3, 0], [0.2, 0.12, 0.02], R, 0.01));                                // takåsen har fallit ned i ena änden
    }
  };
  // eldstaden: i mitten, eller med en flod på den torra platsen närmast mitten
  slots.forEach(([a, r, s, kind], k) => {
    const hut = new THREE.Group();
    const [hx, hz] = polar(a, r);
    const { base, drop } = footing(hx, hz, (kind === "long" ? 0.26 : 0.18) * s * HUT_SCALE);
    const d = drop / (s * HUT_SCALE);
    if (ruined) ruinedHut(hut, style, kind, k, d);
    else if (style === "classical" && kind === "round") {
      hut.add(part(box(0.3, 0.05 + d, 0.26), C.fireStones, 0, 0.04 - (0.05 + d) / 2, 0));       // stengrund
      hut.add(part(box(0.26, 0.15, 0.22), LIME[k % 3], 0, 0.115, 0));                         // kalkade väggar
      const roof = part(cone(0.19, 0.085, 4), TILES[k % 3], 0, 0.232, 0, 0, Math.PI / 4, 0);    // valmat tegeltak
      roof.scale.set(1.25, 1, 1.05);
      hut.add(roof);
      hut.add(part(box(0.06, 0.095, 0.02), DARK, 0, 0.088, 0.111));                          // dörröppning
      hut.add(part(box(0.04, 0.035, 0.02), DARK, 0.085, 0.14, 0.111));                       // fönster
    } else if (style === "classical") {
      // tempel: trappsteg, cella, kolonner runt om, bjälklag och sadeltak i tegel; gaveln (ingången) mot mitten
      templeRoofGeo ??= (() => {
        const sh = new THREE.Shape([new THREE.Vector2(-0.16, 0), new THREE.Vector2(0.16, 0), new THREE.Vector2(0, 0.075)]);
        return new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }).translate(0, 0, -0.25);
      })();
      hut.add(part(box(0.32, 0.04 + d, 0.52), C.fireStones, 0, 0.04 - (0.04 + d) / 2, 0));     // grund
      hut.add(part(box(0.3, 0.03, 0.5), MARBLE, 0, 0.055, 0));                               // trappsteg
      hut.add(part(box(0.27, 0.03, 0.47), MARBLE, 0, 0.085, 0));
      hut.add(part(box(0.15, 0.13, 0.28), LIME[k % 3], 0, 0.165, -0.04));                     // cella
      for (const x of [-0.115, 0.115]) for (const z of [-0.2, -0.067, 0.067, 0.2]) hut.add(part(cyl(0.014, 0.016, 0.14, 6), MARBLE, x, 0.17, z));
      for (const x of [-0.04, 0.04]) hut.add(part(cyl(0.014, 0.016, 0.14, 6), MARBLE, x, 0.17, 0.2));
      hut.add(part(box(0.28, 0.03, 0.48), MARBLE, 0, 0.255, 0));                              // bjälklag
      hut.add(part(templeRoofGeo, TILES[k % 3], 0, 0.27, 0));
      hut.add(part(box(0.05, 0.08, 0.01), DARK, 0, 0.14, 0.101));                             // cellans dörr
    } else if (kind === "round") {
      hut.add(part(cyl(0.165, 0.18, 0.05 + d, 8), C.fireStones, 0, 0.04 - (0.05 + d) / 2, 0));   // stengrund
      hut.add(part(cyl(0.15, 0.16, 0.14, 8), WALLS[k % 3], 0, 0.11, 0));
      hut.add(part(cone(0.235, 0.22, 8), THATCH[k % 3], 0, 0.29, 0));                         // tak med takskägg
      hut.add(part(cyl(0.006, 0.008, 0.07, 4), WOOD, 0, 0.42, 0));                           // stolpe genom taket
      hut.add(part(box(0.07, 0.1, 0.02), DARK, 0, 0.09, 0.155));                             // dörröppning
    } else {
      // långhus: väggar på längden, sadeltak (prisma) med utskjutande takfot, dörr mot mitten
      longRoofGeo ??= (() => {
        const sh = new THREE.Shape([new THREE.Vector2(-0.16, 0), new THREE.Vector2(0.16, 0), new THREE.Vector2(0, 0.17)]);
        return new THREE.ExtrudeGeometry(sh, { depth: 0.46, bevelEnabled: false }).translate(0, 0, -0.23).rotateY(Math.PI / 2);
      })();
      hut.add(part(box(0.44, 0.05 + d, 0.24), C.fireStones, 0, 0.04 - (0.05 + d) / 2, 0));    // stengrund
      hut.add(part(box(0.4, 0.13, 0.2), WALLS[k % 3], 0, 0.105, 0));
      hut.add(part(longRoofGeo, THATCH[k % 3], 0, 0.17, 0));
      hut.add(part(box(0.07, 0.1, 0.02), DARK, 0.06, 0.09, 0.105));                          // dörröppning
      for (const ex of [-0.21, 0.21]) hut.add(part(box(0.012, 0.06, 0.012), WOOD, ex, 0.37, 0, 0, 0, ex > 0 ? -0.5 : 0.5));   // korsade gavelstolpar
    }
    hut.position.set(hx, base, hz);
    hut.rotation.y = Math.PI / 2 - a + Math.PI;   // dörren mot mitten
    hut.scale.setScalar(s * HUT_SCALE);
    g.add(hut);
    const door = (kind === "long" ? 0.13 : 0.17) * s * HUT_SCALE;
    if (!river) path(0.07 * Math.cos(a), 0.07 * Math.sin(a), hx - Math.cos(a) * door, hz - Math.sin(a) * door);   // stig till eldstaden
  });
  // eldstad mitt i byn med rök
  const [fx, fz] = firePos, fy = at(fx, fz);
  for (let k = 0; k < 7; k++) { const a = k * Math.PI * 2 / 7; g.add(part(ico(0.026), STONES, fx + Math.cos(a) * 0.065, fy + 0.04, fz + Math.sin(a) * 0.065)); }
  if (ruined) g.add(part(cyl(0.05, 0.055, 0.012, 7), C.charred, fx, fy + 0.026, fz));   // kall aska
  else g.add(part(cone(0.035, 0.08, 5), C.fire, fx, fy + 0.07, fz));
  if (!ruined) [[0.16, 0.035, 0.55], [0.26, 0.05, 0.38], [0.38, 0.065, 0.2]].forEach(([y, rad, op], k) => {
    const puff = new THREE.Mesh(ico(rad), new THREE.MeshStandardMaterial({ color: C.hearthSmoke, transparent: true, opacity: op, depthWrite: false, flatShading: true }));
    puff.position.set(fx + 0.012 * k, fy + y, fz - 0.01 * k);
    g.add(puff);
  });
  // brunn: stenring med vatten, två stolpar och en tvärslå
  // (inte om floden rinner där: då hämtas vattnet ur floden)
  if (!wet(...polar(1.9, 0.36), 0.08)) { const [x, z] = polar(1.9, 0.36), y = at(x, z);
    g.add(part(cyl(0.06, 0.065, 0.06, 8), ruined ? sooty(C.well) : C.well, x, y + 0.03, z));
    g.add(part(cyl(0.045, 0.045, 0.005, 8), C.wellWater, x, y + 0.061, z));
    if (ruined) {   // ena stolpen avbränd, slån nedfallen
      g.add(part(cyl(0.007, 0.007, 0.13, 4), WOODEN, x - 0.055, y + 0.1, z));
      g.add(part(cyl(0.007, 0.008, 0.05, 4), WOODEN, x + 0.055, y + 0.06, z));
      g.add(beam([x - 0.05, y + 0.16, z], [x + 0.08, y + 0.01, z + 0.04], WOODEN, 0.006));
    } else {
      for (const o of [-0.055, 0.055]) g.add(part(cyl(0.007, 0.007, 0.13, 4), WOOD, x + o, y + 0.1, z));
      g.add(part(box(0.13, 0.012, 0.012), WOOD, x, y + 0.165, z));
    } }
  // vedtrave: staplade stockar
  if (!wet(...polar(0.92, 0.8), 0.08)) { const [x, z] = polar(0.92, 0.8), y = at(x, z), rot = -0.92;
    const pile = new THREE.Group();
    [[-0.04, 0.012], [0, 0.012], [0.04, 0.012], [-0.02, 0.036], [0.02, 0.036], [0, 0.06]].forEach(([px, py]) =>
      pile.add(part(cyl(0.013, 0.013, 0.12, 6), WOODEN, px, py, 0, Math.PI / 2, 0, 0)));
    pile.position.set(x, y, z); pile.rotation.y = rot; g.add(pile); }
  // torkställning med en uppspänd hud
  if (!wet(...polar(2.95, 0.8), 0.08)) { const [x, z] = polar(2.95, 0.8), y = at(x, z);
    const rack = new THREE.Group();
    for (const o of [-0.07, 0.07]) rack.add(part(cyl(0.007, 0.008, 0.16, 4), WOODEN, o, 0.08, 0));
    if (!ruined) {   // huden och slån har brunnit upp
      rack.add(part(box(0.16, 0.01, 0.01), WOOD, 0, 0.155, 0));
      rack.add(part(box(0.1, 0.09, 0.006), C.hide, 0, 0.1, 0));
    }
    rack.position.set(x, y, z); rack.rotation.y = Math.PI / 2 - 2.95; g.add(rack); }
  // staketstycke: några stolpar och en slå
  if (![4.7, 4.86, 5.02].some(a => wet(...polar(a, 0.84), 0.03))) { for (let k = 0; k < 5; k++) {
      const a = 4.7 + k * 0.08, [x, z] = polar(a, 0.84), h = ruined ? [0.06, 0.03, 0.08, 0, 0.045][k] : 0.09;
      if (h) g.add(part(cyl(0.007, 0.008, h, 4), WOODEN, x, at(x, z) + h / 2, z));
    }
    const [x, z] = polar(4.86, 0.84);
    if (!ruined) g.add(part(box(0.012, 0.01, 0.34), WOOD, x, at(x, z) + 0.07, z, 0, -4.86, 0)); }
  // flaggstång (på torr mark om en flod rinner genom byn)
  const fa = [5.85, 5.45, 0.15, 1.3, 2.1, 3.6].find(a => !wet(...polar(a, 0.72), 0.1)) ?? 5.85;
  const [px, pz] = polar(fa, 0.72), py = at(px, pz);
  if (ruined) {   // flaggstången avbränd, flaggan borta
    g.add(part(cyl(0.01, 0.012, 0.14, 4), WOODEN, px, py + 0.09, pz));
    return g;
  }
  g.add(part(cyl(0.01, 0.012, 0.6, 4), WOOD, px, py + 0.32, pz));
  const flag = part(box(0.18, 0.1, 0.01), color, px + 0.09, py + 0.56, pz);
  g.add(flag);
  g.userData.flag = flag;
  return g;
}

// Namnskylt under en boning: namnet på mörk botten med en list i spelarens färg, och
// storleken i en ruta i spelarens färg längst till höger. Ritas alltid överst (syns genom
// träd och kullar) och är vänd mot kameran. Skyltarna sparas, så att samma skylt inte ritas om.
const plates = new Map();
// alert: ett rött utropstecken längst till höger (t.ex. när boningen inte bygger något).
// capital: spelarens säte – en liten guldstjärna i skyltens övre vänstra hörn (Gustafs beslut 2026-12-06)
export const PLATE_OUT = 0.86;   // skyltens avstånd från boningens mitt, mot kameran
export function makeNamePlate(name, size, color, alert = false, capital = false) {
  const k = `${name}|${size}|${color}|${alert}|${capital}`;
  if (!plates.has(k)) {
    const S = 2, H = 46 * S, pad = 14 * S, font = `${22 * S}px Marcellus, Georgia, serif`;
    const c = document.createElement("canvas");
    let ctx = c.getContext("2d");
    ctx.font = font;
    const textW = Math.ceil(ctx.measureText(name).width), badge = H - 10 * S;
    const extra = alert ? badge + 5 * S : 0;   // plats för utropstecknet
    const starW = capital ? 10 * S : 0;         // namnet flyttas åt höger för stjärnan
    c.width = pad + starW + textW + pad + badge + 5 * S + extra;
    c.height = H;
    ctx = c.getContext("2d");
    const round = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    round(0, 0, c.width, H, 10 * S);
    ctx.fillStyle = "rgba(12, 20, 28, 0.86)";
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(4 * S, H - 7 * S, c.width - extra - badge - 14 * S, 3 * S);              // list i spelarens färg
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    ctx.fillText(name, pad + starW, H / 2 - 2 * S);
    if (capital) {   // femuddig stjärna i hörnet
      const cx = 12 * S, cy = 12 * S, R = 9 * S, r = 3.8 * S;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r : R; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      ctx.closePath();
      ctx.fillStyle = "#f1c15b"; ctx.fill();
      ctx.lineWidth = 1.5 * S; ctx.strokeStyle = "rgba(12, 20, 28, 0.9)"; ctx.stroke();
    }
    const sizeX = c.width - extra - badge - 5 * S;
    round(sizeX, 5 * S, badge, badge, 7 * S);                                             // storleken
    ctx.fillStyle = color;
    ctx.fill();
    ctx.font = `700 ${21 * S}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    ctx.fillText(String(size), sizeX + badge / 2, H / 2 + 1 * S);
    if (alert) {                                                                           // rött utropstecken
      ctx.beginPath();
      ctx.arc(c.width - 5 * S - badge / 2, H / 2, badge / 2, 0, Math.PI * 2);
      ctx.fillStyle = "#d8352b";
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText("!", c.width - 5 * S - badge / 2, H / 2 + 1 * S);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const material = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    plates.set(k, { material, aspect: c.width / H });
  }
  const { material, aspect } = plates.get(k);
  const sprite = new THREE.Sprite(material);
  const h = 0.3;
  sprite.scale.set(h * aspect, h, 1);
  sprite.renderOrder = 10;
  return sprite;
}

// Stad: hus i en krans runt ett torn med flagga. `size` (1–) ger fler hus.
export function makeCity(color, size = 1) {
  const g = new THREE.Group();
  const WALL = C.walls, ROOF = C.roofs;
  g.add(part(cyl(0.82, 0.86, 0.05, 6), C.plaza, 0, 0.025, 0, 0, Math.PI / 6));     // torg/grund
  const houses = Math.min(8, 3 + size);
  for (let k = 0; k < houses; k++) {
    const a = (k / houses) * Math.PI * 2 + 0.3, r = 0.5 + (k % 2) * 0.08;
    const w = 0.17 + (k % 3) * 0.03, h = 0.14 + (k % 2) * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const house = new THREE.Group();
    house.add(part(box(w, h, w * 1.2), WALL[k % 3], 0, h / 2 + 0.05, 0));
    const roof = part(cone(w * 0.82, 0.13, 4), ROOF[k % 3], 0, h + 0.05 + 0.065, 0, 0, Math.PI / 4);
    roof.scale.set(1, 1, 1.2);
    house.add(roof);
    house.position.set(x, 0, z);
    house.rotation.y = -a;
    g.add(house);
  }
  g.add(part(cyl(0.13, 0.15, 0.42, 6), C.tower, 0, 0.26, 0));                        // torn
  g.add(part(cone(0.17, 0.18, 6), color, 0, 0.56, 0));
  g.add(part(cyl(0.008, 0.008, 0.3, 4), DARK, 0, 0.78, 0));                           // flaggstång
  const flag = part(box(0.16, 0.09, 0.008), color, 0.08, 0.88, 0);
  g.add(flag);
  g.userData.flag = flag;
  return g;
}
