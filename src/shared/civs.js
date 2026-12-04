// Civilisationer. Varje spelare väljer en i lobbyn, och en civilisation kan bara väljas
// av en spelare per spel. Än så länge är de lika; egenskaper som påverkar spelet
// (bonusar, egna enheter) läggs till här senare. Eget utseende på enheter och boningar per
// civilisation: CIV_LOOKS i src/client/render/looks.js.

// cityNames: namn på boningarna, i den ordning de anläggs.
export const CIVS = {
  sweden: { name: "Sverige", cityNames: ["Uppsala", "Birka", "Sigtuna", "Skara", "Lund", "Visby", "Kalmar", "Stockholm", "Linköping", "Västerås"] },
  england: { name: "England", cityNames: ["London", "York", "Winchester", "Canterbury", "Bristol", "Norwich", "Oxford", "Exeter", "Lincoln", "Chester"] },
  russia: { name: "Ryssland", cityNames: ["Novgorod", "Moskva", "Vladimir", "Pskov", "Smolensk", "Rostov", "Tver", "Suzdal", "Jaroslavl", "Rjazan"] },
  rome: { name: "Rom", cityNames: ["Roma", "Antium", "Cumae", "Neapolis", "Ravenna", "Capua", "Arretium", "Mediolanum", "Ostia", "Tarentum"] },
};

export const civName = id => CIVS[id]?.name ?? "";
