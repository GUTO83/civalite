// Boningens mat, produktion, tillväxt och plats för enheter.
import { gridOf } from "./grid.js";
import { resourceInfo } from "./resources.js";
import { fights, UNIT_TYPES } from "./units.js";
import { round1, rulesAtLeast } from "./rules.js";
import { BUILDINGS, PROJECTS } from "./buildings.js";
import { hasFreshWater, tileYields } from "./tiles.js";
import { citySize, cityTiles } from "./territory.js";
import { bureaucracyCost, BUREAUCRACY_FLOOR, BUREAUCRACY_OUTPUT, BUREAUCRACY_FOOD_FLOOR } from "./connections.js";
import { relationBetween } from "./relations.js";

// Gustafs beslut 2026-12-19: rutans mat och produktion försvinner när boningen anläggs (resursen försvann redan
// förut); kulle och flod ger bara försvar och utseende. Boningen har alltid minst CITY_MIN_PRODUCTION, annars kunde den aldrig bygga.
export const CITY_MIN_PRODUCTION = 1;
// Gustafs beslut 2026-12-19: storleken ger produktion utöver rutorna: 1, 1, 2, 2, 3, 3 …
export const sizeProduction = city => Math.ceil(citySize(city) / 2);

// Vad boningen samlar per runda. speed: spelets hastighetsfaktor (speedFactor), som
// produktionen multipliceras med.
// resources: boningens resurser { resurs: antal } (cityResources); resurser med cityFood ger mat
// per styck (vilt och vete +1, Gustafs beslut 2026-12-04)
// blocked: rutor (Set med index) där en fiendes stridande figur står; de ger varken mat eller produktion (enemyOccupied)
// trä, flinta, sten, hästar och koppar ger +1 produktion var om boningen har minst en ledig (resourceProduction, bonusResources)
export const resourceProduction = resources => Object.entries(resources ?? {})
  .filter(([r, n]) => n > 0 && resourceInfo(r)?.cityProduction).map(([r]) => ({ resource: r, production: resourceInfo(r).cityProduction }));
// Gustafs beslut 2026-12-22: mat per runda som boningen får av byggnader (Större förråd, BUILDINGS.food) och av att
// dess egen ruta har färskvatten (hasFreshWater). Som resursernas mat: inte gånger spelets hastighet.
export const FRESH_WATER_FOOD = 2;
export const freshWaterFood = (map, i) => hasFreshWater(map, i) ? FRESH_WATER_FOOD : 0;
export const buildingFood = city => (city.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.food ?? 0), 0);
export const cityFoodBonus = (map, city) => ({ water: freshWaterFood(map, gridOf(map).index(city.q, city.r)), buildings: buildingFood(city) });
// Maten utöver rutornas, till raden "varav" i fliken Mat (Gustafs önskemål 2026-12-24): [{ kind: "water" | "building" | "resource" | "project", food,
// resource?, from? }]. resources: som till cityYields; trades: cityTrades för boningen (det den tar emot får avsändarens id i from)
export function foodSources(map, city, resources = null, trades = []) {
  const { water, buildings } = cityFoodBonus(map, city), out = [];
  if (water) out.push({ kind: "water", food: water });
  if (buildings) out.push({ kind: "building", food: buildings });
  for (const [resource, n] of Object.entries(resources ?? {})) {
    const each = resourceInfo(resource)?.cityFood;
    if (!each || n <= 0) continue;
    const sent = {};
    for (const t of trades) if (t.to === city.id && t.resource === resource && t.taken && t.active) sent[t.from] = (sent[t.from] ?? 0) + 1;
    const got = Object.values(sent).reduce((a, b) => a + b, 0);
    if (n > got) out.push({ kind: "resource", resource, food: each * (n - got) });
    for (const [from, k] of Object.entries(sent)) out.push({ kind: "resource", resource, food: each * k, from: Number(from) });
  }
  const project = PROJECTS[city.build]?.food;
  if (project) out.push({ kind: "project", food: project });
  return out;
}
// Produktionen utöver rutornas, till "varav" i fliken Produktion: [{ kind: "size" | "building" | "resource", production, building?, resource?, from? }].
// En resurs ger bonusen en gång; from bara när boningen inte har någon egen av den
export function productionSources(city, resources = null, trades = []) {
  const out = [], size = sizeProduction(city);
  if (size) out.push({ kind: "size", production: size });
  for (const b of city.buildings ?? []) if (BUILDINGS[b]?.production) out.push({ kind: "building", building: b, production: BUILDINGS[b].production });
  for (const { resource, production } of resourceProduction(resources)) {
    const got = trades.filter(t => t.to === city.id && t.resource === resource && t.taken && t.active);
    out.push({ kind: "resource", resource, production, ...(got.length && got.length >= resources[resource] ? { from: got[0].from } : {}) });
  }
  return out;
}
// loose: antal boningar hos ägaren utan förbindelse med sätet (looseCities), byråkratin
export function cityYields(map, city, speed = 1, resources = null, blocked = null, loose = 0) {
  const center = gridOf(map).index(city.q, city.r);
  let food = 0, production = 0;
  for (const [r, n] of Object.entries(resources ?? {})) food += (resourceInfo(r)?.cityFood ?? 0) * n;
  food += PROJECTS[city.build]?.food ?? 0;   // projektet Samla mat
  const extra = cityFoodBonus(map, city);   // färskvatten och Större förråd
  food += extra.water + extra.buildings;
  for (const i of cityTiles(map, city)) {
    if (blocked?.has(i) || i === center) continue;
    const y = tileYields(map, i);
    food += y.food;
    production += y.production;
  }
  // byggnader som ger produktion (Redskapsbod +2), lagt till efter hastigheten
  const bonus = (city.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.production ?? 0), 0)
    + sizeProduction(city)
    + resourceProduction(resources).reduce((sum, p) => sum + p.production, 0);   // trä och flinta, efter hastigheten
  const made = Math.max(CITY_MIN_PRODUCTION, round1(production * speed + bonus)), bureaucracy = bureaucracyCost(made, loose, BUREAUCRACY_FLOOR, BUREAUCRACY_OUTPUT);
  return { food, production: round1(made - bureaucracy), ...(bureaucracy ? { bureaucracy } : {}) };
}

