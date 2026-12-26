// Spelets färger och material på ett ställe. Ändra en färg här så ändras den överallt.
// Terrängtypernas och resursernas egna färger står i src/shared/terrain.js och resources.js
// (look), spelarnas färger i src/shared/rules.js (PLAYER_COLORS). Listor med flera färger
// betyder att varje sak slumpar en av dem, så att det inte ser likadant ut överallt.
import * as THREE from "three";

// Hela spelets färgton: 1 = oförändrat. Gäller allt som ritas med ljus och skugga (terräng,
// figurer, boningar, resurser, himmel), men inte markeringar, gränser, skyltar och knappar.
//   saturation  mättnad: under 1 blekare, över 1 klarare färger
//   brightness  ljushet: under 1 mörkare, över 1 ljusare
//   warmth      under 0 kallare (blåare), över 0 varmare (gulare), t.ex. ±0,05
export const TONE = { saturation: 1, brightness: 1, warmth: 0 };

export const COLORS = {
  // himmel, ljus och hav (scene.js)
  scene: {
    sky: 0xa9cde3,
    skyLight: 0xeaf4ff, groundLight: 0x5b4a36,   // ljuset ovanifrån och det som studsar från marken
    sun: 0xfff0d6,
    sea: 0x266da6, seaFloor: 0x2f729c,   // havet utanför kartan, samma blå som djupt hav
  },
  // terrängens detaljer (terrain.js)
  terrain: {
    flowers: [0xf4e27a, 0xffffff, 0xe9a0c8],
    trunk: 0x6b4a2c,
    boat: 0x7a5233, boatInner: 0x5a3b22, oar: 0xa07a4e,   // liten roddbåt bredvid en bro
    pines: [0x2f6b3a, 0x376f3c, 0x2c6034],
    leaves: [0x5c9a3e, 0x6aa244, 0x7aa84a],
    hillRock: 0x8e8a82, hillGrass: 0x93a257,    // kullarnas yta: sten uppe, gräs vid foten
    hillStones: [0x8e8a82],   // samma färg som kullen, hillRock (Gustafs önskemål 2026-12-19)
    hillTufts: [0x55732f, 0x617f35, 0x4b6829],
    tundraTufts: [0x8d8f5f, 0x9a9466, 0x7f8656],
    rock: 0x9a968c,
    ice: [0xf6fafb, 0xeaf2f5, 0xdfe9ee],
    mountain: [0x7d786e, 0x86817a, 0x726d64], snowCap: 0xf3f3ef,
    riverBank: 0x7d6a4c,                          // fårans slänter längs floden (lera)
    river: 0x8accea,                              // om FEATURES.river.look.color saknas
    road: 0x8a7148, bridge: 0x7d5c3a, bridgeRail: 0x5a3f26,             // vägar (grus) och broar (trä)
    stoneBridge: 0xa49d94, stoneBridgeRail: 0x878078,                    // stenbroar: samma form i stenfärg (2026-12-18)
    shallowWater: 0x8fe0e4, foam: 0xf2fbfd,   // grunt vatten och skum vid stranden (2026-12-22)
    waterFallback: 0x3c8fbf, landFallback: 0x9a9a8e,   // om en terrängtyp saknar färger
    gridLines: 0x1d2a14,
    unexplored: [0xe3d5b4, 0xdccdab, 0xe8dbbd], unexploredGlow: 0x5e5444,
    // dunkel (Gustafs val 2026-12-22, förut blåare): nästan svart och ofärgad, så att kustvatten i dunklet inte liknar djupt hav.
    // Ljusheten gånger light plus lift, med andelen color kvar av den egna färgen
    fog: { light: 0.09, lift: 0.004, color: 0.035 },
  },
  // figurerna (models.js)
  figure: {
    skin: 0xe2b48c, wood: 0x7a5230, dark: 0x3b3026, metal: 0xc3c7cc, cloth: 0xefe6d2,
    raft: 0x96693c, raftEnd: 0xc9a77a,   // flotte för arbetare på kustvatten
    hood: 0x5b6b3a, fur: 0x7a5536, hair: 0x3a2616, clubKnots: 0x5c3c22, quiver: 0x6b4a2c,
    horse: 0x8a5a36, mane: 0x3d2a1b, apron: 0x8a6a45, dust: 0xc9b99a,
    flint: 0x9a9b93, lashing: 0x7a5232,   // flintyxans blad och surrningen kring det
    torchWrap: 0x3b2a1c, torchFlame: 0xff7a1a, torchCore: 0xffd54a,   // facklan när en figur bränner något
  },
  // boningar och städer (models.js)
  city: {
    hutWalls: [0x9c7a52, 0x8f6f49, 0xa58258], thatch: [0xcfae62, 0xc4a257, 0xd6b76c],
    trampled: 0x9d8f68, fireStones: 0x8a8680, fire: 0xe8833a,
    path: 0xb3a47c, hearthSmoke: 0xdcd6cc, well: 0x7d7a74, wellWater: 0x3f6f8f, hide: 0xc9a77a,   // boningens detaljer (2026-12-11)
    palisade: 0x8b6a44, palisadeTip: 0x6a4b2c, palisadeRail: 0x5e4329,   // pallisaden (trämur) runt boningen
    stoneWall: 0xd9d3c3, stoneWallTop: 0xc4beb0, stoneWallGate: 0x5e4329,   // stenmuren och stenfästningen: samma färg som resursen sten (2026-12-19)
    rampartBurnt: 0x4a4238,   // sotig vall runt en nedbränd träfästning
    rampart: 0x7f6f4c,   // jordvallen under träfästningens mur
    dust: 0xb8a684,   // dammolnet runt en figur som arbetar eller förskansar sig
    charred: 0x1f1b18, ember: 0x4a2a1c, smoke: 0x8c8c8c,   // ruiner efter en förstörd förädling
    walls: [0xe3d4b2, 0xd9c7a0, 0xeadcc0], roofs: [0xa64632, 0x9a5a34, 0xb05a3c],
    plaza: 0xb8a988, tower: 0xd6c6a2,
    crop: 0xd6c069, cropRow: 0xbfa553,   // småbrukens mogna åkrar (fält inom gränsen) och deras ränder
    cropGreen: 0x9cb956, cropGreenRow: 0x86a447,   // gröna åkrar
    trunk: 0x6b4a2e, leaves: 0x4f7d3b,   // trädet vid stugan
  },
  // resursernas modeller och staketet på förädlade rutor (resources.js)
  resource: {
    band: 0x8a5a2b, horn: 0xd9c8a6, tail: 0xf2ece0, splash: 0xffffff, fence: 0x8a5e34,
    fallback: 0xcccccc,
  },
  // byggnaderna på förädlade rutor (resources.js)
  building: {
    plot: 0x9b7b4c, fence: 0x8a5e34, barn: 0xa8452f, roofDark: 0x6b3f26, hay: 0xe0bd4f, furrow: 0x7a9a3e,
    hide: 0xd8c3a0, door: 0x2b2118, logs: 0x8a5a33, roofLog: 0x5e7a3a, stump: 0xb08a5a, metal: 0x6a6f75,
    pit: 0x6f6a60, cut: 0xd2cdc2, rockHill: 0x7d7a74,
  },
  // markeringar på kartan (markers.js)
  marker: {
    reach: 0xfffbe0, attack: 0xe0412f, footRing: 0xffcc22, footRingEdge: 0x3a2606, moveGlow: 0xa8ec7a,
  },
};

