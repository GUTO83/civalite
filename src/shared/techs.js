// Teknologier: allt spelet vet om en teknologi, samlat på ett ställe (som terrain.js och
// resources.js). Resurser kopplas till en teknologi med revealedBy i resources.js: när spelaren
// har teknologin syns resursen på kartan och arbetare kan förädla rutan för den.
//
// Lägga till en teknologi: lägg till en rad nedan.
//
// Fält per teknologi:
//   name      namnet i spelet
//   cost      forskning som krävs (forskningen per runda är summan av spelarens boningars
//             storlek, gånger spelets hastighet – se game.js, researchPerRound)
//   requires  teknologier spelaren måste ha innan den kan forska på den här
//   cost25    kostnaden i spel med regelversion 25 eller senare, om den skiljer sig (techCost)
//   cost95    samma för regelversion 95 eller senare
//   requires25  kraven i spel med regelversion 25 eller senare, om de skiljer sig (techRequires)
//   requires55  samma för regelversion 55 eller senare
//   requires91  samma för regelversion 91 eller senare
//   requires103 samma för regelversion 103 eller senare
//   available false = finns men går inte att forska på än (kommer senare)
//   fromRules   går bara att forska på i spel med minst den regelversionen (RULES_VERSION i game.js)
//   effect    vad teknologin låter spelaren göra, utöver resurser (visas i forskningsfönstret)
//   era       vilken era teknologin hör till (ERAS nedan)
//   icon      symbol (SVG-innehåll i en ruta 24×24, färg currentColor) som visas på forskningsknappen

// Erorna i ordning (Gustafs plan 2026-12-14). Man går vidare till nästa era när man har forskat fram ERA_SHARE (80 %)
// av sin eras teknologier; alla teknologier räknas. Varje teknologi har sin egen kostnad (cost), senare eror kostar mer.
// Från regelversion 30 (Gustafs beslut 2026-12-15) går det inte att forska på teknologier i en senare era än ens egen
// (playerEra, eraAllowed); förut gick det när som helst.
export const ERAS = {
  stone: { name: "Stenåldern" },
  ancient: { name: "Tidiga antiken – bronsåldern" },   // namnet: Gustafs önskemål 2026-12-15 (förut Antiken)
  iron: { name: "Sena antiken – järnåldern" },   // Gustafs önskemål 2026-12-22, regelversion 80
  medieval: { name: "Medeltiden" },   // Gustafs önskemål 2026-12-22, regelversion 88: börjar med Riddarskap (ERA_GATE)
  renaissance: { name: "Renässansen" },   // Gustafs önskemål 2026-12-22, regelversion 90: börjar med Krut (ERA_GATE)
  industrial: { name: "Industrialismen" },
  modern: { name: "Moderna tiden" },
  future: { name: "Framtiden" },
};
export const ERA_SHARE = 0.8;

// Hästhuvudet: samma symbol för alla tre hästteknologierna (Gustafs önskemål 2026-12-19)
const HORSE_ICON = `<path d="M5 21.5l2.5-8c-1-3 .5-7 4-9l1.5-2 1 2.5c2.5.5 5 2.5 6 5.5l-2 1.5-2.5-1-1.5 2 1.5 8.5z" fill="currentColor"/>`;

// Städ och hammare: samma symbol för Bronssmide och Järnsmide (Gustafs beslut 2026-12-22)
const SMITH_ICON = `<path d="M2.5 11h13c.5 2 2.5 3 6 3v1.6c-3 0-4.6 1.2-5.2 2.9H14v1.5h3v2.5H6v-2.5h3V18.5H7.5C7 15.5 5 13.5 2.5 13z" fill="currentColor"/>
      <path d="M5.5 9L12.5 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <rect x="9.6" y="0.3" width="9" height="4.2" rx="0.8" transform="rotate(45 14.1 2.4)" fill="currentColor"/>`;