// Rutor där en stridande figur står som tillhör en spelare som owner är i krig med (Gustafs önskemål 2026-12-06):
// boningens ruta där ger varken mat eller produktion. world: tillståndet, eller spelarens vy med relationTo(seat).
export function enemyOccupied(world, owner) {
  const grid = gridOf(world.map), out = new Set();
  const relationTo = other => (world.relationTo ? world.relationTo(other) : relationBetween(world, owner, other));
  for (const u of world.units ?? []) {
    if (u.owner === owner || !fights(u)) continue;
    if (relationTo(u.owner) === "war") out.add(grid.index(u.q, u.r));
  }
  return out;
}

// ---- Mat och tillväxt ----
// Invånarna äter mat varje runda (peopleEat). Överskottet samlas i
// city.food tills det når growthNeeded(storlek); då växer boningen med 1 och det som blir över
// sparas. Vid underskott minskar det samlade, och när det tar slut krymper boningen med 1 per
// runda (aldrig under 1) tills maten räcker.
// world i funktionerna nedan: spelet eller spelarens vy, för regelversionen (utan world: de nuvarande reglerna)
const slowGrowth = world => !world || rulesAtLeast(world, 114);
// Invånarna upp till storlek BIG_SIZE äter FOOD_PER_SIZE var, de därutöver FOOD_PER_BIG (Gustafs beslut 2026-12-26)
export const FOOD_PER_SIZE = 2, FOOD_PER_BIG = 3, BIG_SIZE = 3;
export const peopleEat = (size, world = null) => size * FOOD_PER_SIZE + (slowGrowth(world) ? Math.max(0, size - BIG_SIZE) * (FOOD_PER_BIG - FOOD_PER_SIZE) : 0);
// 15, 23, 35, 51, 71 … (före regelversion 114 som i Civ 5: 15, 21, 27 …)
export const growthNeeded = (size, world = null) => 15 + 6 * (size - 1) + (slowGrowth(world) ? 2 * (size - 1) ** 2 : 0);
// matförrådet (Gustafs önskemål 2026-12-10): högst 10 mat, samma för alla boningar
export const STORE_MAX = 10, STORE_BIG = 20;
// hur mycket boningens förråd rymmer (Större förråd: STORE_BIG)
export const storeMax = city => (city.buildings?.includes("granary") ? STORE_BIG : STORE_MAX);
// En runda med matförråd: överskott fyller förrådet först och resten går till tillväxten; underskott
// tas ur förrådet. Räcker förrådet inte blir boningen svältande (starving): första gången bara varning, är den redan
// svältande krymper boningen 1 (aldrig under 1). Ger de nya fälten.
export function feedCity(city, surplus, world = null) {
  let store = Math.min(city.store ?? 0, storeMax(city)), food = city.food ?? 0, size = citySize(city);   // rivet förråd: överskjutande försvinner
  if (surplus >= 0) {
    const fill = Math.min(Math.max(0, storeMax(city) - store), surplus);
    store = round1(store + fill); food = round1(food + surplus - fill);
    const need = growthNeeded(size, world);
    if (food >= need) { food = round1(food - need); size++; }
    return { size, food, store, starving: false };
  }
  const take = Math.min(store, -surplus);
  store = round1(store - take);
  if (take >= -surplus) return { size, food, store, starving: false };
  if (!city.starving) return { size, food, store, starving: true };   // varningsturen
  return { size: Math.max(1, size - 1), food, store, starving: true, shrank: size > 1 };
}
// Gustafs beslut 2026-12-23: högsta antal enheter efter boningens storlek: 3 vid storlek 1, sedan en till vid 3, 5, 7 …
// och byggnaderna som ger plats för fler (Barack)
export const buildingUnits = city => (city?.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.units ?? 0), 0);
// Regelversion 117 (Gustafs beslut 2026-12-26): en färre, men aldrig under 3 (startkrigarna fyller annars den första boningen): 3, 3, 3, 3, 4, 4, 5.
// world: spelet eller vyn; utan den gäller de nuvarande reglerna
export const maxUnits = (city, world = null) => {
  const step = Math.floor((citySize(city) - 1) / 2);
  return (!world || rulesAtLeast(world, 117) ? Math.max(3, 2 + step) : 3 + step) + buildingUnits(city);
};
export const cityUnits = (units, city) => (units ?? []).filter(u => u.home === city.id && u.owner === city.owner);
// Varför boningen inte kan få en enhet till, eller null. world: spelet eller ägarens vy (units)
export function unitRoomProblem(world, city) {
  const n = cityUnits(world.units, city).length, max = maxUnits(city, world);
  return n >= max ? `${city.name} håller redan ${n} av högst ${max} enheter` : null;
}
// Står det pågående bygget av en enhet still för att boningen är full?
export const buildWaitsForRoom = (world, city) => !!UNIT_TYPES[city.build] && !!unitRoomProblem(world, city);
// loose: byråkratin (looseCities), som räknas in i det som äts
export function cityFood(map, city, speed = 1, resources = null, blocked = null, loose = 0, world = null) {
  const produced = cityYields(map, city, speed, resources, blocked).food;
  const base = peopleEat(citySize(city), world), bureaucracy = bureaucracyCost(produced - base, loose, BUREAUCRACY_FOOD_FLOOR);
  const eaten = base + bureaucracy;
  return { produced, eaten, surplus: produced - eaten, ...(bureaucracy ? { bureaucracy } : {}) };
}

