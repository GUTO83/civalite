// Strid (Civ-lik, Gustafs beslut). En figur som kan strida (strength och maxHp i UNIT_TYPES)
// anfaller en fiende på en granne-ruta. Båda tar skada; vid lika styrka ungefär BASE_DAMAGE var,
// och den starkare delar ut mer och tar mindre. En liten slump (±1) gör att det inte alltid blir
// likadant. Den som försvarar sig får rutans försvarsbonus (terrängens och flodens `defense`).
// En skadad figur slåss sämre. Når hälsan 0 dör figuren; dör försvararen går anfallaren in på
// rutan. Civila figurer (bosättare, arbetare) kan inte strida: går en fiende in på deras ruta
// förstörs de. Ett anfall tar resten av rundans förflyttning.
import { BALANCE_RULES, eventUnit, theUnitCap, reachableTiles, UNIT_TYPES, unitStrength, unitRangedStrength, movesLeft, maxHp, unitHp, visibleTiles, isFortified, FORTIFY_BONUS, isRanged, facingAngle, borderOwners, worsenRelation, addReputation, relationBetween, rulesAtLeast, wallStands, fortWall, FORT_HP_RULES, wallOf, wallHp, wallMax, wallStrength } from "./game.js";
import { gridOf } from "./grid.js";
import { terrainInfo, FEATURES } from "./terrain.js";
import { makeRng } from "./rng.js";

export const BASE_DAMAGE = 3;     // skada vid lika styrka
export const DAMAGE_SPREAD = 1;   // slump: ± så mycket

const siegeOf = u => UNIT_TYPES[u?.type]?.siege ?? null;   // murbräckan (regelversion 100): slår bara på murar
const isMilitary = u => !!UNIT_TYPES[u.type]?.strength && !UNIT_TYPES[u.type].civilian;

// Bågskytten på däck (Gustafs beslut 2026-12-22, regelversion 84): bär galären en bågskytt kan den skjuta på upp till två rutors håll
// med bågskyttens distansstyrka och hälsa. Står målet på vattnet på rutan bredvid väljer spelaren (deckChoice): närstrid med galärens
// egen styrka, eller att bågskytten skjuter (shoot = true). Mot land bredvid, dit galären inte kan gå, skjuter alltid bågskytten.
// Bågskytten har inget avdrag för vattnet och ingen bonus för häst ombord.
export const DECK_ARCHER_RULES = 84;
export const deckArcher = (world, unit) => ((world?.rulesVersion ?? 1) >= DECK_ARCHER_RULES && UNIT_TYPES[unit.type]?.naval
  ? (world.units ?? []).find(u => u.aboard === unit.id && u.owner === unit.owner && isRanged(u)) ?? null : null);
// Enheten som skjuter när unit anfaller rutan: bågskytten själv eller den på däck; null = närstrid
// shoot: spelaren har valt att bågskytten på däck ska skjuta på en enhet på vattnet på rutan bredvid
export function shooterAt(world, unit, q, r, shoot = false) {
  if (isRanged(unit)) return unit;
  const archer = deckArcher(world, unit);
  if (!archer) return null;
  const grid = gridOf(world.map), beside = grid.dist(unit, { q, r }) <= 1 && terrainInfo(world.map.terrain[grid.index(q, r)])?.sea;
  return beside && !shoot ? null : { ...archer, q: unit.q, r: unit.r };
}

// Sätten att anfalla en enhet på vattnet på rutan bredvid när galären har en bågskytt ombord: { melee, shoot } (true = går), annars null
export function deckChoice(world, unit, q, r) {
  if (!deckArcher(world, unit) || shooterAt(world, unit, q, r)) return null;
  return { melee: !attackProblem(world, unit, q, r), shoot: !attackProblem(world, unit, q, r, true) };
}

// Krigaren eller spjutmannen på däck (Gustafs beslut 2026-12-22, regelversion 84): anfaller galären land på rutan bredvid är det enheten
// ombord som strider, med sin egen styrka och hälsa och bonusar som på land, men −25 % (DECK_ATTACK; i kanot −50 %). Den tar skadan,
// och faller fienden går den i land. Den måste kunna landsättas där (reachableTiles). null = ingen sådan enhet eller annat mål
export const DECK_ATTACK = -0.25, FROM_DECK = "Från galär";
export const deckFighter = (world, unit) => ((world?.rulesVersion ?? 1) >= DECK_ARCHER_RULES && UNIT_TYPES[unit.type]?.naval
  ? (world.units ?? []).find(u => u.aboard === unit.id && u.owner === unit.owner && isMilitary(u) && !siegeOf(u) && !UNIT_TYPES[u.type]?.civilian && !isRanged(u)) ?? null : null);
export function landerAt(world, unit, q, r) {
  const fighter = deckFighter(world, unit), grid = gridOf(world.map);
  if (!fighter || grid.dist(unit, { q, r }) !== 1 || terrainInfo(world.map.terrain[grid.index(q, r)])?.sea) return null;
  return { ...fighter, q: unit.q, r: unit.r };
}
// Avdraget för den som anfaller från vattnet: { name, value } (value 0 = inget)
const waterAttack = (u, map, rules) => (u.aboard != null && !isRanged(u) ? { name: FROM_DECK, value: DECK_ATTACK }
  : { name: ON_WATER, value: inCanoe(u, map, rules) ? CANOE_ATTACK : 0 });

