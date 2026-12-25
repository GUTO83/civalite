// Civilisationernas egna enheter (Gustafs beslut 2026-12-25): en rad per enhet. En egen enhet är en vanlig enhet (base) som i den
// civilisationen, eventuellt med viss utrustning, får eget namn, eget utseende och bonus. I reglerna är den i övrigt sin base:
// unit.type är oförändrad, och kostnad, krav och den vanliga enhetens bonusar är desamma.
//
// Fält per rad (nyckeln är enhetens sort, unitKind i unitnames.js):
//   civ             civilisationen (nyckel i civs.js)
//   base            enhetstypen den bygger på (UNIT_TYPES i units.js)
//   gear            utrustningen som gör den till den egna enheten när den är klar (EQUIPMENT i equipment.js); null = alltid
//   rules           regelversionen den kom i: höj RULES_VERSION för varje ny rad, så att pågående spel inte ändras
//   strength        styrka utöver den vanliga enhetens (också med utrustningen); rangedStrength: detsamma för skotten
//   bonuses         bonusar mot vissa fiender utöver den vanliga enhetens, som i units.js
//   name, the       namnet, och namnet i bestämd form
//   build           figuren: namnet på byggfunktionen i BUILDERS (render/models.js). Den behöver samma leder som sin base (motions.js)
//
// Andra särskilda förmågor behöver egen kod. Boningens bygglista visar basens namn.
export const CIV_UNITS = {
  // Hopliten: 7 i styrka mot 6 för andras spjutmän med kopparvapen
  hoplite: { civ: "greece", base: "spearman", gear: "copper", strength: 1, name: "Hoplit", the: "hopliten", build: "hoplite" },
};
