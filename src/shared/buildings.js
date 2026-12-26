// Byggnader, murar och projekt: tabellerna och vad de kräver.
import { playerEra, playerTechs, TECHS } from "./techs.js";
import { UNIT_TYPES } from "./units.js";
import { round1, rulesAtLeast } from "./rules.js";

// Byggnader (Gustafs beslut 2026-12-05): byggs i boningen som en enhet (city.build) och står sedan i
// city.buildings (en av varje). needs: resurs som tas i anspråk när byggnaden är klar (som för enheter).
// Pallisad (trämur): vad den gör bestämmer Gustaf senare; kostnaden är Claudes förslag.
// requires: teknologin som krävs (Gustafs beslut 2026-12-14). rules (valfritt): finns bara i spel med minst den regelversionen.
export const BUILDINGS = {
  palisade: { name: "Träpallisad", cost: 30, hp: 10, strength: 3, strengthAncient: 4,   // murens hälsa och styrka
    needs: "wood", requires: "woodworking",
    icon: `<path d="M4 21V8l2-3 2 3v13zM10 21V7l2-3 2 3v14zM16 21V8l2-3 2 3v13z" fill="currentColor"/>
      <path d="M2.5 11.5h19M2.5 17h19" stroke="currentColor" stroke-width="1.6" opacity=".55"/>` },   // spetsade stockar
  // Större förråd (Gustafs önskemål 2026-12-10): matförrådet rymmer STORE_BIG i stället för STORE_MAX. Kostnaden är Claudes förslag, som pallisaden.
  granary: { name: "Större förråd", cost: 30, needs: "wood", food: 2,   // food: mat per runda
    requires: "agriculture",
    icon: `<path d="M3 10l9-6 9 6v11H3z" fill="currentColor"/><path d="M7 21v-6h10v6" fill="none" stroke="rgba(17,27,38,.75)" stroke-width="1.6"/>
      <path d="M7 18h10" stroke="rgba(17,27,38,.75)" stroke-width="1.4"/>` },   // bod med dörr
  // Redskapsbod (Gustafs önskemål 2026-12-13): +2 produktion per runda (production; inte gånger hastigheten), kräver ingen
  // resurs. Kostnaden är Claudes förslag, som de andra byggnaderna.
  toolshed: { name: "Redskapsbod", cost: 30, production: 2, requires: "earlytools",
    // hus med samma hammare som produktionen, men svart, i boningens fönster (Gustafs önskemål 2026-12-19)
    icon: `<path d="M1.5 10.5L12 1.5l10.5 9V22.5h-21z" fill="currentColor"/>
      <g transform="translate(1.9 4.4) scale(.8)" color="#111b26"><path d="M5 20.5l8.5-8.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M10.2 6.6l4.6-3.3 6.4 6.4-3.3 4.6-2.2-2.2-1.3 1.3-2.9-2.9 1.3-1.3z" fill="currentColor"/></g>` },
  // Stenmur (Gustafs beslut 2026-12-18): +50 % i försvar som pallisaden, kräver Stenhuggning och tar 1 sten
  // i anspråk. Murarna ersätter varandra (WALLS): byggs stenmuren där det står en pallisad rivs pallisaden när stenmuren
  // är klar, och tvärtom. Kostnaden är Claudes förslag.
  stonewall: { name: "Ringmur", cost: 60, costWas: { before: 116, cost: 40 }, hp: 20, strength: 4,   // hette Stenmur till 2026-12-19 (Gustafs beslut)
    needs: "stone", requires: "masonry",
    icon: `<path d="M3 21V9h3V6h3v3h2V6h2v3h2V6h3v3h3v12z" fill="currentColor"/>
      <path d="M3 13.5h18M3 17.5h18M8 13.5v4M16 13.5v4M12 17.5v3.5M12 9.5v4" stroke="rgba(17,27,38,.7)" stroke-width="1.2"/>` },   // murkrön
  // Barack (Gustafs beslut 2026-12-25): boningen håller units enheter till (maxUnits). Kräver Mönstring men ingen resurs.
  // Kostnaden 40 är Claudes förslag, som ringmuren.
  barracks: { name: "Barack", cost: 60, costWas: { before: 116, cost: 40 }, units: 1, requires: "muster",
    icon: `<path d="M1.500 10.500L12 1.500l10.500 9V22.500h-21z" fill="currentColor"/>
      <g stroke="#111b26" stroke-linecap="round" fill="none"><path d="M7.200 10.200l8.600 8.600M16.800 10.200l-8.600 8.600" stroke-width="2"/><path d="M6.900 15.700l3.200 3.200M17.100 15.700l-3.200 3.200" stroke-width="1.500"/></g>` },   // hus med korsade svärd (Gustafs val 2026-12-25)
  // Bibliotek (Gustafs beslut 2026-12-25): research forskning per runda till ägaren (inte gånger hastigheten, som redskapsbodens
  // produktion). Kräver Skrift men ingen resurs. Kostnad 40, som baracken.
  library: { name: "Bibliotek", cost: 60, costWas: { before: 116, cost: 40 }, research: 2, requires: "writing",
    icon: `<path d="M1.500 10.500L12 1.500l10.500 9V22.500h-21z" fill="currentColor"/>
      <path d="M12 11.800C10.300 10.400 7.800 10.200 5.600 10.700v8c2.200-.5 4.700-.3 6.400 1.100 1.700-1.400 4.200-1.600 6.400-1.100v-8c-2.200-.5-4.700-.3-6.400 1.100z" fill="#111b26"/><path d="M12 12v7.500" stroke="currentColor" stroke-width="1"/>` },   // hus med bok (Gustafs val 2026-12-25)
};
export const BUILDING_LIST = ["palisade", "stonewall", "granary", "toolshed", "barracks", "library"];
// Murar runt en boning: bara en åt gången; en ny ersätter den som står (Gustafs beslut 2026-12-18)
export const WALLS = ["palisade", "stonewall"];
// Muren som byggnaden `build` skulle ersätta i boningen, eller null
export const replacedWall = (city, build) => (WALLS.includes(build) ? (city.buildings ?? []).find(b => WALLS.includes(b) && b !== build) ?? null : null);
// Murens hälsa (Gustafs beslut 2026-12-19). city.wallHp sparas bara när muren är skadad; 0 = nedslagen: den står
// kvar som en ruin, ger inget försvar och hindrar ingen, men kan repareras (Claudes val). city.wallHit: anfallen sedan ägarens
// senaste tur tog slut – då går den inte att reparera.
export const wallOf = city => (city?.buildings ?? []).find(b => WALLS.includes(b)) ?? null;
export const wallMax = city => BUILDINGS[wallOf(city)]?.hp ?? 0;
export const wallHp = city => Math.min(wallMax(city), city?.wallHp ?? wallMax(city));
// Har boningen en mur som står (och därmed hindrar andra)?
export const wallStands = city => wallHp(city) > 0;
// Murens styrka när den anfalls (Gustafs beslut 2026-12-19): pallisaden 3, och 4 när ägaren är i tidiga antiken eller senare;
// ringmuren 4. world: spelet eller vyn (eras)
export function wallStrength(world, city) {
  const info = BUILDINGS[wallOf(city)];
  if (!info) return 0;
  const era = world.eras ? world.eras[city.owner] : playerEra(playerTechs(world, city.owner), world.rulesVersion ?? 1);
  return (era && era !== "stone" ? info.strengthAncient : null) ?? info.strength;
}
// Reparation: som att bygga muren på nytt, samma kostnad oavsett skadan, men utan ny resurs (Gustafs beslut 2026-12-19)
export const REPAIRS = Object.fromEntries(WALLS.map(b => [`repair_${b}`, { name: `Reparera ${BUILDINGS[b].name.toLowerCase()}`,
  doing: `Reparerar ${BUILDINGS[b].name.toLowerCase()}`, cost: BUILDINGS[b].cost, costWas: BUILDINGS[b].costWas, repairs: b, icon: BUILDINGS[b].icon }]));