// Försvarsbonus på en ruta: terrängens plus flodens (0.25 = +25 %)
export function tileDefense(map, i) {
  const t = map.terrain[i];
  return (terrainInfo(t)?.defense ?? 0) + (map.rivers?.[i]?.length ? FEATURES.river?.defense ?? 0 : 0);
}

// Försvarsbonus för en figur som försvarar sig: rutans plus förskansningens (FORTIFY_BONUS) plus en trämur.
// cities: boningarna. En boning försvarar som ett fält (Gustafs beslut 2026-12-04): ingen bonus för
// terrängen eller en flod där; förskansning gäller som vanligt.
// Trämur (Gustafs beslut 2026-12-05): i en boning med pallisad, eller på en ruta med träfästning (som fungerar
// som pallisaden), får den som försvarar sig +50 % (WALL_DEFENSE). forts: state.forts (i vyn map.forts).
export const WALL_DEFENSE = 0.5;
const cityAt = (unit, map, cities) => { const g = gridOf(map), i = g.index(unit.q, unit.r); return (cities ?? []).find(c => g.index(c.q, c.r) === i) ?? null; };
const onCity = (unit, map, cities) => !!cityAt(unit, map, cities);
// "Ringmur", "Träpallisad", "Stenfästning", "Träfästning" eller null
export function wallAt(unit, map, cities = null, forts = null) {
  const c = cityAt(unit, map, cities), b = c?.wallHp === 0 ? null : c?.buildings;   // en nedslagen mur skyddar inte (regelversion 60)
  if (b?.includes("stonewall")) return "Ringmur";   // stenmur: samma +50 % (Gustafs beslut 2026-12-18)
  if (b?.includes("palisade")) return "Träpallisad";
  const f = (forts ?? map.forts ?? {})[gridOf(map).index(unit.q, unit.r)];
  if (f && f.hp !== 0) return f.kind === "stone" ? "Stenfästning" : "Träfästning";   // stenfästning: samma +50 % (2026-12-18)
  return null;
}
// I kanot (Gustafs beslut 2026-12-14): en stridande enhet på vattnet försvarar sig med −50 % (CANOE_DEFENSE) och anfaller
// med −50 % (CANOE_ATTACK), även när en bågskytt skjuter.
export const CANOE_DEFENSE = -0.5, CANOE_ATTACK = -0.5;
// Regelversion 73 (Gustafs beslut 2026-12-21): gäller bara landenheter på vattnet, inte skepp (galären)
export const inCanoe = (unit, map, rules = 1) => !!terrainInfo(map.terrain[gridOf(map).index(unit.q, unit.r)])?.sea
  && unit.aboard == null && !(rules >= 73 && UNIT_TYPES[unit.type]?.naval);
export const ON_WATER = "På vatten";
// Regelversion 73 (Gustafs beslut 2026-12-21): ett skepp som anfaller en landenhet på vattnet tar ingen skada, som den som skjuter
export const shipUnharmed = (world, unit, foe) => (world.rulesVersion ?? 1) >= 73 && !!UNIT_TYPES[unit.type]?.naval && !!foe
  && !UNIT_TYPES[foe.type]?.naval && inCanoe(foe, world.map, world.rulesVersion ?? 1);   // namnet i anfallsrutan (förut "I kanot"; Gustafs önskemål 2026-12-21)
// Boning på en flod (Gustafs beslut 2026-12-14, regelversion 27): den som försvarar boningen får +25 % (RIVER_CITY_DEFENSE).
export const RIVER_CITY_DEFENSE = 0.25;
export const riverCity = (unit, map, cities, rules = 1) => rules >= 27 && onCity(unit, map, cities)
  && !!map.rivers?.[gridOf(map).index(unit.q, unit.r)]?.length;
// Mot distansanfall ger floden ingen försvarsbonus, varken flodrutan eller boningen vid floden (Gustafs beslut 2026-12-14,
// regelversion 27).
export const riverHelps = (rules, vsRanged) => !(vsRanged && rules >= 27);
const riverDefense = (map, i) => (map.rivers?.[i]?.length ? FEATURES.river?.defense ?? 0 : 0);
// En boning räknas som ett fält, men från regelversion 31 ger en boning på en kulle kullens försvarsbonus (Gustafs beslut 2026-12-15)
export const cityHillDefense = (map, i, rules = 1) => (rules >= 31 && map.terrain[i] === "hill" ? terrainInfo("hill")?.defense ?? 0 : 0);
// rules: spelets regelversion; vsRanged: anfallet är ett distansanfall
export function defenseBonus(unit, map, cities = null, forts = null, rules = 1, vsRanged = false) {
  const i = gridOf(map).index(unit.q, unit.r);
  const tile = onCity(unit, map, cities) ? cityHillDefense(map, i, rules) : tileDefense(map, i) - (riverHelps(rules, vsRanged) ? 0 : riverDefense(map, i));
  return tile + (isFortified(unit) ? FORTIFY_BONUS : 0) + (wallAt(unit, map, cities, forts) ? WALL_DEFENSE : 0)
    + (inCanoe(unit, map, rules) ? CANOE_DEFENSE : 0) + (riverCity(unit, map, cities, rules) && riverHelps(rules, vsRanged) ? RIVER_CITY_DEFENSE : 0);
}

