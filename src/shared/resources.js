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
//               chance:   andel av de rutorna som får resursen (0–1), eller { terräng: andel } när den skiljer sig
//               coast:    true = bara vattenrutor som ligger intill land
//               always:   true = varje ruta av terrängtyperna har resursen (t.ex. trä i skog).
//                         Den sparas inte i kartan utan följer terrängen, och kommer utöver en
//                         eventuell annan resurs på rutan.
//
// En resurs ger ingen extra mat eller produktion på rutan. Den gör nytta först när en arbetare har
// förädlat rutan för resursen: då har boningen 1 av resursen så länge rutan är förädlad (game.js,
// cityResources). En ruta förädlas för en resurs, även om den har flera (t.ex. trä och vilt).
//   revealedBy  teknologin som krävs för resursen: när spelaren forskat fram den syns resursen
//   hiddenBy  teknologin som får resursen att försvinna igen för spelaren (inte syns, inte ger något, ingen utrustning)
//             på kartan för första gången, och arbetare kan förädla rutan för den. Utan fältet
//             syns resursen alltid och kan förädlas direkt. Teknologierna står i techs.js.
//   improvement  byggnaden på en förädlad ruta (3D, resources.js i render): "farm", "tent", "lodge",
//             "quarry", "mine", "copperMine" (gruva med rundat tak), "pasture" eller "boat" (fiskebåt på vattnet); saknas den ritas ett vanligt staket
//   cityFood  mat per runda som boningen får för varje sådan resurs den har (Gustafs beslut 2026-12-04)
//   cityProduction  produktion per runda som boningen får om den har minst en sådan resurs, oavsett hur många och om de är
//             i anspråk (regelversion 33, Gustafs beslut 2026-12-15)
//   productionRules  regelversionen där cityProduction börjar gälla för resursen, om senare än 33 (hästar: 45, sten: 67)
//   look      utseende: model (form: "sheaf", "fish", "stones", "shards", "deer", "horse", "cattle", "ingots") och color (huvudfärg)
//
// En ruta har högst en utströdd resurs (plus de som följer terrängen). De utströdda prövas i
// den ordning de står här.

// Andelarna sänktes med en tredjedel för alla utströdda resurser (Gustafs önskemål 2026-12-18); trä följer skogen som förut.

export const RESOURCES = {
  wood: {
    name: "Trä",
    place: { terrains: ["forest"], always: true },
    revealedBy: "woodworking",
    cityProduction: 1,
    improvement: "lodge",
    look: null,   // skogens träd syns redan
  },
  wheat: {
    name: "Vete",
    place: { terrains: ["field"], chance: 0.067 },
    revealedBy: "agriculture",
    cityFood: 1,
    improvement: "farm",
    look: { model: "sheaf", color: 0xe0bd4f },
  },
  deer: {
    name: "Vilt",
    place: { terrains: ["forest", "tundra"], chance: 0.082 },   // lika vanligt som vete (Gustafs önskemål 2026-12-14)
    revealedBy: "hunting",
    cityFood: 1,
    improvement: "tent",
    look: { model: "deer", color: 0xcfa064 },   // ljust gulbrunt, tydligt skilt från hästarna (Gustafs beslut 2026-12-05)
  },
  stone: {
    name: "Sten",
    place: { terrains: ["hill"], chance: 0.167 },
    revealedBy: "masonry",
    cityProduction: 1,          // som trä, från regelversion 67 (Gustafs beslut 2026-12-20)
    productionRules: 67,
    improvement: "quarry",
    look: { model: "stones", color: 0xd9d3c3 },
  },
  flint: {
    name: "Flinta",
    place: { terrains: ["hill", "tundra"], chance: 0.107 },
    revealedBy: "flintknapping",
    hiddenBy: "bronzeworking",   // försvinner i tidiga antiken, med flintyxan (Gustafs beslut 2026-12-15)
    cityProduction: 1,
    improvement: "mine",
    look: { model: "shards", color: 0xe8e2d0 },
  },
  // Hästar (Gustafs beslut 2026-12-04): ger stridande figurer en häst (+1 förflyttning, game.js EQUIPMENT)
  horse: {
    name: "Hästar",
    place: { terrains: ["field", "tundra"], chance: 0.04 },
    revealedBy: "horsetaming",
    cityProduction: 1,          // som trä, från regelversion 45 (Gustafs beslut 2026-12-17)
    productionRules: 45,
    improvement: "pasture",
    look: { model: "horse", color: 0x7a5236 },
  },
  fish: {
    name: "Fisk",
    place: { terrains: ["water", "coast", "lake"], chance: 0.053, coast: true },
    revealedBy: "fishing",
    cityFood: 1,          // som vilt (Gustafs önskemål 2026-12-09)
    improvement: "boat",  // en fiskebåt
    look: { model: "fish", color: 0xc9d6de },
  },
  // Boskap (Gustafs önskemål 2026-12-14): fungerar som vilt (+1 mat per runda när rutan är förädlad), en ko och ett får.
  // Sist i listan så att de andra resursernas placering inte ändras; lite ovanligare än vete och vilt.
  cattle: {
    name: "Boskap",
    place: { terrains: ["field", "tundra"], chance: 0.055 },
    revealedBy: "husbandry",
    cityFood: 1,
    improvement: "pasture",
    look: { model: "cattle", color: 0x8a5a3c },
  },
  // Koppar (Gustafs önskemål 2026-12-16): syns med Bronssmide, där flintan försvinner. Vanligast på kullar, ovanligare på
  // fält, öken och tundra (andelarna Claudes förslag). Tackor i bronsmedaljens färg; gruva som flintans men med rundat tak.
  // Sist i listan så att de andra resursernas placering inte ändras. +1 produktion om boningen har minst en utvunnen koppar,
  // oavsett mängd (som trä och flinta, regelversion 33; Gustafs beslut 2026-12-16).
  copper: {
    name: "Koppar",
    place: { terrains: ["hill", "field", "desert", "tundra"], chance: { hill: 0.1, field: 0.02, desert: 0.027, tundra: 0.02 } },
    revealedBy: "bronzeworking",
    cityProduction: 1,
    improvement: "copperMine",
    look: { model: "ingots", color: 0xcd7f32 },
  },
};

export const resourceInfo = r => RESOURCES[r] ?? null;

// Om en spelare ser resursen: den kräver ingen teknologi, eller spelaren har den.
// techs: spelarens teknologier (lista med id), eller inget.
// hiddenBy: teknologin som får resursen att försvinna för spelaren (flinta med Bronssmide, Gustafs beslut 2026-12-15)
export const resourceVisible = (r, techs = []) => {
  const need = RESOURCES[r]?.revealedBy, gone = RESOURCES[r]?.hiddenBy;
  return (!need || techs.includes(need)) && !(gone && techs.includes(gone));
};

// Resurserna på en ruta som en spelare ser: de som följer terrängen och den utströdda
// (map.resources). techs: spelarens teknologier (för resurser med revealedBy).
export function tileResources(map, i, techs = []) {
  const t = map.terrain[i];
  if (t == null) return [];
  const out = Object.keys(RESOURCES).filter(r => RESOURCES[r].place?.always && RESOURCES[r].place.terrains?.includes(t));
  const placed = map.resources?.[i];
  if (placed && !out.includes(placed)) out.push(placed);
  return out.filter(r => resourceVisible(r, techs));
}
