// Utrustning och styrka.
import { playerEra, playerTechs } from "./techs.js";
import { UNIT_TYPES } from "./units.js";
import { ownBonus } from "./unitnames.js";

// ---- Utrustning (Gustafs beslut 2026-12-04, ersätter uppgradering till yxkrigare) ----
// Resurser ger inte nya enhetstyper utan utrustning till stridande figurer: en flintyxa (+1 styrka)
// och en häst (+1 förflyttning); en figur kan ha båda. Varje sak kräver en teknologi (equipTech). Att utrusta tar figurens tur och är klart när
// ägarens nästa tur börjar. Figuren måste stå inom en egen gräns, och boningen där eller en med förbindelse dit måste ha en
// ledig av resursen (resourceSource i claims.js; före regelversion 112 bara hemboningen), som sedan är i anspråk så länge figuren har utrustningen (dör figuren blir den
// ledig). Räcker hemboningens resurser inte längre (rutan förlorad m.m.) börjar en nedräkning på
// GEAR_LOSS_ROUNDS av ägarens turer; sedan försvinner utrustningen (kommer resursen tillbaka innan
// dess avbryts nedräkningen); behålls den tills anspråket återkallas. unit.gear = { flintaxe: { city, ready, lost? } }.
export const EQUIPMENT = {
  flintaxe: { name: "Flintyxa", resource: "flint", tech: "flintknapping", strength: 1, units: ["warrior"] },
  // teknologin per enhetstyp (Gustafs beslut 2026-12-04): krigare med Hästridning, bågskyttar med Beridet bågskytte
  horse: { name: "Häst", resource: "horse", tech: { warrior: "horseriding", archer: "horsearchery" }, moves: 1, units: ["warrior", "archer"] },
  // Kopparvapen (Gustafs beslut 2026-12-17): krigare och spjutmän (inte bågskyttar) får bröstharnesk, hjälm och vapen i koppar,
  // +1 styrka. Kräver Bronssmide (där flintan, och flintyxan, försvinner). Claudes val: ingen ny regelversion – det är ett nytt
  // val, inget som ändras för enheter som redan finns.
  copper: { name: "Kopparvapen", resource: "copper", tech: "bronzeworking", strength: 1, units: ["warrior", "spearman"] },
};
// Teknologin som krävs för att ge typen utrustningen
export const equipTech = (item, type) => { const t = EQUIPMENT[item]?.tech; return typeof t === "string" ? t : t?.[type] ?? null; };
export const GEAR_LOSS_ROUNDS = 3;
// Det figuren får av sin färdiga utrustning (key: "strength" eller "moves")
export const gearBonus = (u, key) => Object.entries(u.gear ?? {}).reduce((s, [g, v]) => s + (v?.ready ? EQUIPMENT[g]?.[key] ?? 0 : 0), 0);
// world (spelet eller vyn, valfritt): ägarens era kan ge mer styrka (eraStrength)
export const unitStrength = (u, world = null) => (UNIT_TYPES[u.type]?.strength ?? 0) + gearBonus(u, "strength") + eraStrength(world, u)
  + ownBonus(u, world, "strength");
export const unitRangedStrength = (u, world = null) => (UNIT_TYPES[u.type]?.rangedStrength ?? 0) + gearBonus(u, "strength")
  + ownBonus(u, world, "rangedStrength");   // skotten blir inte starkare i tidiga antiken
// Enheter med ancientStrength (krigare och bågskyttar) blir starkare när ägaren är i tidiga antiken eller senare (Gustafs beslut
// 2026-12-15), men inte bågskyttens skott (2026-12-25). Vyn har varje spelares era (eras), spelet räknar den.
export function eraStrength(world, u) {
  const more = UNIT_TYPES[u.type]?.ancientStrength ?? 0;
  if (!world || !more) return 0;
  const era = world.eras ? world.eras[u.owner] : playerEra(playerTechs(world, u.owner), world.rulesVersion ?? 1);
  return era && era !== "stone" ? more : 0;
}
