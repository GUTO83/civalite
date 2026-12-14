// Forskning: boningarnas storlek ger forskning varje runda; när den räcker får spelaren
// teknologin och resursen den låser upp syns. Bara tillgängliga teknologier kan väljas.
import { createGame, foundCity, endTurn, setResearch, playerView, researchPerRound, researchTurnsLeft, researchOffer } from "../src/shared/game.js";
import { TECHS, START_TECHS, availableTechs, ERAS, eraProgress, playerEra, eraTechs, techCost } from "../src/shared/techs.js";
import { RESOURCES } from "../src/shared/resources.js";

let games = 0, learned = 0, bad = 0, leaks = 0;
const expectError = (fn, why) => { try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
// erorna (Gustafs plan 2026-12-14): varje teknologi har en era; 80 % av stenåldern ger antiken (bara visning än)
for (const t of Object.keys(TECHS)) if (!ERAS[TECHS[t].era]) { bad++; console.log("ingen era", t); }
// regelversion 25: stenåldern har 12 teknologier (med Tidiga redskap, Pilbåge och Boskapsskötsel, utan Beridet bågskytte), 10 krävs
if (playerEra(START_TECHS, 25) !== "stone" || eraProgress(START_TECHS, 25).stone.needed !== 10) bad++;
{ const stone = eraTechs("stone", 25);
  if (playerEra(stone.slice(0, 10), 25) !== "ancient" || playerEra(stone.slice(0, 9), 25) !== "stone") { bad++; console.log("fel era"); } }
if (JSON.stringify(START_TECHS) !== '["woodworking"]') bad++;
for (const r of Object.values(RESOURCES)) if (r.revealedBy && !TECHS[r.revealedBy]) { bad++; console.log("okänd teknologi", r.revealedBy); }
if (JSON.stringify(availableTechs(START_TECHS)) !== '["hunting","fishing","agriculture","flintknapping","roadbuilding"]') { bad++; console.log("fel val", availableTechs(START_TECHS)); }
// Brobygge kräver Vägbygge
// Fiske går att forska på (Gustafs önskemål 2026-12-09)
if (!availableTechs(START_TECHS).includes("fishing")) { bad++; console.log("Fiske saknas"); }
if (availableTechs(START_TECHS).includes("bridgebuilding") || !availableTechs([...START_TECHS, "roadbuilding"]).includes("bridgebuilding")) { bad++; console.log("Brobygge ska kräva Vägbygge"); }
if (RESOURCES.flint.revealedBy !== "flintknapping" || RESOURCES.stone.revealedBy !== "masonry") bad++;

for (let g = 0; g < 30; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g });
  games++;
  // utan teknologi syns inte trä, vete, vilt, sten, flinta eller fisk (regelversion 25: man börjar med Tidiga redskap)
  for (const r of Object.values(playerView(state, 0).map.resources)) if (RESOURCES[r].revealedBy) leaks++;
  expectError(() => setResearch(state, 0, "nope"), "okänd teknologi");
  expectError(() => setResearch(state, 0, "earlytools"), "redan känd");
  // från start (regelversion 25): Träarbete, Jakt, Fiske, Flintarbete och Vägbygge (Jordbruk kräver Jakt)
  if (JSON.stringify(researchOffer(state, 0)) !== '["woodworking","hunting","fishing","flintknapping","roadbuilding"]') { bad++; console.log("fel val från start", researchOffer(state, 0)); }
  if (researchOffer({ ...state, rulesVersion: 24, techs: [["woodworking"], ["woodworking"]] }, 0).length !== 6) { bad++; console.log("v24: fel val"); }
  state = { ...state, techs: state.techs.map(t => [...t, "woodworking"]) };
  expectError(() => setResearch(state, 1, "hunting"), "inte din tur");
  // Stenhuggning: går att forska på från regelversion 24, inte i äldre spel
  expectError(() => setResearch({ ...state, rulesVersion: 23 }, 0, "masonry"), "Stenhuggning i regelversion 23");
  if (!researchOffer(state, 0).includes("masonry")) { bad++; console.log("Stenhuggning saknas bland valen"); }
  if (researchOffer({ ...state, rulesVersion: 23 }, 0).includes("masonry")) { bad++; console.log("Stenhuggning bland valen i version 23"); }
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  // forskningsvalen (Gustafs önskemål 2026-12-13): alla man kan forska på (förut tre slumpade)
  const offer = researchOffer(state, 0);
  if (JSON.stringify(offer) !== JSON.stringify(availableTechs(state.techs[0], state.rulesVersion))) { bad++; console.log("fel val", offer); }
  if (JSON.stringify(researchOffer(state, 0)) !== JSON.stringify(offer)) { bad++; console.log("valen ändras"); }
  if (JSON.stringify(playerView(state, 0).researchOptions) !== JSON.stringify(offer)) { bad++; console.log("vyn har inte valen"); }
  if ("researchSalt" in playerView(state, 0)) leaks++;
  const outside = availableTechs(state.techs[0]).find(t => !offer.includes(t));
  if (outside) expectError(() => setResearch(state, 0, outside), "inte bland valen");
  const tech = offer[g % offer.length];
  state = setResearch(state, 0, tech).state;
  const before = researchTurnsLeft(state.research[0], tech, researchPerRound(state.cities, 0), state.rulesVersion);
  let rounds = 0;
  while (!state.techs[0].includes(tech) && rounds < 40) { rounds++; state = endTurn(endTurn(state, 0).state, 1).state; }
  if (!state.techs[0].includes(tech)) { bad++; console.log("fick aldrig", tech); continue; }
  if (rounds < 6 || rounds > 22) { bad++; console.log("konstig tid", tech, rounds); }   // 22: Stenhuggning kostar 40
  if (rounds > before) { bad++; console.log("långsammare än beräknat", rounds, before); }   // boningen växer, så det går ofta fortare
  if (state.research[0].tech !== null || state.research[0].points < 0) bad++;
  // regelversion 10 (Gustafs önskemål 2026-12-11): inget överskott när teknologin blir klar
  if (state.rulesVersion >= 10 && state.research[0].points !== 0) { bad++; console.log("överskott kvar", state.research[0].points); }
  if (state.techs[1].includes(tech)) bad++;
  // resursen syns nu för spelare 1 men inte för spelare 2
  const unlocked = Object.keys(RESOURCES).filter(r => RESOURCES[r].revealedBy === tech);
  const v0 = playerView(state, 0), v1 = playerView(state, 1);
  for (const [i, r] of Object.entries(state.map.resources)) {
    if (!unlocked.includes(r)) continue;
    if (v0.map.terrain[i] != null && v0.map.resources[i] !== r) bad++;
    if (v1.map.resources[i] === r) leaks++;
  }
  if ("research" in v1 && v1.research.tech === tech) leaks++;
  expectError(() => setResearch(state, 0, tech), "redan känd");
  learned++;
}
// byta forskning (Gustafs önskemål 2026-12-11): version 10 – poängen går förlorade; version 9 – de följer med; att välja när
// ingen forskning pågår behåller dem
{
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7300 });
  const [a, b] = researchOffer({ ...base, rulesVersion: 9 }, 0);   // teknologier som finns i båda versionerna
  for (const v of [9, 10]) {
    let st = { ...base, rulesVersion: v, research: [{ tech: null, points: 7 }, { tech: null, points: 0 }] };
    st = setResearch(st, 0, a).state;
    if (st.research[0].points !== 7) { bad++; console.log(`v${v}: val utan pågående forskning tappade poäng`); }
    st = setResearch(st, 0, b).state;
    if (st.research[0].points !== (v >= 10 ? 0 : 7)) { bad++; console.log(`v${v}: fel poäng efter byte`, st.research[0].points); }
  }
}
console.log({ games, learned, bad, leaks });

