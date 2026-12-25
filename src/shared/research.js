// Forskning, och vad som ligger kvar vid byte av bygge eller forskning.
import { techCost, availableTechs, playerTechs } from "./techs.js";
import { round1 } from "./rules.js";
import { PROJECTS, BUILDINGS } from "./buildings.js";
import { citySize } from "./territory.js";
import { bureaucracyCost, BUREAUCRACY_FLOOR, BUREAUCRACY_OUTPUT } from "./connections.js";

// ---- Forskning ----
// Varje runda (när spelaren avslutar sin tur) ger spelarens boningar forskning: summan av deras
// storlek, gånger spelets hastighet. Den samlas tills den når kostnaden för teknologin spelaren
// forskar på; då får spelaren teknologin och det som blir över sparas till nästa.
export const playerResearch = (state, seat) => state.research?.[seat] ?? { tech: null, points: 0 };

// Forskning per runda för en spelare. cities: alla boningar som syns (bara spelarens egna räknas).
// loose: antal egna boningar utan förbindelse med sätet (looseCities); avdraget och golvet räknas per boning
export function researchPerRound(cities, seat, speed = 1, loose = 0) {
  const mine = cities.filter(c => c.owner === seat), extra = c => (PROJECTS[c.build]?.research ?? 0) + buildingResearch(c);
  return round1(mine.reduce((sum, c) => sum + citySize(c), 0) * speed + mine.reduce((sum, c) => sum + extra(c), 0)
    - mine.reduce((sum, c) => sum + bureaucracyCost(citySize(c) * speed + extra(c), loose, BUREAUCRACY_FLOOR, BUREAUCRACY_OUTPUT), 0));
}

// Forskningen boningens byggnader ger (Bibliotek)
export const buildingResearch = city => (city.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.research ?? 0), 0);
// En bonings del av forskningen per runda: invånarna, projektet (Byäldste tänker), byggnaderna och byråkratins avdrag. Summan av alla egna
// boningars total är researchPerRound.
export function cityResearch(city, speed = 1, loose = 0) {
  const size = round1(citySize(city) * speed), project = PROJECTS[city.build]?.research ?? 0, buildings = buildingResearch(city);
  const bureaucracy = bureaucracyCost(citySize(city) * speed + project + buildings, loose, BUREAUCRACY_FLOOR, BUREAUCRACY_OUTPUT);
  return { size, project, buildings, bureaucracy, total: round1(citySize(city) * speed + project + buildings - bureaucracy) };
}

// Hur många gånger spelaren ska avsluta sin tur innan teknologin är klar, eller null om aldrig
export function researchTurnsLeft(research, tech, perRound) {
  const missing = techCost(tech) - (research.points ?? 0);
  if (missing <= perRound) return 1;
  return perRound > 0 ? Math.ceil(missing / perRound) : null;
}

// Spelaren väljer vad hen forskar på (på sin tur). null = inget.
// Valen: alla teknologier vars krav är uppfyllda (Gustafs önskemål 2026-12-13).
export function researchOffer(state, seat) {
  return availableTechs(playerTechs(state, seat), state.rulesVersion ?? 1);
}
// Byte av bygge eller forskning: så mycket ligger kvar på det man lämnar
export const keptAfterSwitch = amount => round1((amount ?? 0) / 2);
// Förrådet efter ett val. cur: det som pågår (null = inget), next: det man väljer, stock: samlat nu, saved: det som ligger kvar på annat.
// Ger { stock, saved }. Pågår inget följer det samlade med till valet, som förut.
function switchStock(cur, next, stock, saved) {
  if (cur === next) return { stock, saved };
  const { [next]: back = 0, ...rest } = saved ?? {}, kept = cur != null ? keptAfterSwitch(stock) : 0;
  return { stock: round1((cur != null ? 0 : stock) + back), saved: kept > 0 ? { ...rest, [cur]: kept } : rest };
}
export const withSaved = (o, saved) => { const { saved: _s, ...rest } = o; return Object.keys(saved ?? {}).length ? { ...rest, saved } : rest; };
// Boningen med valt bygge, och forskningen med vald teknologi: som det blir när spelaren väljer det (även för listorna i fönstren)
export function cityAfterSwitch(city, build) {
  const { stock, saved } = switchStock(city.build ?? null, build ?? null, city.production ?? 0, city.saved);
  return { ...withSaved(city, saved), build: build ?? null, production: stock };
}
export function researchAfterSwitch(research, tech) {
  const { stock, saved } = switchStock(research.tech ?? null, tech ?? null, research.points ?? 0, research.saved);
  return { ...withSaved(research, saved), tech: tech ?? null, points: stock };
}
export function setResearch(state, seat, tech) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (tech != null && !availableTechs(playerTechs(state, seat), state.rulesVersion ?? 1).includes(tech)) throw new Error("Det går inte att forska på den teknologin");
  if (tech != null && !researchOffer(state, seat).includes(tech)) throw new Error("Den teknologin finns inte bland valen just nu");
  const research = Array.from({ length: state.settings.players }, (_, s) => playerResearch(state, s));
  // byter eller avbryter man en pågående forskning ligger hälften av poängen kvar (som för produktionen)
  research[seat] = researchAfterSwitch(research[seat], tech);
  return { state: { ...state, research }, event: { type: "set_research", seat, payload: { tech: tech ?? null } } };
}
