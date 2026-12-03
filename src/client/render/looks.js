// Figurernas utseende, en rad per enhetstyp. Här byts figurer mot snyggare modeller, en i taget.
//
// Fält per typ:
//   build   procedurmodellen i models.js (namnet på dess byggfunktion) – används alltid som reserv
//   model   sökväg till en 3D-modell i glTF-format (.glb), t.ex. "assets/units/warrior.glb".
//           När filen har laddats ersätter den procedurmodellen; tills dess (eller om den inte
//           går att ladda) visas procedurmodellen. null = bara procedurmodellen.
//   scale   storlek på modellfilen (procedurmodellerna är ungefär 0,6 höga)
//   tint    namn på material i modellfilen som ska få spelarens färg (t.ex. kläder eller sköld)
//
// Modellfilernas animationer (t.ex. "gå", "anfall") sparas på figuren (userData.clips) så att
// de kan spelas upp senare.

export const UNIT_LOOKS = {
  warrior: { build: "warrior", model: null, scale: 1, tint: "Spelarfarg" },
  worker: { build: "worker", model: null, scale: 1, tint: "Spelarfarg" },
  settler: { build: "settler", model: null, scale: 1, tint: "Spelarfarg" },
};

export const unitLook = type => UNIT_LOOKS[type] ?? { build: type, model: null };