// Styrkan i en strid: grundstyrka (distansstyrkan när en bågskytt skjuter), lägre när figuren är
// skadad (halv styrka vid nästan 0), och för den som försvarar sig rutans och förskansningens
// försvarsbonus. En bågskytt som själv blir anfallen försvarar sig med sin vanliga styrka.
// world: spelet eller vyn, för ägarens era (eraStrength); utan den bara enhetens och utrustningens styrka
export function combatStrength(unit, map, defending, cities = null, forts = null, rules = 1, vsRanged = false, world = null) {
  const base = !defending && isRanged(unit) ? unitRangedStrength(unit, world) : unitStrength(unit, world);   // med utrustning (flintyxa) och era
  const health = 0.5 + 0.5 * (unitHp(unit) / maxHp(unit));
  return base * health * (defending ? 1 + defenseBonus(unit, map, cities, forts, rules, vsRanged) : 1 + waterAttack(unit, map, rules).value);
}

// Slumpen i skadan: ±DAMAGE_SPREAD lika sannolikt; regelversion 32–33 ingen; från 34 nedtonad: oftast den väntade skadan,
// ±1 med 20 % chans åt vardera hållet (Gustafs beslut 2026-12-15). Ger [{ d: tillägg, p: sannolikhet }].
export const DAMAGE_SWING = 0.2;
export function damageRolls(rules = 1) {
  if (rules >= 34) return [{ d: -1, p: DAMAGE_SWING }, { d: 0, p: 1 - 2 * DAMAGE_SWING }, { d: 1, p: DAMAGE_SWING }];
  if (rules >= 32) return [{ d: 0, p: 1 }];
  return Array.from({ length: 2 * DAMAGE_SPREAD + 1 }, (_, k) => ({ d: k - DAMAGE_SPREAD, p: 1 / (2 * DAMAGE_SPREAD + 1) }));
}
// Skadan i hela poäng med sannolikheter, utifrån den väntade skadan: [{ damage, p }]. Regelversion 107 (Gustafs beslut 2026-12-25): decimalen
// är chansen till en poäng till (2,6 ger 3 i 60 % av fallen, annars 2), så att varje bonus märks; förut vanlig avrundning. Sedan slumpen ovan.
export function damageOdds(expected, rules = 1, min = 0) {
  const low = Math.floor(expected + 1e-9), part = Math.max(0, expected - low), odds = new Map();
  const bases = rules >= BALANCE_RULES ? [[low, 1 - part], [low + 1, part]].filter(([, p]) => p > 1e-9) : [[Math.round(expected), 1]];
  for (const [base, pb] of bases) for (const { d, p } of damageRolls(rules)) { const damage = Math.max(min, base + d); odds.set(damage, (odds.get(damage) ?? 0) + pb * p); }
  return [...odds].map(([damage, p]) => ({ damage, p })).sort((a, b) => a.damage - b.damage);
}
// Spjutmannen får +50 % mot en enhet till häst, både när han anfaller och försvarar sig (Gustafs beslut 2026-12-16)
export const ANTI_HORSE = 0.5;
export const antiHorse = (u, foe) => (u?.type === "spearman" && foe?.gear?.horse?.ready ? ANTI_HORSE : 0);
// Krigaren får +25 % mot en spjutman (Gustafs beslut 2026-12-25): regelversion 105 bara när den anfaller, från 106 i alla strider
export const ANTI_SPEAR_RULES = 105, ANTI_SPEAR_ALL_RULES = 106, ANTI_SPEAR = 0.25;
export const antiSpear = (u, foe, rules = 1, defending = false) => (rules >= (defending ? ANTI_SPEAR_ALL_RULES : ANTI_SPEAR_RULES) && u?.type === "warrior" && !(rules >= BALANCE_RULES && u.gear?.horse?.ready) && foe?.type === "spearman" ? ANTI_SPEAR : 0);
// Regelversion 107 (Gustafs beslut 2026-12-25): bara till fots
// Regelversion 37 (Gustafs beslut 2026-12-16): en enhet till häst får +25 % när striden står på öppen mark (fält, tundra,
// öken) – rutan där försvararen står, både för en ryttare som försvarar sig där och en som anfaller dit. Floden spelar ingen roll.
export const OPEN_GROUND = ["field", "tundra", "desert"], HORSE_OPEN = 0.25;
export const horseOpen = (u, map, battleTile, rules = 1) =>
  (rules >= 37 && !(u?.aboard != null && isRanged(u)) && u?.gear?.horse?.ready && OPEN_GROUND.includes(map.terrain[battleTile]) ? HORSE_OPEN : 0);
