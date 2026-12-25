// Figurernas utseende, en rad per enhetstyp. Här byts figurer mot snyggare modeller, en i taget.
//
// Fält per typ:
//   build   procedurmodellen i models.js (namnet på dess byggfunktion) – används alltid som reserv
//   model   sökväg till en 3D-modell i glTF-format (.glb), t.ex. "assets/units/warrior.glb".
//           När filen har laddats ersätter den procedurmodellen; tills dess (eller om den inte
//           går att ladda) visas procedurmodellen. null = bara procedurmodellen.
//   scale   storlek på modellfilen (procedurmodellerna är ungefär 0,6 höga)
//   tint    namn på material i modellfilen som ska få spelarens färg (t.ex. kläder eller sköld)
//   clips   vilken animation i modellfilen som spelas för varje rörelse (se motions.js):
//           idle = står, walk = går, attack = anfaller, work = arbetar. En rörelse som saknas
//           spelas inte (figuren står still); förflyttningen (hoppet fram, utfallet) sker ändå.

export const UNIT_LOOKS = {
  warrior: { build: "warrior", model: null, scale: 1, tint: "Spelarfarg",
    clips: { idle: "Idle", walk: "Walk", attack: "Attack" } },
  archer: { build: "archer", model: null, scale: 1, tint: "Spelarfarg",
    clips: { idle: "Idle", walk: "Walk", attack: "Shoot" } },
  worker: { build: "worker", model: null, scale: 1, tint: "Spelarfarg",
    clips: { idle: "Idle", walk: "Walk", work: "Work" } },
  settler: { build: "settler", model: null, scale: 1, tint: "Spelarfarg",
    clips: { idle: "Idle", walk: "Walk" } },
};

// Civilisationsspecifikt utseende (Gustafs beslut 2026-12-04: tas höjd för nu, fylls på senare).
// Per civilisation (nyckel i src/shared/civs.js): units = rader som ersätter fälten i UNIT_LOOKS för
// en typ (t.ex. en egen modellfil eller procedurmodell), settlement = boningens utseende. Allt som
// saknas här tas från standardutseendet. Exempel:
//   rome: { units: { warrior: { build: "legionary", model: "assets/units/rome/warrior.glb" } },
//           settlement: { build: "villa" } },
// En egen procedurmodell (build) läggs till i BUILDERS (enheter) eller SETTLEMENT_BUILDERS (boningar)
// i models.js; rörelserna (motions.js) följer enhetstypen, så en ny modell behöver samma leder
// (legL, legR, armR, …) eller egna klipp i modellfilen.
export const CIV_LOOKS = {
  sweden: {},
  england: {},
  france: {},
  rome: {},
};

// Egna enheter med eget namn och bonus (t.ex. hopliten) ligger i src/shared/civunits.js, inte här.

// Hudfärg och hårfärg per folkgrupp (Gustafs val 2026-12-22): skin = hudton, hair = hårnyanser; varje enhet får en av dem efter
// sitt nummer och behåller den. Bara färger, samma figurer för alla.
const PEOPLES = {
  nordic: { skin: 0xf0c8a6, hair: [0xe3bf6a, 0xcfa650], civs: ["sweden", "vikings"] },
  english: { skin: 0xf2caad, hair: [0xb5522a, 0x9c4322], civs: ["england"] },
  french: { skin: 0xe8bd96, hair: [0x9a6b3e, 0x865a33], civs: ["france", "usa"] },
  mediterranean: { skin: 0xcf9e70, hair: [0x3f2a1b, 0x1f1814], civs: ["rome", "greece", "spain", "byzantium"] },
  middleEast: { skin: 0xc08d60, hair: [0x1f1814, 0x38251a], civs: ["ottoman"] },
  africa: { skin: 0x8b5d3b, hair: [0x14100d], civs: ["egypt", "zulu"] },
  eastAsia: { skin: 0xe8c48a, hair: [0x17130f], civs: ["china", "japan"] },
  steppe: { skin: 0xc9955f, hair: [0x17130f], civs: ["mongolia"] },
  mesoamerica: { skin: 0xa9683f, hair: [0x17130f], civs: ["aztec"] },
};
const PEOPLE_OF = Object.fromEntries(Object.values(PEOPLES).flatMap(p => p.civs.map(c => [c, p])));
// Färgerna för enheten med numret id i civilisationen civ; null utan civilisation (standardfärgerna i palette.js)
export function peopleLook(civ, id = 0) {
  const p = PEOPLE_OF[civ];
  if (!p) return null;
  const n = [...String(id ?? 0)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return { skin: p.skin, hair: p.hair[n % p.hair.length] };
}

// Standardutseendet för boningar
export const SETTLEMENT_LOOK = { build: "huts" };

// Utseendet för en enhetstyp, för civilisationen civ (eller standard om civ saknas)
export const unitLook = (type, civ = null) => {
  const base = UNIT_LOOKS[type] ?? { build: type, model: null };
  const own = CIV_LOOKS[civ]?.units?.[type];
  return own ? { ...base, ...own } : base;
};
// Utseendet för en boning, för civilisationen civ
export const settlementLook = (civ = null) => ({ ...SETTLEMENT_LOOK, ...(CIV_LOOKS[civ]?.settlement ?? {}) });