export const TECHS = {
  // Träarbete: från regelversion 25 kräver den Tidiga redskap och forskas fram (kostnad 12, Claudes förslag); i äldre spel
  // har man den från start (Gustafs beslut 2026-12-14)
  woodworking: { era: "stone", name: "Träarbete", cost: 12, requires: ["earlytools"],
    icon: `<g transform="rotate(32 12 12)"><path d="M14 22.5V3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M12.6 4.2L6.4 1.6Q2.6 7 6.4 12.4L12.6 8.6z" fill="currentColor"/>
      <rect x="12.4" y="3.6" width="4.6" height="5.6" rx="1" fill="currentColor"/></g>` },   // yxa: skaft, utsvängt blad och nacke (Gustafs önskemål 2026-12-15)
  hunting: { era: "stone", name: "Jakt", cost: 16, requires: ["woodworking"], requires25: ["earlytools"],
    icon: `<path d="M7 2.5c7.5 4 7.5 15 0 19" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M7 2.5v19" stroke="currentColor" stroke-width="1" opacity=".7"/>
      <path d="M3 12h17.5M20.5 12l-3.2-2.6M20.5 12l-3.2 2.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` },   // pilbåge
  // Hästar (Gustafs beslut 2026-12-04): Hästtämjning visar hästarna och låter arbetare förädla dem;
  // Hästridning ger krigare häst, Beridet bågskytte ger bågskyttar häst (game.js, EQUIPMENT)
  horsetaming: { era: "stone", name: "Hästtämjning", cost: 20, cost95: 35, requires: ["hunting"],
    icon: HORSE_ICON },   // hästhuvud
  horseriding: { era: "stone", name: "Hästridning", cost: 28, cost95: 60, requires: ["horsetaming"], effect: "häst till krigare (+1 förflyttning)",
    icon: HORSE_ICON },
  horsearchery: { era: "ancient", name: "Beridet bågskytte", cost: 36, cost25: 44, cost95: 110, requires: ["horseriding"], requires55: ["horseriding", "archery"], requires103: ["horseriding", "archery", "muster"], effect: "häst till bågskyttar (+1 förflyttning)",
    icon: HORSE_ICON },
  // gömd 2026-12-04 tills fisk kunde utvinnas; tillbaka 2026-12-09 (Gustafs önskemål)
  // Tidiga redskap (Gustafs beslut 2026-12-14, regelversion 25): teknologin man har från start; ger Redskapsbod.
  earlytools: { era: "stone", name: "Tidiga redskap", cost: 0, requires: [], fromRules: 25,
    icon: `<path d="M6 20l8-8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M11.5 5.5l3-2 6 6-2 3z" fill="currentColor"/>` },   // stenhammare
  // Pilbåge (Gustafs beslut 2026-12-14, regelversion 25): ger Bågskytt (förut Jakt). Kostnad 20: Claudes förslag.
  archery: { era: "stone", name: "Pilbåge", cost: 20, cost95: 28, requires: ["hunting"], fromRules: 25,
    icon: `<path d="M5 19L19 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M19 5l-5 .8M19 5l-.8 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M5 19l1-3.5M5 19l3.5-1M7.5 16.5l1-3.5M7.5 16.5l3.5-1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>` },   // pil
  // Kanotbygge (Gustafs beslut 2026-12-14, regelversion 25): stridande enheter går på kustvatten och sjöar, inte hav
  // (game.js, unitMoveCost). Kostnad 24: Claudes förslag.
  canoebuilding: { era: "stone", name: "Kanotbygge", cost: 24, cost95: 45, requires: ["woodworking", "fishing"], fromRules: 25,
    effect: "stridande enheter kan gå på kustvatten och sjöar",
    icon: `<path d="M2 12h20c-1.5 4-5 6-10 6S3.5 16 2 12z" fill="currentColor"/>
      <path d="M15 4l-4 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M10.5 15.5l-1 3.5 2.5-.5z" fill="currentColor"/>` },   // kanot med paddel
  // Segling (Gustafs önskemål 2026-12-14, regelversion 25): antiken, kräver Träarbete och Kanotbygge. Ingen effekt än;
  // kostnad 48: Claudes förslag.
  sailing: { era: "ancient", name: "Segling", cost: 48, cost95: 110, requires: ["woodworking", "canoebuilding"], fromRules: 25,
    icon: `<path d="M12 3v14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M13 4c4 3 5.5 7 5.5 11H13z" fill="currentColor"/><path d="M11 7v8H6.5c0-3 1.5-6 4.5-8z" fill="currentColor"/>
      <path d="M3 18h18c-1.5 2.5-4 3.5-9 3.5S4.5 20.5 3 18z" fill="currentColor"/>` },   // segelbåt
  // Boskapsskötsel (Gustafs önskemål 2026-12-14, regelversion 25): boskap syns och kan förädlas, som vilt. Krav (Jakt) och
  // kostnad (20) är Claudes förslag.
  husbandry: { era: "stone", name: "Boskapsskötsel", cost: 20, cost95: 35, requires: ["hunting"], fromRules: 25,
    icon: `<path d="M8 8.5C3.5 9 1 6.5 2 2c1 3 3.2 4 7 4zM16 8.5c4.5.5 7-2 6-6.5-1 3-3.2 4-7 4z" fill="currentColor"/>
      <path d="M7.5 10.5L3 11c.8 2 2.6 3 5 2.6zM16.5 10.5l4.5.5c-.8 2-2.6 3-5 2.6z" fill="currentColor"/>
      <path d="M7 7.5Q12 4 17 7.5L15.5 17c1.2.8 1 4.5-3.5 4.5S7.3 17.8 8.5 17z" fill="currentColor"/>
      <g fill="rgba(17,27,38,.75)"><circle cx="9.8" cy="11" r="1.1"/><circle cx="14.2" cy="11" r="1.1"/><circle cx="10.5" cy="18.5" r="1"/><circle cx="13.5" cy="18.5" r="1"/></g>` },   // kohuvud med horn (Gustafs val 2026-12-22)
  fishing: { era: "stone", name: "Fiske", cost: 16, requires: ["woodworking"], requires25: ["earlytools"],
    icon: `<path d="M2.5 12c3.5-6 11-6.5 15-0.2-4 6.3-11.5 5.8-15 .2z" fill="currentColor"/>
      <path d="M17 11.8l4.5-4v8.4z" fill="currentColor"/>` },   // fisk
  agriculture: { era: "stone", name: "Jordbruk", cost: 20, cost95: 28, requires: ["woodworking"], requires25: ["hunting"],
    icon: `<path d="M12 22V8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
      <g fill="currentColor"><ellipse cx="12" cy="4.6" rx="2.1" ry="3.1"/>
      <ellipse cx="8.7" cy="9.4" rx="1.9" ry="3" transform="rotate(-38 8.7 9.4)"/><ellipse cx="15.3" cy="9.4" rx="1.9" ry="3" transform="rotate(38 15.3 9.4)"/>
      <ellipse cx="8.7" cy="14.6" rx="1.9" ry="3" transform="rotate(-38 8.7 14.6)"/><ellipse cx="15.3" cy="14.6" rx="1.9" ry="3" transform="rotate(38 15.3 14.6)"/></g>` },   // ax
  flintknapping: { era: "stone", name: "Flintarbete", cost: 20, requires: ["woodworking"], requires25: ["earlytools"], effect: "flintyxa till krigare (+1 styrka)",
    icon: `<path d="M12 2.5l6.5 7.5-3 11.5H8.5L5.5 10z" fill="currentColor"/>
      <path d="M12 2.5l-1.5 9 5 10" stroke="#000" stroke-opacity=".35" stroke-width="1.1" fill="none"/>` },   // kantig flintskärva, samma form som resursen flinta (Gustafs önskemål 2026-12-13)
  // Vägar (Gustafs beslut; kostnaderna Claudes förslag): arbetare bygger vägar, som tar stopp vid
  // floder; med Brobygge kan de bygga en bro över floden så att vägen fortsätter (game.js, roadProblem)
  roadbuilding: { era: "stone", name: "Vägbygge", cost: 24, requires: ["woodworking"], requires25: ["earlytools"], effect: "arbetare kan bygga vägar",
    icon: `<path d="M9 2.5L5 21.5M15 2.5l4 19" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M12 3.5v3M12 10.5v3M12 17.5v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` },   // väg
  bridgebuilding: { era: "stone", name: "Brobygge", cost: 32, cost95: 55, requires: ["roadbuilding"], requires25: ["roadbuilding", "woodworking"], effect: "broar och bryggor vid floder: enheter går till och från floden utan att stanna (längs vägen kostar steget som på ett fält), och boningar nära floder blir lättare att förbinda",
    icon: `<path d="M2.5 8.5h19V15H18c-.8-3-2.8-4.5-6-4.5S6.8 12 6 15H2.5z" fill="currentColor"/>
      <path d="M2 19c2.5-1.5 5-1.5 7 0s4.5 1.5 7 0 4.5-1.5 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>` },   // enkel valvbro över vatten (Gustafs önskemål 2026-12-13)
  // Bronssmide (Gustafs beslut 2026-12-15, regelversion 36): inträdet i tidiga antiken – går att forska på när man har 80 %
  // av stenåldern, och först när den är klar är man i tidiga antiken; de andra i eran kräver den (ERA_GATE). Ingen effekt än;
  // kostnad 36: Claudes förslag (som erans billigaste).
  bronzeworking: { era: "ancient", name: "Bronssmide", cost: 36, cost95: 80, requires: [], fromRules: 36,
    icon: SMITH_ICON },   // städ och hammare
  // forskningsbar från regelversion 24 (Gustafs beslut 2026-12-14); antiken; kostnad 40 (Claudes förslag, mer än stenålderns dyraste)
  masonry: { era: "ancient", name: "Stenhuggning", cost: 40, cost95: 90, requires: ["woodworking"], fromRules: 24,
    icon: `<g fill="currentColor"><rect x="2.5" y="14" width="9" height="6" rx="1"/><rect x="12.5" y="14" width="9" height="6" rx="1"/>
      <rect x="7.5" y="7" width="9" height="6" rx="1"/></g>` },   // stenblock
  // Pakter (Gustafs önskemål 2026-12-22, regelversion 80): från regelversion 98 krävs den för allianser och gemensamt krig (PACTS_RULES i
  // game.js, Gustafs beslut 2026-12-24); förut ingen effekt. Kräver bara Bronssmide (ERA_GATE).
  // Kostnad 40: Claudes förslag, som Stenhuggning.
  pacts: { era: "ancient", name: "Pakter", cost: 40, cost95: 90, requires: [], requires103: ["writing"], fromRules: 80, effect: "allianser och krig tillsammans med en annan spelare", effectRules: 98,
    icon: `<g fill="currentColor"><path d="M1.5 7l4.2-1.6 1.6 8L3 15z"/><path d="M22.5 7l-4.2-1.6-1.6 8L21 15z"/>
      <path d="M7 7.2l4-1.2 6 1.2.2 6-5.2 5.3c-.8.8-1.8.6-2.4-.1l-3.4-4.6z"/></g>
      <path d="M12.2 7.2L8.8 10.6c.9 1.3 2.5 1 3.4 0l1-.9 4 4M12 18.2l-2-2.2M14 16.2l-2.2-2.4" fill="none" stroke="rgba(17,27,38,.85)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>` },   // handslag (Gustafs val 2026-12-22)
  // Mönstring (Gustafs önskemål 2026-12-22, regelversion 81): ger byggnaden Barack från regelversion 99 (game.js); förut ingen effekt. Kräver bara Bronssmide
  // (ERA_GATE). Kostnad 40: Claudes förslag, som Pakter.
  muster: { era: "ancient", name: "Mönstring", cost: 40, cost95: 90, requires: [], fromRules: 81,
    icon: `<path d="M12 2v20.5M4 5h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M5.5 6v11l3.25-2.5L12 17l3.25-2.5L18.5 17V6z" fill="currentColor"/>
      <path d="M12 7.8l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" fill="rgba(17,27,38,.85)"/>` },   // fälttecken (Gustafs val 2026-12-22)
  // Skrift (Gustafs beslut 2026-12-25, regelversion 102): ger byggnaden Bibliotek (game.js). Kräver bara Bronssmide (ERA_GATE). Kostnad 90 som
  // Pakter och Mönstring. Symbol: fjäderpenna (Gustafs val 2026-12-25)
  writing: { era: "ancient", name: "Skrift", cost: 90, requires: [], fromRules: 102,
    icon: `<path d="M21.500 2C12 2.300 6.500 7.500 5 16l2.600 1.300C15.500 16.500 20.500 11 21.500 2z" fill="currentColor"/><path d="M17.500 6C12.500 8.700 8.500 12.700 6 18" fill="none" stroke="rgba(17,27,38,.85)" stroke-width="1.200" stroke-linecap="round"/>
      <path d="M6.300 15.800L3 22" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/><path d="M9 21.500h12" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>` },
  // Belägring (Gustafs önskemål 2026-12-22, regelversion 89): kräver Stenhuggning. Ingen effekt än; kostnad 48: Claudes förslag, som Segling.
  // Symbol: murbräcka (Gustafs val 2026-12-22)
  siege: { era: "ancient", name: "Belägring", cost: 48, cost95: 120, requires: ["masonry"], fromRules: 89,   // ger Murbräckan från regelversion 100 (game.js)
    icon: `<path d="M12 2.500L21.500 9H2.500z" fill="currentColor"/><path d="M5.500 9v9M18.500 9v9" stroke="currentColor" stroke-width="1.700"/><path d="M9 9v4M15 9v4" stroke="currentColor" stroke-width="1"/><path d="M4.500 13.700H21" stroke="currentColor" stroke-width="2.800"/><path d="M5 11.700v4L.8 14.900v-2.400z" fill="currentColor"/><path d="M3.500 18h17" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><circle cx="7" cy="20.2" r="2.4" fill="currentColor"/><circle cx="7" cy="20.2" r="0.77" fill="rgba(17,27,38,.85)"/><circle cx="17" cy="20.2" r="2.4" fill="currentColor"/><circle cx="17" cy="20.2" r="0.77" fill="rgba(17,27,38,.85)"/>` },
  // Järnsmide (Gustafs önskemål 2026-12-22, regelversion 80): inträdet i sena antiken – järnåldern, som Bronssmide i tidiga antiken.
  // Går att forska på när man har 80 % av tidiga antiken. Ingen effekt än; kostnad 60: Claudes förslag (mer än bronsålderns dyraste).
  ironworking: { era: "iron", name: "Järnsmide", cost: 60, requires: [], fromRules: 80,
    icon: SMITH_ICON },
  // Katapulter (Gustafs önskemål 2026-12-22, regelversion 89): kräver Belägring (och Järnsmide, ERA_GATE). Ingen effekt än; kostnad 70:
  // Claudes förslag, mellan Järnsmide och Riddarskap.
  catapults: { era: "iron", name: "Katapulter", cost: 70, requires: ["siege"], fromRules: 89,
    icon: `<path d="M2 17.500h20" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M9.500 17l4-8 4 8" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linejoin="round"/><path d="M19.500 14.500L6.500 6.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M2.200 4.800q.3 4.400 5 3.700l1.200-2z" fill="currentColor"/><circle cx="5" cy="3.600" r="2.200" fill="currentColor"/><circle cx="5.5" cy="20" r="2.7" fill="currentColor"/><circle cx="5.5" cy="20" r="0.86" fill="rgba(17,27,38,.85)"/><circle cx="18.5" cy="20" r="2.7" fill="currentColor"/><circle cx="18.5" cy="20" r="0.86" fill="rgba(17,27,38,.85)"/>` },
  // Riddarskap (Gustafs beslut 2026-12-22, regelversion 88): inträdet i medeltiden, som Bronssmide och Järnsmide i sina eror. Går att
  // forska på när man har 80 % av järnåldern. Ingen effekt än; kostnad 80: Claudes förslag.
  // Symbol: riddarhjälm (Gustafs val 2026-12-22)
  chivalry: { era: "medieval", name: "Riddarskap", cost: 80, requires: [], fromRules: 88,
    icon: `<path d="M5 5.5Q12 .5 19 5.5V15q-1 5.500-7 7.500Q6 20.500 5 15z" fill="currentColor"/><path d="M6.300 9.800h4.700M13 9.800h4.700" stroke="rgba(17,27,38,.85)" stroke-width="1.700" stroke-linecap="round"/><path d="M12 3.500V21" stroke="rgba(17,27,38,.85)" stroke-width="1.100"/><g fill="rgba(17,27,38,.85)"><circle cx="8.500" cy="14" r=".8"/><circle cx="8.500" cy="17" r=".8"/><circle cx="15.500" cy="14" r=".8"/><circle cx="15.500" cy="17" r=".8"/></g>` },
  // Trebuchet (Gustafs önskemål 2026-12-22, regelversion 91): kräver Katapulter (och Riddarskap, ERA_GATE). Ingen effekt än; kostnad 90:
  // Claudes förslag. Symbol: laddad trebuchet med motvikt (Gustafs val 2026-12-22)
  trebuchet: { era: "medieval", name: "Trebuchet", cost: 90, requires: ["catapults"], fromRules: 91,
    icon: `<path d="M3 21.500h18.500" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M8.500 21l5-13.500 5 13.500M10.700 15.500h5.600" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/><path d="M2.500 16.500L18.500 3.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15.600 4.600h6.400l-.7 6h-5z" fill="currentColor"/><path d="M15.800 7.200h6" stroke="rgba(17,27,38,.85)" stroke-width="1"/><circle cx="13.500" cy="7.600" r="1.500" fill="currentColor" stroke="rgba(17,27,38,.85)" stroke-width=".8"/><circle cx="3.800" cy="18.300" r="1.900" fill="currentColor"/>` },
  // Krut (Gustafs beslut 2026-12-22, regelversion 90): inträdet i renässansen, som Riddarskap i medeltiden. Går att forska på när man har
  // 80 % av medeltiden. Ingen effekt än; kostnad 100: Claudes förslag.
  // Symbol: kruttunna (Gustafs val 2026-12-22)
  gunpowder: { era: "renaissance", name: "Krut", cost: 100, requires: [], fromRules: 90,
    icon: `<path d="M4.500 8.500h12q2.600 6.500 0 13h-12q-2.600-6.500 0-13z" fill="currentColor"/><path d="M3.500 12h14M3.500 18h14" stroke="rgba(17,27,38,.85)" stroke-width="1.400"/><path d="M10.500 8.500C10.500 4.500 13 3.500 16.500 4.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/><path d="M19.6 1.5999999999999996v1.600M19.6 6.0v1.600M16.6 4.6h1.600M21.0 4.6h1.600M17.6 2.5999999999999996l1 1M21.6 2.5999999999999996l-1 1M21.6 6.6l-1-1" stroke="currentColor" stroke-width="1.100" stroke-linecap="round"/>` },
  // Kanoner (Gustafs önskemål 2026-12-22, regelversion 90): kräver Krut (ERA_GATE), från regelversion 91 också Trebuchet. Ingen effekt än; kostnad 110: Claudes förslag.
  cannons: { era: "renaissance", name: "Kanoner", cost: 110, requires: [], requires91: ["trebuchet"], fromRules: 90,
    icon: `<g transform="rotate(-20 9 13)"><path d="M3.500 8.800L21 10v5.400L3.500 16.600q-2.500-3.900 0-7.800z" fill="currentColor"/><path d="M20 9h2.400v7.400H20z" fill="currentColor"/><circle cx="1.500" cy="12.700" r="1.300" fill="currentColor"/><path d="M8 9v7.400M15.500 9.500v6.400" stroke="rgba(17,27,38,.85)" stroke-width="1"/></g><circle cx="9.500" cy="17.800" r="4.700" fill="currentColor" stroke="rgba(17,27,38,.85)" stroke-width="1.200"/><path d="M9.500 14v7.600M5.700 17.800h7.600" stroke="rgba(17,27,38,.85)" stroke-width="1.100"/><circle cx="9.500" cy="17.800" r="1.300" fill="currentColor"/>` },
};

