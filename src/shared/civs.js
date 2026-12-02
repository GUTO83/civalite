// Civilisationer. Varje spelare väljer en i lobbyn, och en civilisation kan bara väljas
// av en spelare per spel. Än så länge är de lika; egenskaper som påverkar spelet
// (bonusar, egna enheter, stadsnamn) läggs till här senare.

export const CIVS = {
  sweden: { name: "Sverige" },
  england: { name: "England" },
  russia: { name: "Ryssland" },
  rome: { name: "Rom" },
};

export const civName = id => CIVS[id]?.name ?? "";
