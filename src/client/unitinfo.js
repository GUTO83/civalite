// Fakta om en enhet eller byggnad i rutan vid dubbelklick på kartan och vid infosymbolen i boningens fönster (Gustafs önskemål 2026-12-23): dess egenskaper, och vad en sådan enhet kan göra.
// Inget om turen just nu: rörelsepoängen som är kvar står i den lilla inforutan. Texterna ska följa reglerna i src/shared/.
import { BALANCE_RULES, ownKind, ownUnitFor, SEA_RULES, UNIT_TYPES, UNIT_CAP_RULES, EQUIPMENT, FORTIFY_BONUS, UNIT_SIGHT, UNIT_FOOD, CITY_MIN_DIST, IMPROVE_ROUNDS, ROAD_ROUNDS, isRanged, maxHp, unitHp, maxMoves,
  unitStrength, unitRangedStrength, BUILDINGS, WALLS, WALL_RULES, FORT_HP_RULES, REPAIR_STEP_RULES, CITY_FOOD_RULES, STORE_MAX, STORE_BIG, wallMax, wallStrength } from "../shared/game.js";
import { resourceInfo } from "../shared/resources.js";
import { CIV_UNITS } from "../shared/civunits.js";
import { civName } from "../shared/civs.js";
import { ANTI_HORSE, ANTI_SPEAR, ANTI_SPEAR_RULES, ANTI_SPEAR_ALL_RULES } from "../shared/combat.js";

// [rubrik, värde] i den ordning de visas. pv: spelarens vy (era och regelversion påverkar styrkan)
export function unitStats(unit, pv) {
  const t = UNIT_TYPES[unit.type] ?? {}, out = [];
  if (maxHp(unit)) out.push(["Hälsa", `${unitHp(unit)} av ${maxHp(unit)}`]);
  if (t.strength && !t.siege) out.push([isRanged(unit) ? "Styrka i närstrid" : "Styrka", unitStrength(unit, pv)]);
  if (t.siege) out.push(["Styrka mot murar", `${t.siege.strength}, dubbel skada`]);
  if (isRanged(unit)) out.push(["Styrka på håll", unitRangedStrength(unit, pv)], ["Räckvidd", `${t.range} rutor`]);
  out.push(["Förflyttning", `${maxMoves(unit)} per runda`]);
  if ((pv.rulesVersion ?? 1) >= 49) out.push(["Ser", `${UNIT_SIGHT} rutor`]);
  const gear = Object.entries(unit.gear ?? {}).filter(([g, v]) => v?.ready && EQUIPMENT[g]).map(([g]) => EQUIPMENT[g].name);
  if (gear.length) out.push(["Utrustning", gear.join(", ")]);
  if (ownKind(unit, pv)) out.push(["Egen enhet", civName(CIV_UNITS[ownKind(unit, pv)].civ)]);
  if (unit.home != null && (pv.rulesVersion ?? 1) < UNIT_CAP_RULES) out.push(["Kostar hemboningen", `${UNIT_FOOD} mat per runda`]);
  return out;
}

const pct = `+${Math.round(FORTIFY_BONUS * 100)} %`;
const LAND_FIGHTER = [`Kan förskansa sig och får ${pct} i försvar tills den går eller anfaller.`,
  "Kan förstöra andra spelares utvinningar, broar och fästningar."];
