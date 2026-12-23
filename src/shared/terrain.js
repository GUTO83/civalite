// Terrängtyper: allt spelet vet om en sorts ruta, samlat på ett ställe. Läses av reglerna
// (rörelse, startplatser, avkastning), kartgeneratorn (var typen hamnar) och 3D-ritningen (utseende).
//
// Lägga till en typ: lägg till en rad nedan. Justera en typ: ändra siffrorna på dess rad.
// Sparade spel påverkas inte av ändrad kartplacering (deras karta är redan skapad), men
// rörelse och avkastning gäller direkt även i pågående spel.
//
// Fält per typ:
//   name        namnet i spelet
//   sea         vattenyta (hav eller sjö): ritas som vatten, floder kan mynna där
//   passable    går det att gå på rutan
//   move        rörelsepoäng det kostar att gå in på rutan (bara om passable)
//   food, production   vad rutan ger en boning som brukar den
//   startValue  hur bra rutan är att ha runt sin startplats
//   startTile   får spelare börja på den här typen
//   freshWater  rutan ger färskvatten åt rutorna runt omkring (bra för en boning)
//   defense     försvarsbonus för en figur som anfalls på rutan, 0.25 = +25 % (se combat.js)
//   place       var typen hamnar när kartan skapas (se nedan). Typerna prövas i den ordning
//               de står här; den första som passar vinner. Typen med { fallback: true } blir
//               det som inte passar någon annan. Havet (sea: true) bestäms av kartformen.
//                 elevation: [från, till] – andel av landet räknat från lägst till högst (0–1)
//                 moisture:  [från, till] – andel av landet räknat från torrast till blötast (0–1)
//                 temperature: [från, till] – 0 vid polerna, 1 vid ekvatorn (med lite variation)
//                 poleRows: n – typen täcker de n raderna närmast polerna (havet där blir t.ex. is)
//                 lakes: { landPerLake, size: [minst, högst] } – sjöar: vatten som är instängt av
//                   land, och dessutom en sjö per landPerLake landrutor i låglandet
//                 coast: true – havet närmast land (rutor intill land, inte is) blir den här typen
//                   (kustvatten, Gustafs önskemål 2026-12-09; sjöar påverkas inte)
//   look        utseende: colors (färger på rutan, slumpas), side (rutans sida på startsidans bild),
//               decor (vad som står på rutan: "grass", "trees", "hills", "peaks", "tundra",
//               "ice" eller inget),
//               lift (hur mycket högre pjäser står, t.ex. på en kulle)
//   blocksSightFromHill  true om typen skymmer sikten även för en bågskytt som står på en kulle (berg)
//   blocksSight true om typen skymmer sikten för distansanfall: en bågskytt kan inte skjuta över
//               den (Gustafs beslut: kulle och skog; berg är Claudes tillägg)
//   boatMove, boatTech  vattentyp där arbetare som har teknologin boatTech får gå (i en båt), för boatMove poäng
//   canoe     stridande enheter med Kanotbygge får också gå här, för boatMove poäng (regelversion 25; inte hav)
//   rivers      false om floder inte får rinna genom typen (Gustafs beslut: alla landtyper utom berg;
//               hav och sjöar är där floderna mynnar)