// Dolda eror (Gustafs beslut 2026-12-23, tills vidare): teknologierna finns kvar i koden men syns inte och går inte att forska på,
// så tidiga antiken – bronsåldern är den sista eran. Ta bort eran här för att visa den igen.
export const HIDDEN_ERAS = ["iron", "medieval", "renaissance"];
for (const t of Object.values(TECHS)) if (HIDDEN_ERAS.includes(t.era)) t.available = false;

// Teknologierna varje spelare har från början: Tidiga redskap från regelversion 25 (Gustafs beslut 2026-12-14), förut
// Träarbete. START_TECHS är de äldre spelens (och används när ett spel saknar teknologier).
export const START_TECHS = ["woodworking"];
export const startTechs = (rules = 1) => (rules >= 25 ? ["earlytools"] : START_TECHS);

export const techName = id => TECHS[id]?.name ?? id;

// En spelares teknologier. Spel som skapades innan teknologier fanns får START_TECHS.
// Vad en teknologi ger utöver resurser, enheter och byggnader; effectRules: den regelversion effekten finns från
export const techEffect = (t, rules = 1) => ((TECHS[t]?.effectRules ?? 1) <= rules ? TECHS[t]?.effect ?? "" : "");
export const playerTechs = (state, seat) => state.techs?.[seat] ?? START_TECHS;

