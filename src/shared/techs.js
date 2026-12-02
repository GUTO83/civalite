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
//   available false = finns men går inte att forska på än (kommer senare)

export const TECHS = {
  woodworking: { name: "Träarbete", cost: 0, requires: [] },
  hunting: { name: "Jakt", cost: 8, requires: ["woodworking"] },
  fishing: { name: "Fiske", cost: 8, requires: ["woodworking"] },
  agriculture: { name: "Jordbruk", cost: 10, requires: ["woodworking"] },
  flintknapping: { name: "Flintarbete", cost: 10, requires: ["woodworking"] },
  masonry: { name: "Stenhuggning", cost: 10, requires: ["woodworking"], available: false },   // kommer senare
};

// Teknologierna varje spelare har från början
export const START_TECHS = ["woodworking"];

export const techName = id => TECHS[id]?.name ?? id;

// En spelares teknologier. Spel som skapades innan teknologier fanns får START_TECHS.
export const playerTechs = (state, seat) => state.techs?.[seat] ?? START_TECHS;

// Teknologier spelaren kan forska på nu: har dem inte, men har allt de kräver, och de går att
// forska på (inte available: false)
export const availableTechs = known => Object.keys(TECHS).filter(t => TECHS[t].available !== false
  && !known.includes(t) && (TECHS[t].requires ?? []).every(r => known.includes(r)));