// Reparationen som boningens mur behöver, eller null
export const repairOf = city => (wallOf(city) && wallHp(city) < wallMax(city) ? `repair_${wallOf(city)}` : null);
// Gustafs beslut 2026-12-19: muren lagas drag för drag. Produktionen blir hel hälsa, och det som inte räcker till en
// hälsa till ligger kvar i city.production. repairLeft: produktionen som återstår tills muren är hel.
const wallPointCost = (city, world) => buildCost(wallOf(city), world) / wallMax(city);   // produktion per hälsa
export const repairLeft = (city, world = null) => (wallOf(city) ? Math.max(0, round1((wallMax(city) - wallHp(city)) * wallPointCost(city, world) - (city.production ?? 0))) : 0);
export function repairWall(city, world = null) {
  const each = wallPointCost(city, world), stock = city.production ?? 0;
  const gain = Math.min(wallMax(city) - wallHp(city), Math.floor(stock / each + 1e-9)), hp = wallHp(city) + gain;
  if (hp < wallMax(city)) return { ...city, wallHp: hp, production: round1(stock - gain * each) };
  const { wallHp: _hp, ...whole } = city;
  return { ...whole, production: 0, build: null };
}
export const WALL_WAIT = "Boningen har nyss anfallits: muren kan repareras eller bytas mot en ny tidigast nästa tur, om boningen inte anfalls igen";
// Får boningen inte arbeta på sin mur just nu (nyss anfallen)? build: reparationen eller en mur
export const wallWaits = (city, build) => !!city.wallHit && (!!REPAIRS[build] || WALLS.includes(build));
// Enhetstypen eller byggnaden som ett bygge gäller
// Projekt (Gustafs önskemål 2026-12-13): väljs som ett bygge men blir aldrig klart – pågår tills spelaren byter. Under tiden
// sparas ingen produktion (Claudes val). food: mat per runda till boningen; research: forskning per runda (inte gånger
// hastigheten, Claudes val). icon: symbolen i boningens knapp.
export const PROJECTS = {
  gatherFood: { name: "Samla mat", project: true, food: 2, about: "+2 mat per runda",
    // samma ax, i samma gula färg, som symbolen för mat i boningens fönster (ICONS.food i citywindow.js; Gustafs önskemål 2026-12-19)
    icon: `<g color="#f3c24f"><path d="M12 22V8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
      <g fill="currentColor"><ellipse cx="12" cy="4.6" rx="2.1" ry="3.1"/>
      <ellipse cx="8.7" cy="9.4" rx="1.9" ry="3" transform="rotate(-38 8.7 9.4)"/><ellipse cx="15.3" cy="9.4" rx="1.9" ry="3" transform="rotate(38 15.3 9.4)"/>
      <ellipse cx="8.7" cy="14.6" rx="1.9" ry="3" transform="rotate(-38 8.7 14.6)"/><ellipse cx="15.3" cy="14.6" rx="1.9" ry="3" transform="rotate(38 15.3 14.6)"/></g></g>` },
  elderThinks: { name: "Byäldste tänker", project: true, research: 2, about: "+2 forskning per runda",
    icon: '<path d="M9 3h6v2l-1 1v4l5 8a2 2 0 0 1-2 3H7a2 2 0 0 1-2-3l5-8V6L9 5z" fill="currentColor"/>' },
};
export const PROJECT_LIST = ["gatherFood", "elderThinks"];
export const isProject = type => !!PROJECTS[type];
// Symbolen för det en boning bygger. era: ägarens era; från tidiga antiken har vissa enheter en annan (iconAncient)
export const buildIcon = (type, era = null) => {
  const info = buildInfo(type);
  return (era && era !== "stone" ? info?.iconAncient : null) ?? info?.icon ?? "";
};
export const buildInfo = type => UNIT_TYPES[type] ?? BUILDINGS[type] ?? PROJECTS[type] ?? REPAIRS[type];
// Kostnaden i produktion. world: spelet eller vyn; i spel före regelversionen costWas.before gäller den gamla kostnaden (utan world den nuvarande)
export const buildCost = (type, world = null) => {
  const info = buildInfo(type), was = info?.costWas;
  return was && world && !rulesAtLeast(world, was.before) ? was.cost : info?.cost;
};
// Teknologin som krävs för att bygga typen, eller null
export const buildRequires = type => buildInfo(type)?.requires ?? null;
export const buildProblem = (type, techs = [], world = null) => {
  const req = buildRequires(type, world);
  return req && !techs.includes(req) ? `Kräver ${TECHS[req]?.name ?? req}` : null;
};
// Finns typen i spelets regelversion? (byggnader med rules finns bara från den versionen)
export const buildExists = (type, world) => !(buildInfo(type)?.rules && !rulesAtLeast(world, buildInfo(type).rules));