// En teknologis krav i spelets regelversion: från version 25 kräver Jakt, Fiske, Flintarbete och Vägbygge Tidiga redskap
// i stället för Träarbete, Jordbruk kräver Jakt, och Brobygge kräver både Vägbygge och Träarbete (Gustafs beslut 2026-12-14)
// En teknologis kostnad i spelets regelversion (Beridet bågskytte: 44 från version 25, Gustafs beslut 2026-12-14)
// Regelversion 95 (Gustafs beslut 2026-12-23): de senare i stenåldern och hela tidiga antiken är dyrare (cost95)
export const techCost = (t, rules = 1) => (rules >= 95 && TECHS[t]?.cost95) || (rules >= 25 && TECHS[t]?.cost25) || TECHS[t]?.cost || 0;
// Regelversion 36 (Gustafs beslut 2026-12-15): erans inträdesteknologi (ERA_GATE) krävs av alla andra i eran, och man går
// in i eran först när den är klar (playerEra)
export const ERA_GATE = { ancient: "bronzeworking", iron: "ironworking", medieval: "chivalry", renaissance: "gunpowder" };
export const ERA_GATE_RULES = 36;
export const techRequires = (t, rules = 1) => {
  // Beridet bågskytte kräver också Pilbåge från version 55 (Gustafs beslut 2026-12-19) och Mönstring från version 103; Pakter kräver då
  // Skrift (Gustafs beslut 2026-12-25)
  const own = (rules >= 103 && TECHS[t]?.requires103) || (rules >= 91 && TECHS[t]?.requires91) || (rules >= 55 && TECHS[t]?.requires55) || (rules >= 25 && TECHS[t]?.requires25) || TECHS[t]?.requires || [];
  const gate = rules >= ERA_GATE_RULES ? ERA_GATE[TECHS[t]?.era] : null;
  return gate && gate !== t && !own.includes(gate) ? [...own, gate] : own;
};

