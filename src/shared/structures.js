// Det som byggs på kartan: vägar, broar, fästningar, hamnar och lämningarna efter dem. Tabeller och uppslag; att bygga: workers.js, att förstöra: raze.js.
import { gridOf } from "./grid.js";
import { isSea, isPassable } from "./terrain.js";
import { wallStands, wallMax, wallHp } from "./buildings.js";
import { RIVER_MOVE } from "./tiles.js";
import { cityTerritory } from "./territory.js";

export const ROAD_MOVE = RIVER_MOVE;   // väg till väg: som ett fält, som längs floden (Gustafs beslut 2026-12-05)
export const roadsOf = world => world.roads ?? world.map.roads ?? {};
// Sjövägar (Gustafs beslut 2026-12-26): vägar på sjö och kustvatten, { rutindex: 1 } (map.lanes i vyn). Ger bara förbindelse och handel, ingen förflyttning
export const lanesOf = world => world.lanes ?? world.map?.lanes ?? {};
// En bro kräver 1 ledigt trä, precis som träfästningen (Gustafs beslut 2026-12-06; från vilken boning: resourceSource i claims.js): det tas i
// anspråk när bygget börjar och hålls sedan av bron (state.bridges { rutindex: { owner, city } }, map.bridges i vyn,
// city bara för egna). Återkallas anspråket försvinner bron efter nedräkningen. Broar byggda före detta håller inget.
// Stenbro (Gustafs beslut 2026-12-18): som träbron men kräver Stenhuggning och tar 1 sten. bridges[ruta].kind =
// "stone" (utan kind: trä); work.kind under bygget. Byggs den ena där den andra står ersätts den gamla när bygget är klart.
// Namnen: Gustafs önskemål 2026-12-20 (förut Träbro och Stenbro); def: bestämd form
export const BRIDGE_KINDS = {
  wood: { name: "Träbro & brygga", def: "Träbron & bryggan", resource: "wood" },
  stone: { name: "Stenbro & brygga", def: "Stenbron & bryggan", resource: "stone", requires: "masonry" },
};
export const bridgeKind = b => (b?.kind === "stone" ? "stone" : "wood");
export const bridgeResource = b => BRIDGE_KINDS[bridgeKind(b)].resource;   // b: en bro eller ett arbete (work)
export const bridgesOf = world => world.bridges ?? world.map?.bridges ?? {};
export const hasRoad = (world, i) => !!roadsOf(world)[i];

// ---- Träfästning (Gustafs beslut 2026-12-05) ----
// En arbetare bygger en träfästning på sin ruta (land, inte en boning, inte inom en annan spelares gräns). Det
// kräver 1 ledigt trä (från vilken boning: resourceSource i claims.js), som tas i anspråk när bygget börjar (så att samma trä inte räcker
// till två) och sedan hålls av fästningen. Tar FORT_ROUNDS rundor; arbetaren förbrukas. Fästningen fungerar
// som pallisaden (gör inget än) och ritas som en trämur runt rutan; vägar går igenom den.
// state.forts: { rutindex: { owner, city } } (map.forts i spelarens vy, city bara för egna).
export const FORT_ROUNDS = 3, FORT_RESOURCE = "wood";
// Stenfästning (Gustafs beslut 2026-12-18): som träfästningen men av sten – kräver Stenhuggning och tar 1 sten
// i anspråk, ser ut som stenmuren och ger samma +50 %. forts[ruta].kind = "stone" (utan kind: trä). Bygger en arbetare den ena
// där den andra står ersätts den gamla när bygget är klart. work.kind på arbetaren under bygget.
export const FORT_KINDS = {
  wood: { name: "Träfästning", resource: "wood" },
  stone: { name: "Stenfästning", resource: "stone", requires: "masonry" },
};
export const fortKind = f => (f?.kind === "stone" ? "stone" : "wood");
export const fortResource = f => FORT_KINDS[fortKind(f)].resource;   // f: en fästning eller ett arbete (work)
export const fortsOf = world => world.forts ?? world.map.forts ?? {};
// Fästningens hälsa (Gustafs beslut 2026-12-25): fästningen som en boning med bara muren, så att murens funktioner
// (wallHp, wallMax, wallStrength, wallStands) gäller även den. forts[ruta].hp sparas bara när den är skadad; 0 = nedslagen: en ruin
// utan skydd som vem som helst kan gå in i, men som kan repareras. forts[ruta].hit: anfallen sedan ägarens senaste tur tog slut –
// då går den varken att reparera eller ersätta. Ger null i äldre spel.
export function fortWall(world, i) {
  const f = fortsOf(world)[i];
  if (!f) return null;
  return { ...gridOf(world.map).coord(Number(i)), owner: f.owner, buildings: [fortKind(f) === "stone" ? "stonewall" : "palisade"], fort: Number(i),
    ...(f.hp != null ? { wallHp: f.hp } : {}) };
}
// Rutorna med andras fästningar som står
export const closedForts = (world, owner) => Object.keys(fortsOf(world)).map(Number)
  .filter(i => fortsOf(world)[i].owner !== owner && wallStands(fortWall(world, i)));
