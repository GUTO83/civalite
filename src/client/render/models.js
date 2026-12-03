// Lågpolygonmodeller för enheter och städer. Varje modell är en Group som står på y = 0
// och är ungefär 0,6 hög; placera den på rutans standHeight. Spelarens färg syns på
// foten, kläderna och flaggorna.
import * as THREE from "three";
import { unitLook } from "./looks.js";

export { PLAYER_COLORS } from "../../shared/game.js";
export const UNIT_TYPES = ["settler", "warrior", "archer", "horseman", "spearman"];

const matCache = new Map();
const mat = color => {
  const k = String(color);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true }));
  return matCache.get(k);
};
const SKIN = 0xe2b48c, WOOD = 0x7a5230, DARK = 0x3b3026, METAL = 0xc3c7cc, CLOTH = 0xefe6d2;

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

// Fot i spelarens färg med en ljus kant, så att det syns vems pjäsen är
function base(color) {
  const g = new THREE.Group();
  g.add(part(cyl(0.3, 0.32, 0.05, 12), DARK, 0, 0.025, 0));
  g.add(part(cyl(0.27, 0.27, 0.06, 12), color, 0, 0.04, 0));
  return g;
}

// En gubbe: ben, kropp i spelarfärg, huvud. Står på y = 0.07 (ovanpå foten).
function figure(color, { x = 0, z = 0, hat = null } = {}) {
  const g = new THREE.Group();
  g.add(part(cyl(0.045, 0.05, 0.14, 5), DARK, -0.035, 0.14, 0));
  g.add(part(cyl(0.045, 0.05, 0.14, 5), DARK, 0.035, 0.14, 0));
  g.add(part(cyl(0.075, 0.1, 0.18, 6), color, 0, 0.29, 0));
  g.add(part(ico(0.065), SKIN, 0, 0.43, 0));
  if (hat === "helmet") g.add(part(cone(0.075, 0.08, 6), METAL, 0, 0.49, 0));
  if (hat === "hood") g.add(part(cone(0.08, 0.12, 6), 0x5b6b3a, 0, 0.5, -0.01));
  if (hat === "cap") g.add(part(cyl(0.07, 0.075, 0.04, 6), CLOTH, 0, 0.48, 0));
  g.position.set(x, 0, z);
  return g;
}