// Kraven som trädet visar: erans inträde utelämnas när teknologin har ett annat krav i samma era, för det säger bara att man måste
// vara i eran (Gustafs beslut 2026-12-25: Beridet bågskytte, Belägring och Pakter)
export const treeRequires = (t, rules = 1) => {
  const all = techRequires(t, rules), gate = ERA_GATE[TECHS[t]?.era];
  return all.some(r => r !== gate && TECHS[r].era === TECHS[t].era) ? all.filter(r => r !== gate) : all;
};

// Teknologier spelaren kan forska på nu: har dem inte, men har allt de kräver, och de går att
// forska på (inte available: false)
// rules: spelets regelversion (state.rulesVersion; saknas = 1), för teknologier med fromRules
export const availableTechs = (known, rules = 1) => Object.keys(TECHS).filter(t => TECHS[t].available !== false
  && (TECHS[t].fromRules ?? 1) <= rules && !known.includes(t) && techRequires(t, rules).every(r => known.includes(r))
  && eraAllowed(t, known, rules));
// Regelversion 30 (Gustafs beslut 2026-12-15): bara teknologier i ens egen era eller tidigare går att forska på
export const ERA_LOCK_RULES = 30;
const eraIndex = e => Object.keys(ERAS).indexOf(e);
export function eraAllowed(t, known, rules = 1) {
  if (rules < ERA_LOCK_RULES) return true;
  const era = playerEra(known, rules);
  if (eraIndex(TECHS[t]?.era) <= eraIndex(era)) return true;
  // regelversion 36: nästa eras inträdesteknologi går när man har ERA_SHARE av sin era
  const p = eraProgress(known, rules)[era];
  return rules >= ERA_GATE_RULES && ERA_GATE[TECHS[t]?.era] === t && eraIndex(TECHS[t].era) === eraIndex(era) + 1 && p.have >= p.needed;
}

