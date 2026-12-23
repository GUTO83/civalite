// Fakta om en enhet i rutan vid dubbelklick (Gustafs önskemål 2026-12-23): dess egenskaper, och vad en sådan enhet kan göra.
// Inget om turen just nu: rörelsepoängen som är kvar står i den lilla inforutan. Texterna ska följa reglerna i src/shared/.
import { UNIT_TYPES, EQUIPMENT, FORTIFY_BONUS, UNIT_SIGHT, UNIT_FOOD, CITY_MIN_DIST, IMPROVE_ROUNDS, ROAD_ROUNDS, isRanged, maxHp, unitHp, maxMoves,
  unitStrength, unitRangedStrength } from "../shared/game.js";

// [rubrik, värde] i den ordning de visas. pv: spelarens vy (era och regelversion påverkar styrkan)
export function unitStats(unit, pv) {
  const t = UNIT_TYPES[unit.type] ?? {}, out = [];
  if (maxHp(unit)) out.push(["Hälsa", `${unitHp(unit)} av ${maxHp(unit)}`]);
  if (t.strength) out.push([isRanged(unit) ? "Styrka i närstrid" : "Styrka", unitStrength(unit, pv)]);
  if (isRanged(unit)) out.push(["Styrka på håll", unitRangedStrength(unit, pv)], ["Räckvidd", `${t.range} rutor`]);
  out.push(["Förflyttning", `${maxMoves(unit)} per runda`]);
  if ((pv.rulesVersion ?? 1) >= 49) out.push(["Ser", `${UNIT_SIGHT} rutor`]);
  const gear = Object.entries(unit.gear ?? {}).filter(([g, v]) => v?.ready && EQUIPMENT[g]).map(([g]) => EQUIPMENT[g].name);
  if (gear.length) out.push(["Utrustning", gear.join(", ")]);
  if (unit.home != null) out.push(["Kostar hemboningen", `${UNIT_FOOD} mat per runda`]);
  return out;
}

const pct = `+${Math.round(FORTIFY_BONUS * 100)} %`;
const LAND_FIGHTER = [`Kan förskansa sig och får ${pct} i försvar tills den går eller anfaller.`,
  "Kan förstöra andra spelares utvinningar, broar och fästningar."];
const CIVIL = "Kan inte strida. Låt en stridande enhet stå på samma ruta som skydd.";
const ABILITIES = {
  settler: () => [`Anlägger en ny boning och förbrukas då. Det måste vara minst ${CITY_MIN_DIST - 1} rutor emellan boningarna.`, CIVIL],
  worker: () => [`Utvinner resurser åt sin hemboning på ${IMPROVE_ROUNDS} rundor och förbrukas då. Varje resurs kräver sin teknologi.`,
    `Bygger vägar på ${ROAD_ROUNDS} rundor med Vägbygge.`, "Bygger också broar, fästningar och hamnar när du har teknologierna.",
    "Med Fiske kan arbetaren ta sig ut på kustvatten och sjöar.", CIVIL],
  warrior: () => ["Anfaller fiender på rutan bredvid och kan ta över eller rasera boningar.", ...LAND_FIGHTER,
    "Kan utrustas med flintyxa eller kopparvapen (+1 styrka) och häst (+1 förflyttning)."],
  spearman: () => ["Anfaller fiender på rutan bredvid och kan ta över eller rasera boningar.", ...LAND_FIGHTER,
    "Kan utrustas med kopparvapen (+1 styrka)."],
  archer: () => [`Skjuter på fiender upp till ${UNIT_TYPES.archer.range} rutor bort utan att ta skada själv, om sikten är fri.`,
    "Är svag i närstrid och behöver skydd.", ...LAND_FIGHTER, "Kan utrustas med häst (+1 förflyttning) när du har Beridet bågskytte."],
  galley: rules => ["Går bara på vatten, även ute på havet.", `Bär ${UNIT_TYPES.galley.cargo} landenhet på däck och kan landsätta den.`,
    ...(rules >= 84 ? ["En bågskytt på däck kan skjuta därifrån, och en krigare eller spjutman kan anfalla land bredvid."] : []),
    "Anfaller skepp och andra enheter på vattnet på rutan bredvid."],
};
export const unitAbilities = (type, rules = 1) => ABILITIES[type]?.(rules) ?? [];

// Innehållet som HTML-element: egenskaperna som rader, sedan en lista med vad enheten kan göra
export function unitInfoLines(unit, pv) {
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? "" });
  const facts = el("div", "cw-facts");
  for (const [name, value] of unitStats(unit, pv)) {
    const row = el("div", "cw-row");
    row.append(el("span", "cw-muted", name), el("b", "", String(value)));
    facts.append(row);
  }
  const can = unitAbilities(unit.type, pv.rulesVersion ?? 1);
  if (!can.length) return [facts];
  const list = el("ul", "unitcan");
  list.append(...can.map(t => el("li", "", t)));
  return [facts, el("b", "unitcan-title", "Det här kan enheten"), list];
}
