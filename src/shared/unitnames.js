// Enhetens sort och namn: civilisationernas egna enheter och bestämd form i texter.
import { CIV_UNITS } from "./civunits.js";
import { UNIT_TYPES } from "./units.js";
import { rulesAtLeast } from "./rules.js";

// Enhetens namn i bestämd form, för texter till spelaren: "krigaren" (Gustafs önskemål 2026-12-19: skriv vilken enhet det är, aldrig
// "figuren"). u: en enhet eller dess typ; theUnitCap: med stor bokstav först i en mening
// Civilisationernas egna enheter (civunits.js, t.ex. hopliten). ownUnitFor: sorten enheten kan bli i sin civilisation, även innan den har
// utrustningen; ownKind: sorten den är nu, eller null. Enheter i loggens händelser bär sorten själva (kind), eftersom utrustningen inte följer med.
export const ownUnitFor = (u, world) => { const civ = world?.civs?.[u?.owner]; return (civ && Object.keys(CIV_UNITS).find(k => { const o = CIV_UNITS[k]; return o.civ === civ && o.base === u.type && rulesAtLeast(world, o.rules ?? 1); })) || null; };
export const ownKind = (u, world = null) => { if (u?.kind) return u.kind; const k = ownUnitFor(u, world), g = CIV_UNITS[k]?.gear; return k && (!g || u.gear?.[g]?.ready) ? k : null; };
export const ownBonus = (u, world, key) => CIV_UNITS[ownKind(u, world)]?.[key] ?? 0;
export const kindMark = (u, world) => { const kind = ownKind(u, world); return kind ? { kind } : {}; };
// Enheten i en händelse: id, typ och ägare (och sorten, för en egen enhet)
export const eventUnit = (u, world) => ({ id: u.id, type: u.type, owner: u.owner, ...kindMark(u, world) });
// Enhetens sort i texter: den egna enhetens nyckel eller typen. u: en enhet, en typ eller en sort
export const unitKind = (u, world = null) => ownKind(u, world) ?? u?.type ?? u;
export const unitName = (u, world = null) => { const k = unitKind(u, world); return (CIV_UNITS[k] ?? UNIT_TYPES[k])?.name; };
// world (spelet eller vyn, valfritt): behövs för de egna enheternas namn
export const theUnit = (u, world = null) => { const t = unitKind(u, world), n = unitName(u, world); return CIV_UNITS[t]?.the ?? UNIT_TYPES[t]?.the ?? (n ? n.toLowerCase() + (/[aeiouyåäö]$/i.test(n) ? "n" : "en") : "enheten"); };
export const theUnitCap = (u, world = null) => { const s = theUnit(u, world); return s[0].toUpperCase() + s.slice(1); };
