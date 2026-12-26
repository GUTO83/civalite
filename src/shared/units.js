// Enheterna: allt reglerna vet om en enhetstyp, samlat på ett ställe (som techs.js, terrain.js och resources.js). Koden frågar efter
// egenskaperna nedan, aldrig efter en viss typ (Gustafs önskemål 2026-12-25). Civilisationernas egna enheter: civunits.js.
//
// Ny enhet: en rad här, dess plats i BUILDABLE, en figur (render/looks.js, models.js) och en ny regelversion (rules).
//
// Fält per enhet:
//   name, the       namnet, och bestämd form när den inte följer mönstret (krigare → krigaren)
//   short           vad den är till för, under namnet i listan över byggen (Gustafs texter 2026-12-25)
//   moves           förflyttning per runda
//   cost            produktion det kostar att bygga enheten i en boning
//   requires        teknologin som behövs för att bygga den
//   needs           resurs som enheten kräver 1 av (tas i anspråk när den är klar, se cityResourceBalance)
//   rules           finns bara i spel med minst den regelversionen (RULES_VERSION i rules.js)
//   civilian        civil: kan dela ruta med en militär enhet
//   maxHp, strength hälsa och styrka i strid (bara enheter som kan strida)
//   ancientStrength styrka till när ägaren är i tidiga antiken eller senare (inte skotten)
//   rangedStrength  styrkan när den skjuter; range: hur långt (2, men bara 1 om något som skymmer sikten står emellan)
//   bonuses         bonusar mot vissa fiender, i anfall och försvar: [{ name, value, was, vs, onFoot, info }]; was: { before, value } = värdet i spel före den regelversionen. vs: { type } (fiendens typ) och/eller
//                   { gear } (fienden har den utrustningen); onFoot: inte när den själv sitter på häst; name: raden i anfallsrutan; info: texten i enhetens ruta
//   siege           slår bara på murar: { strength, factor } mot muren
//   naval, cargo    skepp, och hur många enheter det bär
//   works           arbetare: utvinner resurser, bygger och reparerar
//   settles         bosättare: anlägger boningar (och kan inte överlåtas)
//   canoe           går på kustvatten och sjöar med Kanotbygge (inte till häst)
//   raft            går på vatten med terrängens boatTech (Fiske)
//   guard           hur gärna datorspelaren bygger den som vakt (störst först); utan: aldrig
//   weapon          vapnet på knappen för kopparvapen (actionicons.js), om det inte är ett svärd
//   icon            symbol (SVG-innehåll i en ruta 24×24, färg currentColor) på boningens produktionsknapp; iconAncient: från tidiga antiken
export const UNIT_TYPES = {
  settler: { name: "Bosättare", short: "Grundar boningar", moves: 2, civilian: true, cost: 40, settles: true, canoe: true,
    icon: `<path d="M3 14h13v-3H3z" fill="currentColor"/><path d="M4.5 11c0-4 2.5-6 5-6s5 2 5 6" fill="none" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="6" cy="17.5" r="2.3" fill="currentColor"/><circle cx="13.5" cy="17.5" r="2.3" fill="currentColor"/>
      <path d="M16 12.5h4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>` },   // vagn
  warrior: { name: "Krigare", short: "Närstrid", moves: 2, civilian: false, cost: 20, maxHp: 10, strength: 3, ancientStrength: 1, canoe: true, guard: 1,
    // Gustafs beslut 2026-12-26: +50 % (förut 25), så att spjutmannen är svag mot krigare till fots men stark mot ryttare
    bonuses: [{ name: "Mot spjutman", value: 0.5, was: { before: 113, value: 0.25 }, vs: { type: "spearman" }, onFoot: true, info: "i strid mot spjutmän, till fots" }],
    // som det krigaren håller i (Gustafs önskemål 2026-12-19): en knölig träklubba som blir tjockare uppåt, från tidiga antiken svärdet
    icon: `<g transform="translate(12 12) rotate(38)"><path d="M-1.4 11.2L-3.6-7.4C-4-13.2 4-13.2 3.6-7.4L1.4 11.2C1.2 12.6-1.2 12.6-1.4 11.2z" fill="currentColor"/>
      <g fill="#8a5a34"><circle cx="-2.9" cy="-7.2" r="1.5"/><circle cx="2.8" cy="-4.6" r="1.5"/><circle cx="-2.1" cy="-1.8" r="1.3"/><circle cx=".6" cy="-9.2" r="1.2"/></g></g>`,
    iconAncient: `<g transform="translate(12 12) rotate(38)" fill="currentColor"><path d="M0-12.5L2-9.3V4.2H-2V-9.3z"/>
      <rect x="-5.2" y="4.2" width="10.4" height="2.1" rx=".8"/><rect x="-1.1" y="6.3" width="2.2" height="4"/><circle cy="11" r="1.7"/></g>
      <path transform="translate(12 12) rotate(38)" d="M0-9.5V3.4" stroke="rgba(17,27,38,.45)" stroke-width=".8"/>` },
  // Bågskytt (Gustafs beslut): distansanfall – skjuter på fienden utan att själv ta skada (combat.js).
  // rangedStrength = styrkan när den skjuter, strength = när den själv blir anfallen; range = hur
  // långt den skjuter (2, men bara 1 om något som skymmer sikten står emellan). requires: teknologin
  // som behövs för att bygga den.
  // needs: resurs som enheten kräver 1 av (tas i anspråk när den är klar, se cityResourceBalance);
  // ingen enhet kräver någon just nu – resurser ger i stället utrustning (EQUIPMENT, Gustafs beslut 2026-12-04)
  archer: { name: "Bågskytt", short: "Distansattack", moves: 2, civilian: false, cost: 28, maxHp: 10, strength: 1, rangedStrength: 2, range: 2, requires: "archery",
    ancientStrength: 1, canoe: true, guard: 2,
    icon: `<path d="M7 2.5c7.5 4 7.5 15 0 19" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M7 2.5v19" stroke="currentColor" stroke-width="1" opacity=".7"/>
      <path d="M3 12h17.5M20.5 12l-3.2-2.6M20.5 12l-3.2 2.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` },   // pilbåge
  // Spjutman (Gustafs beslut 2026-12-16): kräver Bronssmide, +50 % mot enheter till häst, kan inte sitta på häst (EQUIPMENT.horse.units).
  // Styrka 5 och kostnad 24: Gustafs beslut 2026-12-25, efter simulering.
  spearman: { name: "Spjutman", the: "spjutmannen", short: "Närstrid, anti-kavalleri", moves: 2, civilian: false, cost: 30, costWas: { before: 116, cost: 24 }, maxHp: 10, strength: 5, requires: "bronzeworking",
    canoe: true, guard: 3, weapon: "spear",
    bonuses: [{ name: "Mot häst", value: 0.5, vs: { gear: "horse" }, info: "i strid mot enheter till häst" }],
    icon: `<path d="M4 20L18 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M21.5 2.5l-6.2 2.2 4 4z" fill="currentColor"/>` },   // spjut
  // Galär (Gustafs beslut 2026-12-16): kräver Segling och en hamn i boningen, byggs i hamnen. Går bara på vatten (även
  // hav), strider, och bär en enhet (cargo 1: enheten står på däck, unit.aboard = galärens id).
  // needs: 1 trä i anspråk (Gustafs beslut 2026-12-16); saknas träet är galären ändå kvar
  galley: { name: "Galär", short: "Sjöstrid & havstransport", moves: 3, civilian: false, cost: 60, costWas: { before: 116, cost: 40 }, maxHp: 15, strength: 4, requires: "sailing", naval: true, cargo: 1, needs: "wood",
    icon: `<path d="M2.5 14.5h19l-2.5 4h-14z" fill="currentColor"/><path d="M12 3v11" stroke="currentColor" stroke-width="1.6"/>
      <path d="M7 5h10l-1.5 7.5h-7z" fill="currentColor" opacity=".8"/>` },   // skepp med segel
  // Murbräcka (Gustafs beslut 2026-12-25): anfaller bara murar, från rutan bredvid, och gör dubbel skada på dem
  // (siege: styrkan och faktorn mot muren, wallFight i combat.js). En försvarare innanför slår tillbaka som mot andra, men skadas inte.
  // Kräver Belägring men ingen resurs (Gustafs beslut 2026-12-25). Civil som arbetare och bosättare (Gustafs beslut 2026-12-25): delar ruta med en stridande enhet,
  // och förstörs om den anfalls utan försvarare. Claudes val: styrka 2 (bara för svaret den får), hälsa 15, kostnad 40; inte i kanot.
  ram: { name: "Murbräcka", short: "Anfaller murar & fästningar", moves: 2, civilian: true, cost: 60, costWas: { before: 116, cost: 40 }, maxHp: 15, strength: 2, siege: { strength: 4, factor: 2 }, requires: "siege",
    icon: `<path d="M12 2.500L21.500 9H2.500z" fill="currentColor"/><path d="M5.500 9v9M18.500 9v9" stroke="currentColor" stroke-width="1.700"/><path d="M9 9v4M15 9v4" stroke="currentColor" stroke-width="1"/><path d="M4.500 13.700H21" stroke="currentColor" stroke-width="2.800"/><path d="M5 11.700v4L.8 14.900v-2.400z" fill="currentColor"/><path d="M3.500 18h17" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><circle cx="7" cy="20.2" r="2.4" fill="currentColor"/><circle cx="7" cy="20.2" r="0.77" fill="rgba(17,27,38,.85)"/><circle cx="17" cy="20.2" r="2.4" fill="currentColor"/><circle cx="17" cy="20.2" r="0.77" fill="rgba(17,27,38,.85)"/>` },
  worker: { name: "Arbetare", short: "Bygger, utvinner resurser", moves: 2, civilian: true, cost: 30, works: true, raft: true,
    icon: `<path d="M12 9v12.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M3 8.5c3-3.2 6-4.4 9-4.4s6 1.2 9 4.4c-3-1.4-6-2-9-2s-6 .6-9 2z" fill="currentColor"/>` },   // hacka
};
// Det boningar kan bygga, i den ordning valen visas
export const BUILDABLE = ["warrior", "archer", "spearman", "ram", "galley", "worker", "settler"];
// Enheterna man börjar spelet med: en bosättare och två vakter
export const START_SETTLER = "settler", START_GUARD = "warrior";

// u: en enhet eller dess typ
const typeOf = u => UNIT_TYPES[u?.type ?? u];
// Stridande enhet i reglernas mening: kan hota rutor, inta boningar och förstöra. Inte murbräckan, som bara slår på murar
export const fights = u => { const t = typeOf(u); return !!t?.strength && !t.civilian && !t.siege; };
export const isRanged = u => !!typeOf(u)?.rangedStrength;   // distansanfall (bågskytt)
export const isWorker = u => !!typeOf(u)?.works;
export const isSettler = u => !!typeOf(u)?.settles;
export const isSiege = u => !!typeOf(u)?.siege;