// Hur det går för boningen: { kind: "grow" | "draw" | "starve" | "still", rounds } – rounds är antalet
// rundor tills den växer, förrådet är slut eller boningen krymper (null om den står still)
export function growthOutlook(map, city, speed = 1, resources = null, blocked = null, loose = 0, world = null) {
  const { surplus } = cityFood(map, city, speed, resources, blocked, loose, world);
  const food = city.food ?? 0, size = citySize(city), store = city.store ?? 0;
  // förrådet fylls först och tas av vid brist; sedan en varningstur, sedan minskar storleken
  if (surplus > 0) return { kind: "grow", rounds: Math.max(1, Math.ceil((Math.max(0, storeMax(city) - store) + growthNeeded(size, world) - food) / surplus)) };
  if (surplus === 0 || size <= 1) return { kind: "still", rounds: null };
  const covered = Math.floor(store / -surplus);   // rundor förrådet räcker
  return covered > 0 ? { kind: "draw", rounds: covered } : { kind: "starve", rounds: city.starving ? 1 : 2 };
}

// Rundor tills boningen krymper av matbrist när förrådet räknas med, eller null om den inte gör det (inget underskott, eller storlek 1).
// Som i feedCity: förrådet tar slut, sedan en varningstur, sedan krymper boningen. En enhet
// försvinner först när boningen krymper.
export function shrinkRounds(city, surplus) {
  if (surplus >= 0 || citySize(city) <= 1) return null;
  return city.starving ? 1 : Math.floor(Math.min(city.store ?? 0, storeMax(city)) / -surplus + 1e-9) + 2;
}