// Väntad skada (utan slump): { toDefender, toAttacker }
export function expectedDamage(attStrength, defStrength) {
  const r = attStrength / Math.max(0.01, defStrength);
  return { toDefender: BASE_DAMAGE * Math.sqrt(r), toAttacker: BASE_DAMAGE / Math.sqrt(r) };
}

// Förhandsbesked om ett anfall, med samma regler som applyAttack: båda sidornas styrka och vad den
// består av, väntad skada, och utfallets sannolikheter (slumpen ±DAMAGE_SPREAD är lika sannolik åt
// båda hållen och oberoende för de två sidorna). Fiendens hälsa syns (playerView skickar den);
// saknas den är figuren oskadd.
// Ger { military: null, civilians } om det bara står civila på rutan.
export function predictAttack(world, unit, q, r, shoot = false) {
  const grid = gridOf(world.map), at = grid.index(q, r);
  const { military, civilians } = enemiesAt(world, unit.owner, at);
  if (!military) return { military: null, civilians };
  const shooter = shooterAt(world, unit, q, r, shoot), ranged = !!shooter, fighter = shooter ?? landerAt(world, unit, q, r) ?? unit;   // enheten på däck strider för galären
  const side = (u, defending, foe) => {
    const tile = grid.index(u.q, u.r), t = world.map.terrain[tile];
    const city = onCity(u, world.map, world.cities);   // i en boning: som ett fält
    const open = horseOpen(u, world.map, battleTile, world.rulesVersion ?? 1);
    const bonuses = !defending ? [waterAttack(u, world.map, world.rulesVersion ?? 1), { name: "Mot häst", value: antiHorse(u, foe) },
      { name: "Mot spjutman", value: antiSpear(u, foe, world.rulesVersion ?? 1) },
      { name: "Till häst på öppen mark", value: open }].filter(b => b.value) : [
      { name: "Mot häst", value: antiHorse(u, foe) },
      { name: "Mot spjutman", value: antiSpear(u, foe, world.rulesVersion ?? 1, true) },
      { name: "Till häst på öppen mark", value: open },
      { name: terrainInfo(t)?.name ?? "Terrängen", value: city ? cityHillDefense(world.map, tile, world.rulesVersion ?? 1) : terrainInfo(t)?.defense ?? 0 },
      { name: "Flod", value: !city && riverHelps(world.rulesVersion ?? 1, ranged) && world.map.rivers?.[tile]?.length ? FEATURES.river?.defense ?? 0 : 0 },
      { name: "Förskansad", value: isFortified(u) ? FORTIFY_BONUS : 0 },
      { name: wallAt(u, world.map, world.cities, world.forts) ?? "", value: wallAt(u, world.map, world.cities, world.forts) ? WALL_DEFENSE : 0 },
      { name: ON_WATER, value: inCanoe(u, world.map, world.rulesVersion ?? 1) ? CANOE_DEFENSE : 0 },
      { name: "Boning vid flod", value: riverCity(u, world.map, world.cities, world.rulesVersion ?? 1) && riverHelps(world.rulesVersion ?? 1, ranged) ? RIVER_CITY_DEFENSE : 0 },
    ].filter(b => b.value);
    const base = !defending && isRanged(u) ? unitRangedStrength(u, world) : unitStrength(u, world);
    return { unit: u, base, hp: unitHp(u), maxHp: maxHp(u),
      health: 0.5 + 0.5 * (unitHp(u) / maxHp(u)), bonuses,
      strength: combatStrength(u, world.map, defending, world.cities, world.forts, world.rulesVersion ?? 1, ranged, world) * (1 + antiHorse(u, foe) + antiSpear(u, foe, world.rulesVersion ?? 1, defending) + open) };
  };
  const battleTile = grid.index(military.q, military.r);   // striden står på försvararens ruta
  const attacker = side(fighter, false, military), defender = side(military, true, fighter);
  const expected = expectedDamage(attacker.strength, defender.strength);
  const unharmed = ranged || shipUnharmed(world, unit, military), siege = !!siegeOf(unit);   // murbräckan skadar inte försvararen
  if (unharmed) expected.toAttacker = 0;
  const rules = world.rulesVersion ?? 1, none = [{ damage: 0, p: 1 }];
  const outcomes = [];
  for (const { damage: toDefender, p: pa } of siege ? none : damageOdds(expected.toDefender, rules)) for (const { damage: toAttacker, p: pb } of unharmed ? none : damageOdds(expected.toAttacker, rules)) {
    let defHp = defender.hp - toDefender, attHp = attacker.hp - toAttacker;
    if (defHp <= 0 && attHp <= 0) attHp = 1;   // som i applyAttack: båda kan inte falla
    outcomes.push({ toDefender, toAttacker, defenderFalls: defHp <= 0, attackerFalls: attHp <= 0, p: pa * pb });
  }
  const range = k => [Math.min(...outcomes.map(o => o[k])), Math.max(...outcomes.map(o => o[k]))];
  const chance = k => outcomes.filter(o => o[k]).reduce((s, o) => s + o.p, 0);
  return { military, civilians, ranged, fighter, unharmed, siege, attacker, defender, expected, outcomes,
    toDefender: range("toDefender"), toAttacker: range("toAttacker"),
    defenderFalls: chance("defenderFalls"), attackerFalls: chance("attackerFalls") };
}

