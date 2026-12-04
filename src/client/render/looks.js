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
  russia: {},
  rome: {},
};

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
