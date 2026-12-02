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
//               always:   true = varje ruta av terrängtyperna har resursen (t.ex. trä i skog).
//                         Den sparas inte i kartan utan följer terrängen, och kommer utöver en
//                         eventuell annan resurs på rutan.
//   yields    vad resursen ger en boning som brukar rutan, utöver terrängen ({ food, production }).
//             Räknas inte till boningar än.
//
// Förråd: alla resurser kräver att en arbetare (worker) har förädlat rutan för resursen. Då ger
// rutan 1 enhet av resursen per runda till boningens förråd (game.js, cityStorageIncome). En ruta
// förädlas för en resurs, även om den har flera (t.ex. trä och vilt i skog).
//   revealedBy  teknologin en spelare måste ha forskat fram för att se resursen; utan fältet
//             syns den alltid. (Teknologier finns inte än, så en sådan resurs syns inte för någon.)
//   look      utseende: model (form: "sheaf", "fish", "stones", "shards", "deer") och color (huvudfärg)
//
// En ruta har högst en utströdd resurs (plus de som följer terrängen). De utströdda prövas i
// den ordning de står här.

export const RESOURCES = {
  wood: {
    name: "Trä",
    place: { terrains: ["forest"], always: true },
    yields: { production: 1 },
    look: null,   // skogens träd syns redan
  },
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
  flint: {
    name: "Flinta",
    place: { terrains: ["hill", "tundra"], chance: 0.08 },
    yields: { production: 1 },
    look: { model: "shards", color: 0x3f454d },
  },
  fish: {
    name: "Fisk",
    place: { terrains: ["water", "lake"], chance: 0.08, coast: true },
    yields: { food: 1 },
    look: { model: "fish", color: 0xc9d6de },
  },
};

export const resourceInfo = r => RESOURCES[r] ?? null;

// Om en spelare ser resursen: den kräver ingen teknologi, eller spelaren har den.
// techs: spelarens teknologier (lista med id), eller inget.
export const resourceVisible = (r, techs = []) => {
  const need = RESOURCES[r]?.revealedBy;
  return !need || techs.includes(need);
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

// Kort text om vad en resurs ger, t.ex. "+1 mat"
export function resourceYieldText(r) {
  const y = RESOURCES[r]?.yields ?? {};
  return [y.food ? `+${y.food} mat` : "", y.production ? `+${y.production} produktion` : ""].filter(Boolean).join(", ");
}
