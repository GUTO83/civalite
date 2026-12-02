// Teknologier: allt spelet vet om en teknologi, samlat på ett ställe (som terrain.js och
// resources.js). Resurser kopplas till en teknologi med revealedBy i resources.js: när spelaren
// har teknologin syns resursen på kartan och arbetare kan förädla rutan för den.
//
// Lägga till en teknologi: lägg till en rad nedan. Forskning finns inte än; START_TECHS är de
// teknologier alla spelare har från början.
//
// Fält per teknologi:
//   name   namnet i spelet

export const TECHS = {
  woodworking: { name: "Träarbete" },
};

// Teknologierna varje spelare har från början
export const START_TECHS = ["woodworking"];

export const techName = id => TECHS[id]?.name ?? id;

// En spelares teknologier. Spel som skapades innan teknologier fanns får START_TECHS.
export const playerTechs = (state, seat) => state.techs?.[seat] ?? START_TECHS;