const CIVIL = "Kan vila på land, utan försvarsbonus. Kan inte strida. Låt en stridande enhet stå på samma ruta som skydd.";
const ABILITIES = {
  settler: () => [`Anlägger en ny boning och förbrukas då. Det måste vara minst ${CITY_MIN_DIST - 1} rutor emellan boningarna.`, CIVIL],
  worker: rules => [`Utvinner resurser åt sin hemboning på ${IMPROVE_ROUNDS} rundor och förbrukas då. Varje resurs kräver sin teknologi.`,
    `Bygger vägar på ${ROAD_ROUNDS} rundor med Vägbygge.`, "Bygger också broar, fästningar och hamnar när du har teknologierna.",
    ...(rules >= FORT_HP_RULES ? ["Kan reparera en skadad egen fästning och förbrukas inte av det."] : []),
    "Med Fiske kan arbetaren ta sig ut på kustvatten och sjöar.", CIVIL],
  warrior: rules => ["Anfaller fiender på rutan bredvid och kan ta över eller rasera boningar.",
    ...(rules >= ANTI_SPEAR_RULES ? [`Får +${Math.round(ANTI_SPEAR * 100)} % ${rules >= ANTI_SPEAR_ALL_RULES ? `i strid mot spjutmän${rules >= BALANCE_RULES ? ", till fots" : ""}` : "när den anfaller en spjutman"}.`] : []), ...LAND_FIGHTER,
    "Kan utrustas med flintyxa eller kopparvapen (+1 styrka) och häst (+1 förflyttning)."],
  spearman: () => ["Anfaller fiender på rutan bredvid och kan ta över eller rasera boningar.", `Får +${Math.round(ANTI_HORSE * 100)} % i strid mot enheter till häst.`, ...LAND_FIGHTER,
    "Kan utrustas med kopparvapen (+1 styrka)."],
  archer: () => [`Skjuter på fiender upp till ${UNIT_TYPES.archer.range} rutor bort utan att ta skada själv, om sikten är fri.`,
    "Är svag i närstrid och behöver skydd.", ...LAND_FIGHTER, "Kan utrustas med häst (+1 förflyttning) när du har Beridet bågskytte."],
  ram: rules => [`Anfaller bara murar${rules >= FORT_HP_RULES ? " och fästningar" : ""}, från rutan bredvid, och gör dubbel skada på dem.`, "En försvarare innanför muren slår tillbaka mot den.",
    "Kan inte ta över boningar. Det måste en annan enhet göra när muren har fallit.", "Kan inte försvara sig: låt en stridande enhet stå på samma ruta som skydd.", "Kan vila på land, utan försvarsbonus. Får inte plats i en kanot, men kan åka med en galär."],
  galley: rules => ["Går bara på vatten, även ute på havet.", `Bär ${UNIT_TYPES.galley.cargo} landenhet på däck och kan landsätta den.`,
    ...(rules >= 84 ? ["En bågskytt på däck kan skjuta därifrån, och en krigare eller spjutman kan anfalla land bredvid."] : []),
    "Anfaller skepp och andra enheter på vattnet på rutan bredvid.", "Kan vila: läker som en förskansad enhet men får ingen försvarsbonus.",
    ...(rules >= SEA_RULES ? ["Förlorar 1 i hälsa varje gång du avslutar turen med den på hav. Kustvatten går bra."] : [])],
};
export const unitAbilities = (type, rules = 1) => ABILITIES[type]?.(rules) ?? [];

// Byggnaderna. pv: spelarens vy; owner: vems boning (murens styrka beror på eran)
export function buildingStats(type, pv, owner) {
  const b = BUILDINGS[type], rules = pv.rulesVersion ?? 1, out = [["Kostnad", `${b.cost} produktion`]];
  if (WALLS.includes(type) && rules >= WALL_RULES) { const own = { owner, buildings: [type] }; out.push(["Hälsa", wallMax(own)], ["Styrka", wallStrength(pv, own)]); }
  if (b.production) out.push(["Produktion", `+${b.production} per runda`]);
  if (b.food && rules >= CITY_FOOD_RULES) out.push(["Mat", `+${b.food} per runda`]);
  if (b.research) out.push(["Forskning", `+${b.research} per runda`]);
  if (type === "granary") out.push(["Matförråd", `${STORE_BIG} i stället för ${STORE_MAX}`]);
  if (b.units) out.push(["Enheter", `plats för ${b.units} till`]);
  if (b.needs) out.push(["Tar i anspråk", `1 ${(resourceInfo(b.needs)?.name ?? b.needs).toLowerCase()}`]);
  return out;
}
// Kort under enhetens namn i listan över byggen: vad den är till för (Gustafs texter 2026-12-25)
export const UNIT_SHORT = { warrior: "Närstrid", archer: "Distansattack", spearman: "Närstrid, anti-kavalleri", ram: "Anfaller murar & fästningar",
  galley: "Sjöstrid & havstransport", worker: "Bygger, utvinner resurser", settler: "Grundar boningar" };
