// Resurser: allt spelet vet om en resurs, samlat på ett ställe (som terrängtyperna i
// terrain.js). Läses av kartgeneratorn (var resurserna hamnar), reglerna och 3D-ritningen.
//
// Lägga till en resurs: lägg till en rad nedan. Justera en resurs: ändra siffrorna på dess rad.
// Sparade spel påverkas inte av ändrad placering (deras karta är redan skapad).
//
// Fält per resurs:
//   name      namnet i spelet
//   place     var resursen hamnar när kartan skapas:
//               terrains: terrängtyperna (nycklar i TERRAIN) den kan ligga på
//               chance:   andel av de rutorna som får resursen (0–1)
//               coast:    true = bara vattenrutor som ligger intill land
//   yields    vad resursen ger en boning som brukar rutan, utöver terrängen ({ food, production }).
//             Räknas inte till boningar än – det kommer senare.
//   look      utseende: model (form: "sheaf", "fish", "stones", "deer") och color (huvudfärg)
//
// En ruta har högst en resurs. Resurserna prövas i den ordning de står här.

export const RESOURCES = {
  wheat: {
    name: "Vete",
    place: { terrains: ["field"], chance: 0.1 },
    yields: { food: 1 },
    look: { model: "sheaf", color: 0xe0bd4f },
  },
  deer: {
    name: "Vilt",
    place: { terrains: ["forest", "tundra"], chance: 0.1 },
    yields: { food: 1 },
    look: { model: "deer", color: 0x9a6a3e },
  },
  stone: {
    name: "Sten",
    place: { terrains: ["hill"], chance: 0.25 },
    yields: { production: 1 },
    look: { model: "stones", color: 0xa7a39a },
  },
  fish: {
    name: "Fisk",
    place: { terrains: ["water", "lake"], chance: 0.08, coast: true },
    yields: { food: 1 },
    look: { model: "fish", color: 0xc9d6de },
  },
};

export const resourceInfo = r => RESOURCES[r] ?? null;

// Kort text om vad en resurs ger, t.ex. "+1 mat"
export function resourceYieldText(r) {
  const y = RESOURCES[r]?.yields ?? {};
  return [y.food ? `+${y.food} mat` : "", y.production ? `+${y.production} produktion` : ""].filter(Boolean).join(", ");
}
