// Att anlägga en boning, utöka gränsen, flytta sätet och döpa om.
import { CIVS } from "./civs.js";
import { gridOf } from "./grid.js";
import { playerEra, playerTechs } from "./techs.js";
import { terrainInfo } from "./terrain.js";
import { isSettler, START_GUARD } from "./units.js";
import { tilesAround } from "./tiles.js";
import { cityTerritory, isCapital, CITY_MIN_DIST, CITY_WORK_RADIUS, CITY_NAME_MAX } from "./territory.js";
import { visibleTiles } from "./sight.js";
import { canAct } from "./unitstate.js";
import { worsenRelation, expelFromNewBorder } from "./relations.js";
import { claimedImprovementOwners } from "./raze.js";
import { moveClaims } from "./claims.js";

// ---- Gränsen växer (Gustafs beslut) ----
// När en boning för första gången växer till en storlek där growsBorderAt är sann (varannan:
// 2, 4, 6 …) får den utöka sin gräns med en ruta (city.expand: antal rutor att välja; city.peak:
// största storleken den haft, så att den inte får en ruta igen om den krymper och växer). Ägaren
// väljer en utforskad ruta intill gränsen som inte hör till någon boning, land eller vatten
// (serveråtgärd expand_border); rutans mat och produktion går sedan till boningen.
export const growsBorderAt = size => size >= 2 && size % 2 === 0;

// Rutor boningen kan utöka gränsen med (index). explored: rutor ägaren utforskat (Set), eller null
// i spelarens vy (där är okända rutor null i map.terrain).
// Gustafs önskemål 2026-12-11: gränsen utökas högst så här många rutor från boningens ruta
export const BORDER_REACH = 3;
export function borderCandidates(world, city, explored = null) {
  const grid = gridOf(world.map);
  const own = new Set(cityTerritory(world.map, city));
  const taken = new Set((world.cities ?? []).flatMap(c => cityTerritory(world.map, c)));
  const out = new Set();
  for (const i of own) for (const { j } of grid.neighbors(i)) {
    if (j === undefined || taken.has(j) || world.map.terrain[j] == null) continue;
    if (explored && !explored.has(j)) continue;
    if (grid.dist(city, grid.coord(j)) > BORDER_REACH) continue;   // för långt från boningen
    out.add(j);
  }
  return out;
}

export function expandBorder(state, seat, cityId, q, r) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  if (!(city.expand > 0)) throw new Error("Boningen kan inte utöka sin gräns nu");
  const i = gridOf(state.map).index(q, r);
  if (!borderCandidates(state, city, new Set(state.explored[seat])).has(i)) throw new Error(`Rutan ligger inte intill gränsen, hör redan till en boning eller är mer än ${BORDER_REACH} rutor bort`);
  const cities = state.cities.map(c => (c.id === cityId ? { ...c, territory: [...cityTerritory(state.map, c), i], expand: c.expand - 1 } : c));
  // en annan spelares förädling inom den nya gränsen: fientlig (Gustafs beslut 2026-12-06)
  let next = { ...state, cities };
  for (const other of claimedImprovementOwners(state, seat, [i])) next = worsenRelation(next, seat, other, "hostile");
  next = moveClaims(expelFromNewBorder(next, seat, [i]), seat, cityId);
  return { state: next, event: { type: "expand_border", seat, payload: { cityId, tile: i } } };
}
export function capitalProblem(world, seat, cityId) {
  const city = (world.cities ?? []).find(c => c.id === cityId);
  if (!city || city.owner !== seat) return "Det är inte din boning";
  if (isCapital(world.cities, city)) return `${city.name} är redan ditt säte`;
  if (city.capitalPending) return `Sätet flyttas redan till ${city.name}`;
  return null;
}
// Flyttar sätet till boningen cityId när turen avslutas; cityId = null ångrar en påbörjad flytt
export function setCapital(state, seat, cityId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (cityId != null) { const p = capitalProblem(state, seat, cityId); if (p) throw new Error(p); }
  const cities = state.cities.map(c => {
    if (c.owner !== seat) return c;
    const { capitalPending, ...rest } = c;
    return c.id === cityId ? { ...rest, capitalPending: true } : rest;
  });
  return { state: { ...state, cities }, event: { type: "set_capital", seat, payload: { cityId } } };
}

// Varför en bosättare inte kan anlägga en boning där den står, eller null om det går.
// world = hela tillståndet eller spelarens vy (med units och cities).
export function foundCityProblem(world, unit) {
  if (!isSettler(unit)) return "Bara en bosättare kan anlägga en boning";
  if (!canAct(world, unit)) return "Bosättaren har inga förflyttningspoäng kvar";
  const grid = gridOf(world.map);
  if (terrainInfo(world.map.terrain[grid.index(unit.q, unit.r)])?.sea) return "Det går inte att anlägga en boning på vattnet";
  const near = (world.cities ?? []).find(c => grid.dist(c, unit) < CITY_MIN_DIST);
  if (near) return `För nära ${near.name} (minst ${CITY_MIN_DIST - 1} rutor emellan)`;
  return null;
}

