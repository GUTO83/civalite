// Testhjälp: nya spel (regelversion 25) börjar med Tidiga redskap, inte Träarbete (Gustafs beslut 2026-12-14). Test som
// förutsätter trä och Träarbete från start skapar spelet med Träarbete också.
import { createGame as createGameRaw } from "../src/shared/game.js";
export const createGame = opts => {
  const st = createGameRaw(opts);
  return { ...st, techs: st.techs.map(t => (t.includes("woodworking") ? t : [...t, "woodworking"])) };
};
