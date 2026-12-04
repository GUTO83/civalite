// Civilisationer. Varje spelare väljer en i lobbyn, och en civilisation kan bara väljas
// av en spelare per spel. Än så länge är de lika; egenskaper som påverkar spelet
// (bonusar, egna enheter) läggs till här senare. Eget utseende på enheter och boningar per
// civilisation: CIV_LOOKS i src/client/render/looks.js.

// cityNames: namn på boningarna, i den ordning de anläggs.
// flag: flaggan (SVG-innehåll i en ruta 24×24) som fyller civilisationens runda knapp uppe till höger
// (Gustafs beslut 2026-12-04; Rom har purpur).
export const CIVS = {
  sweden: { flag: `<rect width="24" height="24" fill="#006aa7"/><path d="M0 10h24v4H0zM7 0h4v24H7z" fill="#fecc00"/>`,
    name: "Sverige", cityNames: ["Uppsala", "Birka", "Sigtuna", "Skara", "Lund", "Visby", "Kalmar", "Stockholm", "Linköping", "Västerås"] },
  england: { flag: `<rect width="24" height="24" fill="#ffffff"/><path d="M0 10h24v4H0zM10 0h4v24h-4z" fill="#ce1124"/>`,
    name: "England", cityNames: ["London", "York", "Winchester", "Canterbury", "Bristol", "Norwich", "Oxford", "Exeter", "Lincoln", "Chester"] },
  russia: { flag: `<rect width="24" height="8" fill="#ffffff"/><rect y="8" width="24" height="8" fill="#0039a6"/><rect y="16" width="24" height="8" fill="#d52b1e"/>`,
    name: "Ryssland", cityNames: ["Novgorod", "Moskva", "Vladimir", "Pskov", "Smolensk", "Rostov", "Tver", "Suzdal", "Jaroslavl", "Rjazan"] },
  rome: { flag: `<rect width="24" height="24" fill="#6b1f6e"/><text x="12" y="14.6" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="6.4" fill="#e8c14a">SPQR</text>`,
    name: "Rom", cityNames: ["Roma", "Antium", "Cumae", "Neapolis", "Ravenna", "Capua", "Arretium", "Mediolanum", "Ostia", "Tarentum"] },
};

export const civName = id => CIVS[id]?.name ?? "";