// Ytor: hur matt eller blank något är. Lågpolygonstilen har platta ytor (flatShading).
export const SURFACES = {
  ground: { roughness: 0.95, metalness: 0 },      // terräng
  figure: { roughness: 0.85, metalness: 0 },      // figurer och boningar
  torso: { roughness: 0.85, metalness: 0, flatShading: false },   // figurernas överkroppar: mjukt rundade
  prop: { roughness: 0.8, metalness: 0 },         // resurser och staket
  water: { roughness: 0.35, metalness: 0.05 },    // floder och hav
  metal: { roughness: 0.3, metalness: 0.35 },      // blank metall (kopparns tackor); utan miljökarta blir hög metalness mörk
  shine: { roughness: 0.34, metalness: 0.8, flatShading: false, envMapIntensity: 0.95 },   // polerad metall som speglar himlen (kopparvapen), se skyGlow
};

// Det polerad metall speglar: en liten påhittad omgivning med ljus himmel, solen (samma håll som i scene.js), ett mjukt motljus och ljusa
// stråk under horisonten. Kameran ser snett uppifrån, så lodräta ytor (harnesk, klinga) speglar nedåt: utan stråken blev de jämnt mörka.
// Så glimmar något hur kameran än står (Gustafs önskemål 2026-12-20).
let glow = null;
function skyGlow() {
  if (glow) return glow;
  const w = 128, h = 64, data = new Uint16Array(w * h * 4), half = THREE.DataUtils.toHalfFloat, v = new THREE.Vector3();
  const spots = [[-0.55, 1.2, 0.6, 13, 0.955], [0.7, 0.9, -0.7, 1.2, 0.75]]
    .map(([x, y, z, power, edge]) => ({ dir: new THREE.Vector3(x, y, z).normalize(), power, edge }));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    // riktningen för bildpunkten, som three läser en equirektangulär bild (v = 0 längst ned)
    const phi = ((i + 0.5) / w - 0.5) * Math.PI * 2, y = Math.sin(((j + 0.5) / h - 0.5) * Math.PI), r = Math.sqrt(1 - y * y);
    v.set(Math.cos(phi) * r, y, Math.sin(phi) * r);
    const up = Math.max(0, Math.min(1, y * 1.6 + 0.35));
    const streak = y < 0.25 ? 2.2 * Math.max(0, Math.cos(phi * 5 + 0.6)) ** 10 * Math.min(1, (0.25 - y) * 4) * Math.max(0, 1 + y * 0.6) : 0;
    let c = [0.22 + 0.75 * up + streak, 0.18 + 0.75 * up + streak * 0.93, 0.14 + 0.78 * up + streak * 0.8];
    for (const s of spots) { const k = Math.max(0, (v.dot(s.dir) - s.edge) / (1 - s.edge)); c = c.map((x, n) => x + s.power * k * [1, 0.95, 0.84][n]); }
    data.set([...c.map(half), half(1)], (j * w + i) * 4);
  }
  glow = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping, THREE.RepeatWrapping,
    THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter);
  glow.needsUpdate = true;
  return glow;
}