// Teknologierna i en era som finns i spelets regelversion (rules), i TECHS ordning
export const eraTechs = (era, rules = 1) => Object.keys(TECHS).filter(t => TECHS[t].era === era
  && TECHS[t].available !== false && (TECHS[t].fromRules ?? 1) <= rules);

// Hur långt spelaren har kommit i varje era: { era: { have, total, needed } }, needed = teknologier som krävs för nästa era
export function eraProgress(known, rules = 1) {
  const out = {};
  for (const era of Object.keys(ERAS)) {
    const list = eraTechs(era, rules);
    out[era] = { have: list.filter(t => known.includes(t)).length, total: list.length, needed: Math.ceil(list.length * ERA_SHARE) };
  }
  return out;
}

// Spelarens era: den första eran där hen ännu inte har ERA_SHARE av teknologierna, eller den sista eran som har
// teknologier. Från regelversion 30 styr den vilka teknologier som går att forska på (eraAllowed).
// Från regelversion 36 (Gustafs beslut 2026-12-15): man går in i en era med en inträdesteknologi (ERA_GATE, t.ex. Bronssmide)
// först när den är framforskad; den går att forska på när man har ERA_SHARE av eran man är i.
export function playerEra(known, rules = 1) {
  const progress = eraProgress(known, rules);
  const withTechs = Object.keys(ERAS).filter(e => progress[e].total > 0);
  if (rules < ERA_GATE_RULES) return withTechs.find(e => progress[e].have < progress[e].needed) ?? withTechs[withTechs.length - 1];
  let cur = withTechs[0];
  for (const next of withTechs.slice(1)) {
    const gate = ERA_GATE[next];
    if (progress[cur].have < progress[cur].needed || (gate && !known.includes(gate))) break;
    cur = next;
  }
  return cur;
}