export const TERRAIN = {
  water: {
    name: "Hav", sea: true, passable: false,
    food: 1, production: 0, startValue: 0.5,
    look: { shallow: [0x2f9fd6, 0x34a5db], deep: [0x266da6, 0x2973ae] },   // ljusare djupblått (Gustafs önskemål 2026-12-19); kartor före kustvattnet: klarblått intill land
  },
  coast: {
    name: "Kustvatten", sea: true, passable: false,
    food: 1, production: 0, startValue: 0.5,   // tills vidare samma som hav; egna egenskaper kommer (Gustafs önskemål 2026-12-09)
    place: { coast: true },
    boatMove: 1, boatTech: "fishing", canoe: true,   // arbetare med Fiske går här i en liten båt (Gustafs önskemål 2026-12-09)
    look: { shallow: [0x3aaee0, 0x40b3e4], deep: [0x3aaee0, 0x40b3e4] },   // ljusare, grunt blått
  },
  lake: {
    name: "Sjö", sea: true, passable: false, freshWater: true,
    food: 2, production: 0, startValue: 1.5,
    place: { lakes: { landPerLake: 45, size: [1, 3] } },
    boatMove: 1, boatTech: "fishing", boatRules: 6, canoe: true,   // arbetare med Fiske går här på en flotte, från regelversion 6 (Gustafs önskemål 2026-12-10)
    look: { shallow: [0x8fd2ee, 0x96d6f0], deep: [0x8fd2ee, 0x96d6f0] },   // ljusblått
  },
  mountain: {
    name: "Berg", passable: false,
    food: 0, production: 0, laterProduction: { rules: 92, add: 1 }, startValue: 0,   // +1 produktion från regelversion 92 (Gustafs beslut 2026-12-23)
    place: { elevation: [0.945, 1] },   // 0,93 → 0,945: färre berg (Gustafs önskemål 2026-12-10)
    look: { colors: [0x8b877d, 0x837f76], side: 0x5e5a52, decor: "peaks" },
    rivers: false, blocksSight: true, blocksSightFromHill: true,   // berg skymmer även för en bågskytt på en kulle
  },
  ice: {
    name: "Is", passable: false,
    food: 0, production: 0, startValue: 0,
    place: { poleRows: 1 },
    look: { colors: [0xe9f1f4, 0xdfeaef, 0xf3f7f8], side: 0xb9c9d1, decor: "ice" },
  },
  hill: {
    name: "Kulle", passable: true, move: 2,
    food: 0, production: 2, startValue: 1.5, defense: 0.25, blocksSight: true,
    place: { elevation: [0.8, 0.93] },
    look: { colors: [0x93a257, 0x8c9a50], side: 0x5b7235, decor: "hills", lift: 0.27 },
  },
  tundra: {
    name: "Tundra", passable: true, move: 1,
    food: 1, production: 0, startValue: 1,
    place: { temperature: [0, 0.38] },
    look: { colors: [0xa3a98a, 0xaab08f, 0x9da386], side: 0x6f7560, decor: "tundra" },
  },
  forest: {
    name: "Skog", passable: true, move: 2,
    food: 1, production: 1, startValue: 1.5, defense: 0.25, blocksSight: true,
    place: { moisture: [0.65, 1] },
    look: { colors: [0x5f8c44, 0x6a9449], side: 0x3f6230, decor: "trees" },
  },
  desert: {   // Gustafs önskemål 2026-12-09: som fält men ger ingen mat
    name: "Öken", passable: true, move: 1,
    food: 0, production: 0, startValue: 0.3,
    place: { moisture: [0, 0.115], temperature: [0.55, 1] },   // fukt 0,14 → 0,115: mindre öken (2026-12-10)
    look: { colors: [0xe2cc8a, 0xdcc480, 0xe8d495], side: 0xb0955a, decor: "dunes" },
  },
  field: {
    name: "Fält", passable: true, move: 1,
    food: 2, production: 0, startValue: 2, startTile: true,
    place: { fallback: true },
    look: { colors: [0x8fb85b, 0x9cc264, 0x86ad54], side: 0x5d7d37, decor: "grass" },
  },
};

// Tillägg på en ruta, ovanpå terrängen. Värdena läggs till rutans egna.
//   food, production   extra avkastning
//   move        extra rörelsekostnad för att gå in på rutan
//   freshWater  rutan har färskvatten (boningar intill växer bättre; används när boningar finns)
//   defense     försvarsbonus för den som anfalls på rutan, 0.25 = +25 % (se combat.js)
//   place       hur många som skapas: en per `landPerRiver` landrutor, `length` = [minst, högst] rutor.
//               Floderna börjar långt inne i landet och rinner mot havet (eller in i en annan flod).
//   look        utseende: color (vattnets färg)
export const FEATURES = {
  river: {
    name: "Flod",
    food: 1, production: 0, move: 1, freshWater: true, defense: 0.25,
    place: { landPerRiver: 40, length: [5, 14] },
    look: { color: 0x8accea },   // som sjöarna: båda är sötvatten (Gustafs önskemål 2026-12-23)
  },
};

// Okänd typ (t.ex. en borttagen): går inte att gå på, ger inget och ritas som grå mark
const UNKNOWN = { name: "Okänd", passable: false, food: 0, production: 0, startValue: 0, look: { colors: [0x9a9a8e], side: 0x6a6a60 } };
export const terrainInfo = t => TERRAIN[t] ?? UNKNOWN;

export const isSea = t => !!TERRAIN[t]?.sea;
export const isPassable = t => !!TERRAIN[t]?.passable;
// Rörelsekostnad för att gå in på rutan, eller null om det inte går
export const moveCost = t => (isPassable(t) ? TERRAIN[t].move ?? 1 : null);

// Havet (första vattentypen), och den typ instängda landområden fylls med (första land som
// inte går att gå på)
export const SEA = Object.keys(TERRAIN).find(t => TERRAIN[t].sea && !TERRAIN[t].place?.lakes && !TERRAIN[t].place?.coast);
export const BLOCKER = Object.keys(TERRAIN).find(t => !TERRAIN[t].sea && !TERRAIN[t].passable && !TERRAIN[t].place?.poleRows);