// Reparationen: en arbetare på en egen skadad fästning lagar den drag för drag; från grunden tar det lika lång tid
// som att bygga den (FORT_ROUNDS). Arbetaren förbrukas inte och ingen ny resurs behövs. Står still rundan efter ett anfall.
export const repairStep = wall => Math.ceil(wallMax(wall) / FORT_ROUNDS);
export const repairRounds = wall => Math.ceil((wallMax(wall) - wallHp(wall)) / repairStep(wall));
export const harborsOf = world => world.harbors ?? world.map?.harbors ?? {};
// Landrutan som hamnens brygga går ut från: den valda (harbors[i].shore), annars den första landgrannen, eller
// null. Vägen på den rutan går fram till bryggan. world: hela tillståndet eller vyns karta (som har harbors).
export function harborShore(world, i) {
  const chosen = harborsOf(world)[i]?.shore, map = world.map ?? world;
  return chosen ?? gridOf(map).neighbors(i).find(({ j }) => j !== undefined && !isSea(map.terrain[j]))?.j ?? null;
}
// Landrutorna bryggan kan gå ut från: intill hamnen, inom ägarens gränser och möjliga att gå på (inte berg, Claudes val)
export function harborShores(world, i, owner = harborOwner(world, i)) {
  const own = new Set((world.cities ?? []).filter(c => c.owner === owner).flatMap(c => [...cityTerritory(world.map, c)]));
  return new Set(gridOf(world.map).neighbors(i).map(({ j }) => j)
    .filter(j => j !== undefined && own.has(j) && !isSea(world.map.terrain[j]) && isPassable(world.map.terrain[j])));
}
// Spelaren väljer bryggans sida när hamnen står klar (harbors[i].pick); valet görs en gång
export function chooseHarborShore(state, seat, tile, q, r) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const h = harborsOf(state)[tile];
  if (!h || harborOwner(state, tile) !== seat) throw new Error("Det är inte din hamn");
  if (!h.pick) throw new Error("Hamnens sida är redan vald");
  const shore = gridOf(state.map).index(q, r);
  if (!harborShores(state, tile).has(shore)) throw new Error("Välj en landruta intill hamnen inom din egen gräns");
  const { pick: _p, ...rest } = h;
  return { state: { ...state, harbors: { ...state.harbors, [tile]: { ...rest, shore } } }, event: { type: "harbor_shore", seat, payload: { tile, shore } } };
}
export function harborOwner(world, i) {
  const h = harborsOf(world)[i];
  if (!h) return null;
  return h.owner ?? (world.cities ?? []).find(c => c.id === h.city)?.owner ?? null;
}
// Boningens hamn (rutindex) eller null. I vyn finns city bara för egna hamnar; annars räknas ägaren och gränsen.
export function cityHarbor(world, cityId) {
  const h = Object.entries(harborsOf(world)).find(([, v]) => v.city === cityId);
  if (h) return Number(h[0]);
  const city = (world.cities ?? []).find(c => c.id === cityId);
  if (!city) return null;
  const inside = new Set(cityTerritory(world.map, city));
  const v = Object.entries(harborsOf(world)).find(([i, x]) => x.city == null && x.owner === city.owner && inside.has(Number(i)));
  return v ? Number(v[0]) : null;
}
// Lämningar (Gustafs önskemål 2026-12-19): en förstörd fästning eller bro syns kvar som ruin men har inga egenskaper och håller
// ingen resurs. state.wrecks: { rutindex: { fort?: "wood" | "stone", bridge?: "wood" | "stone", harbor?: landrutan bryggan gick ut från } } (map.wrecks i vyn). De försvinner när
// en ny fästning respektive bro står klar på rutan eller en boning anläggs där. Återkallade försvinner helt (materialet tas hem).
export const addWreck = (wrecks, i, what, kind) => { wrecks[i] = { ...(wrecks[i] ?? {}), [what]: kind === "stone" ? "stone" : "wood" }; };
export const clearWreck = (wrecks, i, what) => {
  if (!wrecks[i]) return;
  const { [what]: _w, ...rest } = wrecks[i];
  if (Object.keys(rest).length) wrecks[i] = rest; else delete wrecks[i];
};