const BUILDERS = {
  // Grottmänniska: bar överkropp, pälshöftskynke, hår och skägg, stor klubba över axeln.
  // Spelarfärgen syns på remmen över bröstet och på bältet.
  warrior(color) {
    const g = new THREE.Group();
    const FUR = 0x7a5536, HAIR = 0x3a2616;
    g.add(part(cyl(0.04, 0.046, 0.14, 6), SKIN, -0.038, 0.14, 0));                      // bara ben
    g.add(part(cyl(0.04, 0.046, 0.14, 6), SKIN, 0.038, 0.14, 0));
    g.add(part(cyl(0.085, 0.115, 0.1, 7), FUR, 0, 0.2, 0));                              // pälshöftskynke
    g.add(part(cyl(0.089, 0.089, 0.026, 8), color, 0, 0.255, 0));                        // bälte
    g.add(part(cyl(0.1, 0.078, 0.17, 7), SKIN, 0, 0.33, 0));                             // bar överkropp
    g.add(part(box(0.03, 0.21, 0.014), color, 0, 0.33, 0.086, 0, 0, 0.62));              // rem över bröstet
    // vänster arm: fäst i axeln (överänden inne i bålen) och hänger lite utåt, med en hand
    g.add(part(ico(0.03), SKIN, -0.088, 0.392, 0));                                       // axel
    g.add(part(cyl(0.026, 0.022, 0.15, 5), SKIN, -0.102, 0.32, 0, 0, 0, -0.18));          // vänster arm
    g.add(part(ico(0.026), SKIN, -0.116, 0.243, 0));                                      // hand
    g.add(part(cyl(0.028, 0.024, 0.14, 5), SKIN, 0.138, 0.345, 0.028, 0, 0, 0.63));       // höger arm mot klubban
    g.add(part(ico(0.03), SKIN, 0.18, 0.29, 0.034));                                     // knytnäve runt handtaget
    g.add(part(ico(0.068), SKIN, 0, 0.465, 0));                                          // huvud
    const hair = part(ico(0.078), HAIR, 0, 0.49, -0.018);                                // rufsigt hår
    hair.scale.set(1.05, 0.85, 1);
    g.add(hair);
    g.add(part(cone(0.05, 0.085, 6), HAIR, 0, 0.405, 0.04, Math.PI, 0, 0));               // skägg
    // klubban: tjock knölig ände uppe, smalt handtag i handen
    const club = new THREE.Group();
    club.add(part(cyl(0.046, 0.018, 0.32, 6), WOOD, 0, 0.16, 0));
    club.add(part(ico(0.05), WOOD, 0, 0.32, 0));
    club.add(part(ico(0.022), 0x5c3c22, 0.04, 0.27, 0.02));
    club.add(part(ico(0.02), 0x5c3c22, -0.035, 0.24, -0.02));
    club.add(part(ico(0.02), 0x5c3c22, 0.01, 0.3, -0.045));
    club.position.set(0.168, 0.252, 0.034);
    club.rotation.z = -0.32;
    g.add(club);
    return [g];
  },
  archer(color) {
    const g = figure(color, { hat: "hood" });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 4, 10, Math.PI), mat(WOOD));
    bow.position.set(0.12, 0.32, 0.04); bow.rotation.set(0, Math.PI / 2, -Math.PI / 2); bow.castShadow = true;
    g.add(bow);
    g.add(part(cyl(0.004, 0.004, 0.32, 3), CLOTH, 0.12, 0.32, 0.04));                 // sträng
    g.add(part(cyl(0.035, 0.03, 0.18, 6), 0x6b4a2c, -0.06, 0.34, -0.08, 0.3, 0, 0.2));  // koger
    return [g];
  },
  spearman(color) {
    const g = figure(color, { hat: "helmet" });
    g.add(part(cyl(0.012, 0.012, 0.66, 5), WOOD, 0.12, 0.36, 0.03));                  // spjut
    g.add(part(cone(0.025, 0.07, 4), METAL, 0.12, 0.72, 0.03));
    g.add(part(box(0.03, 0.22, 0.15), color, -0.11, 0.3, 0.02));                       // avlång sköld
    g.add(part(box(0.034, 0.06, 0.04), METAL, -0.115, 0.3, 0.02));
    return [g];
  },
  horseman(color) {
    const g = new THREE.Group();
    const HORSE = 0x8a5a36, MANE = 0x3d2a1b;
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
  // Arbetare: mössa, förkläde i spelarfärg och en hacka över axeln
  worker(color) {
    const g = figure(color, { hat: "cap" });
    g.add(part(box(0.11, 0.13, 0.012), 0x8a6a45, 0, 0.27, 0.085));                       // förkläde
    const pick = new THREE.Group();
    pick.add(part(cyl(0.011, 0.011, 0.36, 5), WOOD, 0, 0.18, 0));                         // skaft
    pick.add(part(box(0.18, 0.026, 0.026), METAL, 0, 0.35, 0, 0, 0, 0.12));                // hackans blad
    pick.add(part(cone(0.014, 0.05, 4), METAL, 0.1, 0.34, 0, 0, 0, -Math.PI / 2 + 0.1));
    pick.position.set(0.11, 0.2, -0.02);
    pick.rotation.set(0.25, 0, -0.45);
    pick.name = "tool";
    g.add(pick);
    // dammoln vid hackan, syns bara när arbetaren hugger (animateWorker)
    const dust = new THREE.Mesh(ico(0.05), new THREE.MeshBasicMaterial({ color: 0xc9b99a, transparent: true, opacity: 0, depthWrite: false }));
    dust.position.set(0.14, 0.04, 0.2);
    dust.name = "dust";
    g.add(dust);
    g.add(part(cyl(0.024, 0.02, 0.13, 5), SKIN, 0.105, 0.3, 0.02, 0, 0, 0.5));             // arm mot skaftet
    return [g];
  },
  settler(color) {
    const g = new THREE.Group();
    g.add(part(box(0.2, 0.08, 0.3), WOOD, 0.04, 0.17, -0.02));                         // vagnens flak
    for (const [wx, wz] of [[-0.07, 0.08], [0.15, 0.08], [-0.07, -0.12], [0.15, -0.12]])
      g.add(part(cyl(0.055, 0.055, 0.025, 8), DARK, wx, 0.11, wz, 0, 0, Math.PI / 2));   // hjul
    g.add(part(box(0.2, 0.025, 0.03), color, 0.04, 0.215, 0.135));                     // färgad list
    const walker = figure(color, { x: -0.16, z: 0.12, hat: "cap" });
    walker.scale.setScalar(0.85);
    g.add(walker);
    return [g];
  },
};