// Fiender på en ruta: { military, civilians }
function enemiesAt(world, seat, i) {
  const grid = gridOf(world.map);
  const here = world.units.filter(u => u.owner !== seat && grid.index(u.q, u.r) === i);
  // en galär försvarar enheten den bär (som följer med i döden; se applyAttack)
  return { military: here.find(u => isMilitary(u) && u.aboard == null) ?? here.find(isMilitary) ?? null, civilians: here.filter(u => !isMilitary(u) && u.aboard == null) };
}

// Murar (regelversion 60, Gustafs beslut 2026-12-19): så länge en annan spelares pallisad eller ringmur står träffar varje anfall mot
// boningen både muren och den som försvarar den, var för sig. Muren skadar inte anfallaren. Muren försvarar sig med sin
// styrka (wallStrength) plus boningens bonus för kulle och flod (floden inte mot skott; Claudes val).
export function wallTarget(world, seat, i) {
  const grid = gridOf(world.map);
  const city = (world.cities ?? []).find(c => c.owner !== seat && grid.index(c.q, c.r) === i && wallStands(world, c));
  if (city) return city;
  // en annan spelares fästning (regelversion 101, Gustafs beslut 2026-12-25): som en mur, med .fort = rutan
  const fort = fortWall(world, i);
  return fort && fort.owner !== seat && wallStands(world, fort) ? fort : null;
}
function wallDefenses(world, city, ranged) {
  const i = gridOf(world.map).index(city.q, city.r), rules = world.rulesVersion ?? 1;
  return [{ name: "Kulle", value: cityHillDefense(world.map, i, rules) },
    { name: city.fort != null ? "Flod" : "Boning vid flod", value: world.map.rivers?.[i]?.length && riverHelps(rules, ranged) ? RIVER_CITY_DEFENSE : 0 }].filter(b => b.value);
}
// Anfallarens och murens styrka och den väntade skadan på muren
function wallFight(world, unit, city) {
  const shooter = shooterAt(world, unit, city.q, city.r);
  const bonuses = wallDefenses(world, city, !!shooter);
  const siege = siegeOf(unit);   // murbräckan: egen styrka mot muren och dubbel skada
  const attack = combatStrength(shooter ?? landerAt(world, unit, city.q, city.r) ?? unit, world.map, false, null, null, 1, false, world) * (siege ? siege.strength / unitStrength(unit, world) : 1);
  const strength = wallStrength(world, city) * (1 + bonuses.reduce((s, b) => s + b.value, 0));
  return { bonuses, attack, strength, expected: expectedDamage(attack, strength).toDefender * (siege?.factor ?? 1) };
}
// Siffrorna till anfallsrutan när muren är målet
export function predictWall(world, attackingUnit, q, r) {
  const city = wallTarget(world, attackingUnit.owner, gridOf(world.map).index(q, r));
  if (!city) return null;
  const f = wallFight(world, attackingUnit, city), damage = damageOdds(f.expected, world.rulesVersion ?? 1, 1).map(x => x.damage);
  const unit = shooterAt(world, attackingUnit, q, r) ?? landerAt(world, attackingUnit, q, r) ?? attackingUnit;
  const base = siegeOf(unit)?.strength ?? (isRanged(unit) ? unitRangedStrength(unit, world) : unitStrength(unit, world));
  return { city, siege: siegeOf(unit), building: wallOf(city), ranged: isRanged(unit), damage: [Math.min(...damage), Math.max(...damage)],
    attacker: { unit, base, hp: unitHp(unit), maxHp: maxHp(unit), health: 0.5 + 0.5 * (unitHp(unit) / maxHp(unit)), strength: f.attack,
      bonuses: [waterAttack(unit, world.map, world.rulesVersion ?? 1)].filter(b => b.value) },
    defender: { base: wallStrength(world, city), hp: wallHp(city), maxHp: wallMax(city), bonuses: f.bonuses, strength: f.strength } };
}

// Distansanfall (Gustafs beslut): en bågskytt skjuter på en fiende inom sin räckvidd (range) och tar
// själv ingen skada; bara försvararen skadas. Den går inte in på rutan om fienden faller, och den
// skjuter på figurer som kan strida (civila på samma ruta klarar sig). Från regelversion 86 (Gustafs beslut 2026-12-22)
// kan den också skjuta på civila (arbetare, bosättare) som står utan försvarare: de dör direkt. På två rutors avstånd krävs fri
// sikt: står en ruta som skymmer sikten (blocksSight i terrain.js: kulle, skog, berg) emellan når den
// bara en ruta. Ligger målet snett finns två rutor emellan; det räcker att en av dem är fri
// (Claudes tolkning).
// Från en kulle (Gustafs beslut 2026-12-05): bågskytten ser över kullar och skog, så bara ett berg emellan
// (terräng med `blocksSightFromHill`) stoppar skottet; målrutans terräng spelar ingen roll.
export function hasLineOfSight(map, from, to) {
  const grid = gridOf(map);
  const d = grid.dist(grid.coord(from), grid.coord(to));
  if (d <= 1) return true;
  const high = map.terrain[from] === "hill";
  const blocks = j => (high ? terrainInfo(map.terrain[j])?.blocksSightFromHill : terrainInfo(map.terrain[j])?.blocksSight);
  const near = new Set(grid.neighbors(from).map(n => n.j).filter(j => j !== undefined));
  const between = grid.neighbors(to).map(n => n.j).filter(j => j !== undefined && near.has(j));
  return between.some(j => !blocks(j));
}