// En färg med spelets färgton (TONE). Ger ett hextal.
const neutral = () => TONE.saturation === 1 && TONE.brightness === 1 && TONE.warmth === 0;
const hsl = {};
export function tone(hex) {
  if (neutral()) return hex;
  const c = new THREE.Color(hex).getHSL(hsl);
  const out = new THREE.Color().setHSL(c.h, Math.min(1, c.s * TONE.saturation), Math.min(1, c.l * TONE.brightness));
  out.r = Math.min(1, out.r * (1 + TONE.warmth)); out.b = Math.min(1, out.b * (1 - TONE.warmth));
  return out.getHex();
}

// Material med ljus och skugga, i spelets färgton. Lika material delas (samma färg och yta).
// extra: övriga inställningar (t.ex. vertexColors); då delas materialet inte.
// Material vars färg anges per sak (instanser, hörnfärger) ska ha vit grundfärg: vitt tonas inte,
// eftersom sakernas egna färger redan tonas.
const cache = new Map();
export function material(color, surface = "ground", extra = null) {
  const make = () => new THREE.MeshStandardMaterial({ color: color === 0xffffff ? color : tone(color), flatShading: true, ...SURFACES[surface], ...(surface === "shine" ? { envMap: skyGlow() } : {}), ...extra,
    ...(extra?.emissive != null ? { emissive: tone(extra.emissive) } : {}) });
  if (extra) return make();
  const key = `${color}|${surface}`;
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

// Figurer och boningar märker sina synliga bildpunkter (stencil = 1). Gränserna ritas ovanpå
// terrängen men inte där (borders.js), så att en gräns aldrig går genom en figur.
export const PIECE_STENCIL = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp };

// Platt, självlysande material för markeringar och gränser (utan ljus och färgton)
export function overlayMaterial(color, opacity, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...extra });
}

// En bildruta räknas som högst så många millisekunder i animationerna (tween i animate.js, setAfloat i models.js)
export const MAX_FRAME = 50;