// En figur: sockel i spelarens färg och figuren ovanpå. Vilken figur står i utseendetabellen
// (looks.js): en modellfil om en sådan har laddats, annars procedurmodellen nedan.
export function makeUnit(type, color) {
  const look = unitLook(type);
  const root = new THREE.Group();
  root.add(base(color));
  const file = look.model ? modelFiles.get(look.model) : null;
  if (file?.status === "ready") {
    const m = file.clone(file.scene);
    m.scale.multiplyScalar(look.scale ?? 1);
    m.traverse(o => {   // spelarens färg på det material looks.js pekar ut
      if (o.isMesh && look.tint && o.material?.name === look.tint) { o.material = o.material.clone(); o.material.color.set(color); }
      if (o.isMesh) o.castShadow = true;
    });
    m.position.y += 0.07;
    root.add(m);
    root.userData.clips = file.clips;
  } else {
    if (look.model && !file) loadModelFile(look.model);
    for (const p of (BUILDERS[look.build ?? type] ?? BUILDERS.warrior)(color)) { p.position.y += 0.07; root.add(p); }
  }
  root.scale.setScalar(1.3);
  root.userData.type = type;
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

// Arbetare som förädlar: hackan lyfts långsamt och slås ned framför arbetaren, och ett litet
// dammoln yr upp vid hugget. t = tid i sekunder, seed sprider takten mellan arbetare.
export function animateWorker(model, t, seed = 0) {
  const tool = model.getObjectByName("tool"), dust = model.getObjectByName("dust");
  if (!tool) return;
  const phase = (t * 0.9 + seed * 0.37) % 1;
  const ease = k => k * k * (3 - 2 * k);
  // 0–0,7: lyfts bakåt; 0,7–0,82: slås ned; sedan vilar den i marken
  const angle = phase < 0.7 ? 0.25 - 1.05 * ease(phase / 0.7)
    : phase < 0.82 ? -0.8 + 1.85 * ((phase - 0.7) / 0.12) : 1.05;
  tool.rotation.x = angle;
  if (dust) {
    const k = phase >= 0.8 ? (phase - 0.8) / 0.2 : -1;
    dust.material.opacity = k < 0 ? 0 : 0.75 * (1 - k);
    dust.scale.setScalar(k < 0 ? 0.3 : 0.4 + 1.1 * k);
    dust.position.y = 0.04 + (k < 0 ? 0 : 0.05 * k);
  }
}
// Hälsostapel bredvid en figur: tre rutor staplade vertikalt som visar hälsan i tredjedelar
// (gröna, gula, röd); tomma rutor är mörka. Stapeln är en bild som alltid vänder sig mot kameran,
// så att den syns från alla håll.
const HP_COLORS = { 3: "#4fbf4a", 2: "#f2c230", 1: "#e0412f" };
const hpMats = new Map();   // antal fulla rutor -> material
function hpMaterial(bars) {
  if (!hpMats.has(bars)) {
    const S = 4, w = 14 * S, h = 40 * S, pad = 2 * S, gap = 1.5 * S;
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(20, 26, 32, 0.92)";
    ctx.beginPath(); ctx.roundRect(0, 0, w, h, 3 * S); ctx.fill();
    const segH = (h - 2 * pad - 2 * gap) / 3;
    for (let k = 0; k < 3; k++) {   // nerifrån och upp
      ctx.fillStyle = k < bars ? HP_COLORS[bars] : "#3a4048";
      ctx.beginPath(); ctx.roundRect(pad, h - pad - (k + 1) * segH - k * gap, w - 2 * pad, segH, 1.5 * S); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    hpMats.set(bars, new THREE.SpriteMaterial({ map: tex, transparent: true }));
  }
  return hpMats.get(bars);
}
export function addHealthBar(model, hp, max) {
  const bars = hp / max > 2 / 3 ? 3 : hp / max > 1 / 3 ? 2 : 1;
  const bar = new THREE.Sprite(hpMaterial(bars));
  bar.scale.set(0.085, 0.24, 1);
  bar.position.set(0.4, 0.24, 0);
  bar.name = "health";
  model.add(bar);
  return bar;
}

// Boningens pjäs: hyddorna (lite vridna efter boningens id) och namnskylten under.
// city: { id, name, size }
export function makeCityPiece(city, color) {
  const root = new THREE.Group();
  const huts = makeSettlement(color);
  huts.rotation.y = (city.id % 6) * Math.PI / 3;
  const plate = makeNamePlate(city.name, city.size, color);
  plate.position.set(0, 0.1, 0.86);
  root.add(huts, plate);
  return root;
}

// Boning: några runda hyddor med halmtak runt en eldstad, och en stång med flagga i
// spelarens färg. Står på y = 0; mitten lämnas fri så att en enhet kan stå där.
export function makeSettlement(color) {
  const g = new THREE.Group();
  const WALLS = [0x9c7a52, 0x8f6f49, 0xa58258], THATCH = [0xcfae62, 0xc4a257, 0xd6b76c];
  g.add(part(cyl(0.8, 0.84, 0.04, 6), 0x9d8f68, 0, 0.02, 0, 0, Math.PI / 6));       // nertrampad mark
  const huts = [[0.4, 0.62, 1], [2.45, 0.66, 0.9], [4.35, 0.62, 1.05]];               // vinkel, avstånd, storlek
  huts.forEach(([a, r, s], k) => {
    const hut = new THREE.Group();
    hut.add(part(cyl(0.15, 0.16, 0.14, 8), WALLS[k], 0, 0.11, 0));
    hut.add(part(cone(0.21, 0.2, 8), THATCH[k], 0, 0.28, 0));
    hut.add(part(box(0.07, 0.1, 0.02), DARK, 0, 0.09, 0.155));                        // dörröppning
    hut.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    hut.rotation.y = Math.PI / 2 - a + Math.PI;                                          // dörren mot mitten
    hut.scale.setScalar(s);
    g.add(hut);
  });
  // eldstad mellan hyddorna
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.add(part(ico(0.025), 0x8a8680, 0.36 + Math.cos(a) * 0.06, 0.05, -0.5 + Math.sin(a) * 0.06)); }
  g.add(part(cone(0.035, 0.08, 5), 0xe8833a, 0.36, 0.08, -0.5));
  // flaggstång vid en av hyddorna
  g.add(part(cyl(0.01, 0.012, 0.6, 4), WOOD, -0.58, 0.32, -0.42));
  const flag = part(box(0.18, 0.1, 0.01), color, -0.49, 0.56, -0.42);
  g.add(flag);
  g.userData.flag = flag;
  return g;
}

// Namnskylt under en boning: namnet på mörk botten med en list i spelarens färg, och
// storleken i en ruta i spelarens färg längst till höger. Ritas alltid överst (syns genom
// träd och kullar) och är vänd mot kameran. Skyltarna sparas, så att samma skylt inte ritas om.
const plates = new Map();
// alert: ett rött utropstecken längst till höger (t.ex. när boningen inte bygger något).
export function makeNamePlate(name, size, color, alert = false) {
  const k = `${name}|${size}|${color}|${alert}`;
  if (!plates.has(k)) {
    const S = 2, H = 46 * S, pad = 14 * S, font = `${22 * S}px Marcellus, Georgia, serif`;
    const c = document.createElement("canvas");
    let ctx = c.getContext("2d");
    ctx.font = font;
    const textW = Math.ceil(ctx.measureText(name).width), badge = H - 10 * S;
    const extra = alert ? badge + 5 * S : 0;   // plats för utropstecknet
    c.width = pad + textW + pad + badge + 5 * S + extra;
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
    ctx.fillText(name, pad, H / 2 - 2 * S);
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
  const WALL = [0xe3d4b2, 0xd9c7a0, 0xeadcc0], ROOF = [0xa64632, 0x9a5a34, 0xb05a3c];
  g.add(part(cyl(0.82, 0.86, 0.05, 6), 0xb8a988, 0, 0.025, 0, 0, Math.PI / 6));     // torg/grund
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
  g.add(part(cyl(0.13, 0.15, 0.42, 6), 0xd6c6a2, 0, 0.26, 0));                        // torn
  g.add(part(cone(0.17, 0.18, 6), color, 0, 0.56, 0));
  g.add(part(cyl(0.008, 0.008, 0.3, 4), DARK, 0, 0.78, 0));                           // flaggstång
  const flag = part(box(0.16, 0.09, 0.008), color, 0.08, 0.88, 0);
  g.add(flag);
  g.userData.flag = flag;
  return g;
}