// Varför figuren inte kan anfalla rutan, eller null om det går
export function attackProblem(world, unit, q, r, shoot = false) {
  if (!isMilitary(unit) && !siegeOf(unit)) return "Bara stridande enheter kan anfalla";
  if (unit.aboard != null) return `${theUnitCap(unit, world)} är ombord på en galär`;
  if (movesLeft(unit) <= 0) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  const grid = gridOf(world.map);
  const dist = grid.dist(unit, { q, r });
  const shooter = shooterAt(world, unit, q, r, shoot), ranged = !!shooter;
  if (!ranged && dist !== 1) return "Man kan bara anfalla en granne-ruta";
  if (ranged && (dist < 1 || dist > UNIT_TYPES[shooter.type].range)) return "Utom räckhåll";
  const i = grid.index(q, r);
  if (ranged && !hasLineOfSight(world.map, grid.index(unit.q, unit.r), i))
    return world.map.terrain[grid.index(unit.q, unit.r)] === "hill" ? "Ingen fri sikt (berg emellan)" : "Ingen fri sikt (kulle, skog eller berg emellan)";
  // regelversion 18 (Gustafs önskemål 2026-12-13): en figur på en kulle kan bara beskjutas från rutan bredvid, om
  // bågskytten inte själv står på en kulle
  if (ranged && dist > 1 && rulesAtLeast(world, 18) && world.map.terrain[i] === "hill" && world.map.terrain[grid.index(unit.q, unit.r)] !== "hill")
    return "Den står på en kulle: stå bredvid, eller själv på en kulle";
  const { military, civilians } = enemiesAt(world, unit.owner, i);
  const wall = wallTarget(world, unit.owner, i);
  if (!military && !civilians.length && !wall) return "Det finns ingen fiende där";
  if (ranged && !military && !wall && !rulesAtLeast(world, 86)) return "Distansanfall träffar bara stridande enheter";
  if (siegeOf(unit) && !wall) return `${theUnitCap(unit, world)} kan bara anfalla murar`;
  // regelversion 78 (Gustafs beslut 2026-12-21): en landenhet utan distansanfall kan inte anfalla ett skepp
  if (!ranged && military && rulesAtLeast(world, 78) && UNIT_TYPES[military.type]?.naval && !UNIT_TYPES[unit.type]?.naval)
    return `${theUnitCap(unit, world)} kan inte anfalla ett skepp – bara skepp och bågskyttar kan det`;
  // närstrid: figuren måste ha kunnat gå in på rutan om fienden inte stått där (Gustafs beslut 2026-12-04)
  if (!ranged) {
    const empty = { ...world, units: (world.units ?? []).filter(u => u.owner === unit.owner || grid.index(u.q, u.r) !== i) };
    const goes = landerAt(world, unit, q, r) ?? unit;   // enheten på däck: måste kunna landsättas på rutan
    if (!reachableTiles(empty, goes, { attackAt: i, ignoreWalls: !!wall }).has(i)) return `${theUnitCap(goes, world)} har inte förflyttning nog för att gå in på rutan`;
  }
  return null;
}

// Rutor figuren kan anfalla just nu (index): granne-rutor, eller för en bågskytt alla rutor inom räckhåll
export function attackTargets(world, unit) {
  const grid = gridOf(world.map);
  const out = new Set();
  if ((!isMilitary(unit) && !siegeOf(unit)) || movesLeft(unit) <= 0) return out;
  const shooter = isRanged(unit) ? unit : deckArcher(world, unit);
  const reach = shooter ? UNIT_TYPES[shooter.type].range : 1;
  let ring = [grid.index(unit.q, unit.r)];
  const seen = new Set(ring);
  for (let d = 0; d < reach; d++) {
    const next = [];
    for (const i of ring) for (const { j } of grid.neighbors(i)) if (j !== undefined && !seen.has(j)) { seen.add(j); next.push(j); }
    for (const j of next) { const { q, r } = grid.coord(j); if (!attackProblem(world, unit, q, r) || (shooter && shooter !== unit && !attackProblem(world, unit, q, r, true))) out.add(j); }
    ring = next;
  }
  return out;
}