// Namnet på spelarens nästa boning: från civilisationens lista, annars "Boning N" (visas som "Stad N" när ägaren är i tidiga antiken eller senare, cityLabel)
function nextCityName(state, seat) {
  const count = state.cities.filter(c => c.owner === seat).length;
  const used = new Set(state.cities.map(c => c.name));
  const name = (CIVS[state.civs?.[seat]]?.cityNames ?? []).find(n => !used.has(n));
  return name ?? `Boning ${count + 1}`;
}
// Namnet som visas: det automatiska namnet "Boning N" följer ägarens era (Gustafs beslut 2026-12-19)
export const cityLabel = (state, c) => (/^Boning \d+$/.test(c.name) && playerEra(playerTechs(state, c.owner), state.rulesVersion ?? 1) !== "stone"
  ? c.name.replace("Boning", "Stad") : c.name);

// Bosättaren anlägger en boning på sin ruta och försvinner. Ger nytt tillstånd och en
// händelse för uppspelningen (med vilka andra spelare som såg rutan).
export function foundCity(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = foundCityProblem(state, unit);
  if (problem) throw new Error(problem);

  const grid = gridOf(state.map);
  const tile = grid.index(unit.q, unit.r);
  const seenBy = [];
  for (let s = 0; s < state.settings.players; s++) if (s !== seat && visibleTiles(state, s).has(tile)) seenBy.push(s);

  const city = { id: state.nextId, owner: seat, name: nextCityName(state, seat), q: unit.q, r: unit.r, size: 1,
    territory: tilesAround(state.map, unit, CITY_WORK_RADIUS), food: 0, production: 0,
    store: 0 };
  // spelarens första boning blir hemboning för startkrigaren (Gustafs beslut 2026-12-03) och spelarens säte (2026-12-06)
  const first = !state.cities.some(c => c.owner === seat);
  if (first) city.capital = true;
  // på boningens ruta försvinner resursen och förädlingen (Gustafs beslut 2026-12-03); ett arbete där avbryts
  const units = state.units.filter(u => u.id !== unitId)
    .map(u => (first && u.owner === seat && u.type === START_GUARD && u.home == null ? { ...u, home: city.id } : u))
    .map(u => (u.work?.tile === tile ? (({ work, ...rest }) => rest)(u) : u));
  const without = obj => (obj && tile in obj ? Object.fromEntries(Object.entries(obj).filter(([k]) => Number(k) !== tile)) : obj);
  // Gustafs beslut 2026-12-21: allt annat på rutan försvinner, den blir ett fält; en kulle (och en flod) blir kvar
  const flat = state.map.terrain[tile] !== "hill" && state.map.terrain[tile] !== "field";
  const map = { ...state.map, resources: without(state.map.resources), ...(flat ? { terrain: state.map.terrain.map((t, i) => (i === tile ? "field" : t)) } : {}) };
  const next = { ...state, map, nextId: state.nextId + 1, units, cities: [...state.cities, city],
    ...(state.improvements ? { improvements: without(state.improvements) } : {}),
    ...(state.improvedFor ? { improvedFor: without(state.improvedFor) } : {}),
    ...(state.forts ? { forts: without(state.forts) } : {}),   // en träfästning där försvinner
    ...(state.bridges ? { bridges: without(state.bridges) } : {}),
    ...(state.wrecks ? { wrecks: without(state.wrecks) } : {}),
    ...(state.pillaged ? { pillaged: without(state.pillaged) } : {}) };
  const explored = new Set(state.explored[seat]);
  for (const i of visibleTiles(next, seat)) explored.add(i);
  next.explored = state.explored.map((e, s) => (s === seat ? [...explored].sort((a, b) => a - b) : e));

  // en annan spelares förädling inom den nya boningens gräns: fientlig (Gustafs beslut 2026-12-06)
  for (const other of claimedImprovementOwners(state, seat, city.territory)) Object.assign(next, worsenRelation(next, seat, other, "hostile"));
  const out = moveClaims(expelFromNewBorder(next, seat, city.territory), seat, city.id);
  const shownCity = { id: city.id, owner: seat, name: city.name, q: city.q, r: city.r };
  return { state: out, event: { type: "found_city", seat, payload: { unitId, city: shownCity, seenBy } } };
}

// Rensar ett namn som spelaren skrivit: inga styrtecken, enkla mellanslag, högst CITY_NAME_MAX tecken
export function cleanCityName(name) {
  return [...String(name ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").replace(/\s+/g, " ").trim()]
    .slice(0, CITY_NAME_MAX).join("").trim();
}

// Spelaren döper om en egen boning (på sin tur). Namnet får inte vara upptaget av en annan boning.
export function renameCity(state, seat, cityId, name) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  const clean = cleanCityName(name);
  if (!clean) throw new Error("Skriv ett namn");
  if (state.cities.some(c => c.id !== cityId && c.name.toLowerCase() === clean.toLowerCase())) throw new Error(`Det finns redan en boning som heter ${clean}`);
  const cities = state.cities.map(c => (c.id === cityId ? { ...c, name: clean } : c));
  return { state: { ...state, cities }, event: { type: "rename_city", seat, payload: { cityId, from: city.name, name: clean } } };
}