// Brobygge (regelversion 25): kräver både Vägbygge och Träarbete
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7400 });
  const offer = techs => researchOffer({ ...st, techs: [techs, techs] }, 0);
  if (offer(["earlytools", "roadbuilding"]).includes("bridgebuilding")) { bad++; console.log("Brobygge utan Träarbete"); }
  if (!offer(["earlytools", "roadbuilding", "woodworking"]).includes("bridgebuilding")) { bad++; console.log("Brobygge saknas"); }
  if (bad) process.exit(1);
}

// Beridet bågskytte (Gustafs beslut 2026-12-14): antiken, kostar 44 från regelversion 25, 36 i äldre spel
{
  if (TECHS.horsearchery.era !== "ancient" || techCost("horsearchery", 25) !== 44 || techCost("horsearchery", 24) !== 36) { bad++; console.log("fel kostnad/era"); }
  if (eraProgress(["earlytools"], 25).stone.total !== 12 || eraProgress(["earlytools"], 25).stone.needed !== 10) { bad++; console.log("fel antal i stenåldern"); }
  if (bad) process.exit(1);
}

// Jordbruk kräver Jakt (regelversion 25)
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7500 });
  const offer = techs => researchOffer({ ...st, techs: [techs, techs] }, 0);
  if (offer(["earlytools"]).includes("agriculture") || !offer(["earlytools", "hunting"]).includes("agriculture")) { bad++; console.log("Jordbruk ska kräva Jakt"); }
  if (bad) process.exit(1);
}