// Anfallet. Ger nytt tillstånd och en händelse (med vilka andra spelare som såg det).
// Vid närstrid mot en annan spelares boning: faller försvararen går anfallaren in, och först då väljer
// spelaren att ta över eller rasera den (state.pendingCapture, chooseCapture i game.js; Gustafs beslut 2026-12-04)
// shoot: se shooterAt
export function applyAttack(state, seat, unitId, q, r, shoot = false) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = attackProblem(state, unit, q, r, shoot);
  if (problem) throw new Error(problem);

  const grid = gridOf(state.map);
  const from = grid.index(unit.q, unit.r), to = grid.index(q, r);
  const target = grid.coord(to);
  const cityHere = (state.cities ?? []).some(c => c.owner !== seat && grid.index(c.q, c.r) === to);
  const seenBy = [];
  for (let s = 0; s < state.settings.players; s++) {
    if (s === seat) continue;
    const vis = visibleTiles(state, s);
    if (vis.has(from) || vis.has(to)) seenBy.push(s);
  }
  const { military, civilians } = enemiesAt(state, seat, to);
  const combats = state.combats ?? 0;
  const walled = wallTarget(state, seat, to);
  const rng = makeRng(((state.map.seed ?? 1) ^ Math.imul(combats + 1, 0x9e3779b1)) >>> 0);
  const rolls = damageRolls(state.rulesVersion ?? 1);
  // regelversion 1–31: samma dragning som förut (lika sannolikt); 34: efter sannolikheterna; 32–33: ingen slump
  const roll = () => {
    if (rolls.length === 1) return 0;
    const x = rng();
    if ((state.rulesVersion ?? 1) < 32) return Math.floor(x * (2 * DAMAGE_SPREAD + 1)) - DAMAGE_SPREAD;
    let acc = 0;
    for (const r of rolls) { acc += r.p; if (x < acc) return r.d; }
    return rolls[rolls.length - 1].d;
  };
  // skadan av ett anfall: från regelversion 107 en dragning ur damageOdds, förut avrundad plus slumpen
  const strike = (expected, min = 0) => {
    if (!rulesAtLeast(state, BALANCE_RULES)) return Math.max(min, Math.round(expected) + roll());
    const x = rng(), odds = damageOdds(expected, state.rulesVersion, min);
    let acc = 0;
    for (const o of odds) { acc += o.p; if (x < acc) return o.damage; }
    return odds[odds.length - 1].damage;
  };

  const shooter = shooterAt(state, unit, q, r, shoot), ranged = !!shooter, lander = shooter ? null : landerAt(state, unit, q, r), fighter = shooter ?? lander ?? unit;   // enheten på däck strider för galären
  // muren och försvararen anfalls var för sig i samma anfall (Gustafs beslut 2026-12-19): muren ger försvararen skydd om den stod när
  // anfallet började, och anfallaren skadas bara av försvararen
  let wall = null;
  let attHp = unitHp(fighter), defHp = military ? unitHp(military) : 0;
  let toAttacker = 0, toDefender = 0;
  if (military) {
    const at = grid.index(military.q, military.r), rv = state.rulesVersion ?? 1;
    const exp = expectedDamage(combatStrength(fighter, state.map, false, null, null, 1, false, state) * (1 + antiHorse(fighter, military) + antiSpear(fighter, military, rv) + horseOpen(fighter, state.map, at, rv)),
      combatStrength(military, state.map, true, state.cities, state.forts, rv, ranged, state) * (1 + antiHorse(military, fighter) + antiSpear(military, fighter, rv, true) + horseOpen(military, state.map, at, rv)));
    toDefender = siegeOf(unit) ? 0 : strike(exp.toDefender);
    toAttacker = ranged || shipUnharmed(state, unit, military) ? 0 : strike(exp.toAttacker);   // den som skjuter (och skeppet mot en båt) skadas inte
    defHp -= toDefender;
    attHp -= toAttacker;
    if (defHp <= 0 && attHp <= 0) attHp = 1;   // båda kan inte falla: anfallaren klarar sig knappt
  }
  if (walled) {
    const before = wallHp(walled), damage = Math.min(before, strike(wallFight(state, unit, walled).expected, 1));
    wall = { ...(walled.fort != null ? { fort: walled.fort } : { cityId: walled.id, city: walled.name }), owner: walled.owner, building: wallOf(walled), damage, hp: before - damage, max: wallMax(walled) };
  }
  const shut = !!wall && wall.hp > 0;   // muren står kvar: ingen går in, och civila innanför klarar sig
  const defenderDied = !military || defHp <= 0;
  const attackerDied = attHp <= 0;
  // civila på rutan förstörs när anfallaren går in; ett skott dödar dem bara om de står utan försvarare (regelversion 86, attackProblem)
  const cargo = military ? state.units.filter(u => u.aboard === military.id) : [];   // galärens last går under med den
  const destroyed = defenderDied && (military || !wall) ? [...(military ? [military] : []), ...cargo, ...((ranged && military) || shut ? [] : civilians)] : [];
  const gone = new Set(destroyed.map(u => u.id));
  if (attackerDied) {
    gone.add(fighter.id);
    if (!lander) for (const u of state.units) if (u.aboard === unit.id) gone.add(u.id);   // en galär som faller när den anfaller: lasten går under (2026-12-17)
  }

  // en mur utan försvarare: figuren står kvar även när muren faller, och går in med ett eget drag
  const moved = !!(defenderDied && !attackerDied && !ranged && !shut && (military || !wall));
  // in i en annan spelares boning: spelaren väljer sedan att ta över eller rasera den
  const capturing = moved && cityHere && !state.units.some(u => u.owner !== seat && !gone.has(u.id) && grid.index(u.q, u.r) === to);
  const units = state.units.filter(u => !gone.has(u.id)).map(u => {
    if (u.id === unit.id) {   // den som anfaller är inte förskansad längre
      const { fortify, ...rest } = u;
      return { ...rest, ...(fighter === unit ? { hp: attHp } : {}), mp: 0, riverStep: true, acted: true, facing: facingAngle(grid, unit, target), ...(moved && !lander ? { q: target.q, r: target.r } : {}) };   // vänd mot fienden
    }
    // enheten som anföll från däck: kvar ombord, eller i land om fienden föll
    if (lander && u.id === lander.id) {
      const { aboard, ...rest } = u;
      return { ...rest, hp: attHp, mp: 0, riverStep: true, acted: true, facing: facingAngle(grid, unit, target), ...(moved ? { q: target.q, r: target.r } : { aboard }) };
    }
    // en figur som bränner något eller håller på att förskansa sig och anfalls avbryter det (Gustafs önskemål 2026-12-07);
    // en färdig förskansning står kvar
    if (military && u.id === military.id) {
      const { raze, fortify, ...rest } = u;
      return { ...rest, hp: defHp, ...(fortify && fortify !== "pending" ? { fortify } : {}) };
    }
    if (ranged && u.id === fighter.id) return { ...u, mp: 0, acted: true };   // bågskytten på däck har också gjort sitt
    if (moved && !lander && u.aboard === unit.id) return { ...u, q: target.q, r: target.r };   // galärens last följer med
    return u;
  });
  let next = { ...state, units, combats: combats + 1,
    ...(wall?.cityId != null ? { cities: state.cities.map(c => (c.id === wall.cityId ? { ...c, wallHp: wall.hp, wallHit: true } : c)) }
      // regelversion 69 (Gustafs beslut 2026-12-20): även ett anfall mot en boning med nedslagen mur hindrar arbetet på muren;
      // regelversion 75 (2026-12-21): alla anfall mot en boning, även utan mur
      : rulesAtLeast(state, 69) ? { cities: state.cities.map(c => (c.owner !== seat && (wallOf(c) || rulesAtLeast(state, 75)) && grid.index(c.q, c.r) === to ? { ...c, wallHit: true } : c)) } : {}) };
  // fästningen (regelversion 101): skadan, och ett anfall mot den, även när den redan är nedslagen, stoppar reparationen en runda
  const fort = rulesAtLeast(state, FORT_HP_RULES) ? state.forts?.[to] : null;
  if (fort && fort.owner !== seat) next.forts = { ...state.forts, [to]: { ...fort, ...(wall?.fort != null ? { hp: wall.hp } : {}), hit: true } };
  if (capturing) next.pendingCapture = { seat, tile: to };
  const explored = new Set(state.explored[seat]);
  for (const i of visibleTiles(next, seat)) explored.add(i);
  next.explored = state.explored.map((e, s) => (s === seat ? [...explored].sort((a, b) => a - b) : e));

  const info = u => eventUnit(u, state);
  // relationen (Gustafs beslut 2026-12-04): anfall inom den anfallnas gränser → krig, annars fientlig
  const unitOwner = state.units.find(u => u.owner !== seat && grid.index(u.q, u.r) === to)?.owner;
  const victim = unitOwner ?? wall?.owner;
  const inside = borderOwners(state).get(to) === victim;
  // anfall mot en allierads enhet ger ryktet Förrädare (Gustafs önskemål 2026-12-25); en tom mur eller fästning räknas inte (Claudes val)
  if (unitOwner != null && relationBetween(state, seat, unitOwner) === "allied") next = addReputation(next, seat, "traitor");
  const after = victim == null ? next : worsenRelation(next, seat, victim, inside ? "war" : "hostile");
  return {
    state: after,
    event: { type: "attack", seat, payload: {
      attacker: { ...info(lander ?? unit), from: [unit.q, unit.r] }, ...(lander ? { ship: info(unit) } : {}), at: [target.q, target.r],
      defender: military ? info(military) : null, civilians: shut || (wall && !military) ? [] : civilians.map(info),
      toAttacker, toDefender, attackerDied, defenderDied: !!military && defenderDied, moved, ranged, ...(ranged && fighter.id !== unit.id ? { shooter: fighter.type } : {}), seenBy, ...(wall ? { wall } : {}),
      ...(military?.raze && !defenderDied ? { razeStopped: true } : {}),
      ...(military?.fortify === "pending" && !defenderDied ? { fortifyStopped: true } : {}),
      // anfall utanför den anfallnas gräns som gör relationen fientlig: den anfallna får en notis (Gustafs önskemål 2026-12-12);
      // var den redan fientlig kommer ingen ny notis
      ...(victim != null && !inside && relationBetween(state, seat, victim) !== "hostile" && relationBetween(after, seat, victim) === "hostile"
        ? { hostileTo: victim } : {}),
      // anfall inom gränsen som gjorde krig av relationen: notis till den anfallna (Gustafs önskemål 2026-12-12)
      ...(victim != null && inside && relationBetween(state, seat, victim) !== "war" ? { warTo: victim } : {}),
    } },
  };
}