// Kort under namnet i listan: vad byggnaden bidrar med, inte dess egenskaper (Gustafs önskemål 2026-12-23): "+2 produktion per runda", "Försvarsbonus & hinder"
export function buildingShort(type, pv, owner) {
  const v = Object.fromEntries(buildingStats(type, pv, owner));
  if (WALLS.includes(type)) return (pv.rulesVersion ?? 1) >= WALL_RULES ? "Försvarsbonus & hinder" : "Försvarsbonus";   // muren hindrar andra från regelversion 60
  return [v.Produktion?.replace(" per", " produktion per"), v.Mat?.replace(" per", " mat per"), v.Forskning?.replace(" per", " forskning per"), v.Matförråd ? "större matförråd" : null, v.Enheter ? "plats för en enhet till" : null].filter(Boolean).join(" & ").replace(/^[sp]/, x => x.toUpperCase());
}
export function buildingAbilities(type, rules = 1) {
  if (WALLS.includes(type)) return rules >= WALL_RULES
    ? ["Skyddar boningen: ett anfall träffar muren och försvararen var för sig.", "En nedslagen mur ger inget skydd, men kan repareras.",
      "En boning har bara en mur. En ny ersätter den som står.", ...(rules >= 69 ? ["Har boningen just anfallits står arbetet på muren still en runda."] : [])]
    : ["Skyddar boningen vid anfall."];
  if (type === "granary") return ["Boningen klarar längre perioder av brist på mat.", ...(rules >= CITY_FOOD_RULES ? ["Maten den ger hjälper boningen att växa."] : [])];
  if (type === "barracks") return ["Boningen kan hålla en enhet till, oavsett storlek.", "Kräver ingen resurs."];
  if (type === "library") return ["Teknologierna blir klara snabbare.", "Kräver ingen resurs."];
  if (type === "toolshed") return ["Allt boningen bygger blir klart snabbare.", "Kräver ingen resurs."];
  return [];
}
export const buildingInfoLines = (type, pv, owner) => infoLines(buildingStats(type, pv, owner), "Det här gör byggnaden", buildingAbilities(type, pv.rulesVersion ?? 1));

export const unitInfoLines = (unit, pv) => infoLines(unitStats(unit, pv), "Det här kan enheten", [...unitAbilities(unit.type, pv.rulesVersion ?? 1),
  ...ownUnitText(unit, pv)]);
// Den egna enheten (civunits.js): vad den är, eller vad enheten blir med rätt utrustning
function ownUnitText(unit, pv) {
  const own = CIV_UNITS[ownUnitFor(unit, pv)];
  if (!own) return [];
  const name = own.name.toLowerCase(), base = UNIT_TYPES[own.base].name.toLowerCase(), gear = EQUIPMENT[own.gear]?.name.toLowerCase();
  const more = [own.strength ? `+${own.strength} styrka` : "", own.rangedStrength ? `+${own.rangedStrength} styrka på håll` : ""].filter(Boolean).join(" och ");
  if (!ownKind(unit, pv)) return [`Blir ${name} med ${gear}${more ? `: ${more} till` : ""}.`];
  return [`En ${name} är en ${base}${gear ? ` med ${gear}` : ""}${more ? ` och har ${more} mer än andras` : ""}.${gear ? ` Försvinner utrustningen blir den ${base} igen.` : ""}`];
}
// Innehållet som HTML-element: egenskaperna som rader, sedan en lista med vad enheten eller byggnaden gör
function infoLines(stats, title, can) {
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? "" });
  const facts = el("div", "cw-facts");
  for (const [name, value] of stats) {
    const row = el("div", "cw-row");
    row.append(el("span", "cw-muted", name), el("b", "", String(value)));
    facts.append(row);
  }
  if (!can.length) return [facts];
  const list = el("ul", "unitcan");
  list.append(...can.map(t => el("li", "", t)));
  return [facts, el("b", "unitcan-title", title), list];
}
