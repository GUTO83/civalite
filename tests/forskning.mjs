// Forskning: boningarnas storlek ger forskning varje runda; när den räcker får spelaren
// teknologin och resursen den låser upp syns. Bara tillgängliga teknologier kan väljas.
import { createGame, foundCity, endTurn, cityTerritory, setResearch, playerView, researchPerRound, researchTurnsLeft, researchOffer } from "../src/shared/game.js";
import { TECHS, START_TECHS, availableTechs, ERAS, eraProgress, playerEra, eraTechs, techCost, techRequires } from "../src/shared/techs.js";
import { RESOURCES } from "../src/shared/resources.js";
import { TECHS as ALL_TECHS, HIDDEN_ERAS } from "../src/shared/techs.js";
import * as techRules from "../src/shared/techs.js";

// Dolda eror (Gustafs beslut 2026-12-23): inget efter tidiga antiken syns eller går att forska på
{
  const shown = ["stone", "ancient"].flatMap(e => techRules.eraTechs(e)), wrong = [];
  if (HIDDEN_ERAS.some(e => techRules.eraTechs(e).length)) wrong.push("dold era har teknologier");
  if (techRules.availableTechs(shown).length || techRules.playerEra(shown) !== "ancient") wrong.push("tidiga antiken ska vara sista eran");
  for (const w of wrong) console.log("FEL:", w);
  if (wrong.length) process.exitCode = 1;
  console.log(`dolda eror: bad ${wrong.length}`);
}
// resten av testet provar också de dolda erorna, så att de fungerar när de visas igen
for (const t of Object.values(ALL_TECHS)) if (HIDDEN_ERAS.includes(t.era)) delete t.available;

let games = 0, learned = 0, bad = 0, leaks = 0;
const expectError = (fn, why) => { try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
// erorna (Gustafs plan 2026-12-14): varje teknologi har en era; 80 % av stenåldern ger antiken (bara visning än)
for (const t of Object.keys(TECHS)) if (!ERAS[TECHS[t].era]) { bad++; console.log("ingen era", t); }
// 80 % av stenålderns teknologier (avrundat uppåt) och Bronssmide krävs för antiken
{ const stone = eraTechs("stone"), need = Math.ceil(stone.length * 0.8);
  if (playerEra(START_TECHS) !== "stone" || eraProgress(START_TECHS).stone.needed !== need) bad++;
  if (playerEra([...stone.slice(0, need), "bronzeworking"]) !== "ancient" || playerEra([...stone.slice(0, need - 1), "bronzeworking"]) !== "stone" || playerEra(stone) !== "stone") { bad++; console.log("fel era"); } }
if (JSON.stringify(START_TECHS) !== '["earlytools"]') bad++;
for (const r of Object.values(RESOURCES)) if (r.revealedBy && !TECHS[r.revealedBy]) { bad++; console.log("okänd teknologi", r.revealedBy); }
// Fiske går att forska på (Gustafs önskemål 2026-12-09)
if (!availableTechs(START_TECHS).includes("fishing")) { bad++; console.log("Fiske saknas"); }
if (RESOURCES.flint.revealedBy !== "flintknapping" || RESOURCES.stone.revealedBy !== "masonry") bad++;

for (let g = 0; g < 30; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g });
  games++;
  // utan teknologi syns inte trä, vete, vilt, sten, flinta eller fisk (man börjar med Tidiga redskap)
  for (const r of Object.values(playerView(state, 0).map.resources)) if (RESOURCES[r].revealedBy) leaks++;
  expectError(() => setResearch(state, 0, "nope"), "okänd teknologi");
  expectError(() => setResearch(state, 0, "earlytools"), "redan känd");
  // från start: Träarbete, Jakt, Fiske, Flintarbete och Vägbygge (Jordbruk kräver Jakt)
  if (JSON.stringify(researchOffer(state, 0)) !== '["woodworking","hunting","fishing","flintknapping","roadbuilding"]') { bad++; console.log("fel val från start", researchOffer(state, 0)); }
  state = { ...state, techs: state.techs.map(t => [...t, "woodworking"]) };
  expectError(() => setResearch(state, 1, "hunting"), "inte din tur");
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  // forskningsvalen (Gustafs önskemål 2026-12-13): alla man kan forska på (förut tre slumpade)
  const offer = researchOffer(state, 0);
  if (JSON.stringify(offer) !== JSON.stringify(availableTechs(state.techs[0]))) { bad++; console.log("fel val", offer); }
  if (JSON.stringify(researchOffer(state, 0)) !== JSON.stringify(offer)) { bad++; console.log("valen ändras"); }
  if (JSON.stringify(playerView(state, 0).researchOptions) !== JSON.stringify(offer)) { bad++; console.log("vyn har inte valen"); }
  if ("researchSalt" in playerView(state, 0)) leaks++;
  const outside = availableTechs(state.techs[0]).find(t => !offer.includes(t));
  if (outside) expectError(() => setResearch(state, 0, outside), "inte bland valen");
  const tech = offer[g % offer.length];
  state = setResearch(state, 0, tech).state;
  const before = researchTurnsLeft(state.research[0], tech, researchPerRound(state.cities, 0));
  let rounds = 0;
  while (!state.techs[0].includes(tech) && rounds < 40) { rounds++; state = endTurn(endTurn(state, 0).state, 1).state; }
  if (!state.techs[0].includes(tech)) { bad++; console.log("fick aldrig", tech); continue; }
  if (rounds < 6 || rounds > 22) { bad++; console.log("konstig tid", tech, rounds); }   // 22: Stenhuggning kostar 40
  if (rounds > before) { bad++; console.log("långsammare än beräknat", rounds, before); }   // boningen växer, så det går ofta fortare
  if (state.research[0].tech !== null || state.research[0].points < 0) bad++;
  // Gustafs önskemål 2026-12-11: inget överskott när teknologin blir klar
  if (state.research[0].points !== 0) { bad++; console.log("överskott kvar", state.research[0].points); }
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
console.log({ games, learned, bad, leaks });

// Brobygge kräver både Vägbygge och Träarbete
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7400 });
  const offer = techs => researchOffer({ ...st, techs: [techs, techs] }, 0);
  if (offer(["earlytools", "roadbuilding"]).includes("bridgebuilding")) { bad++; console.log("Brobygge utan Träarbete"); }
  if (!offer(["earlytools", "roadbuilding", "woodworking"]).includes("bridgebuilding")) { bad++; console.log("Brobygge saknas"); }
  if (bad) process.exit(1);
}

// Kostnaderna (Gustafs beslut 2026-12-23): en teknologi är aldrig billigare än en den kräver
{
  for (const t of Object.keys(TECHS).filter(t => ["stone", "ancient"].includes(TECHS[t].era)))
    for (const r of techRequires(t)) if (techCost(r) > techCost(t)) { bad++; console.log(`${t} är billigare än ${r}, som den kräver`); }
  if (techCost("woodworking") !== 12 || techCost("bronzeworking") !== 80 || techCost("horsearchery") !== 110) { bad++; console.log("fel kostnad"); }
  if (bad) process.exit(1);
}
// Beridet bågskytte (tidiga antiken) kräver Hästridning, Pilbåge (Gustafs beslut 2026-12-19) och Mönstring (2026-12-25), och Pakter kräver Skrift
{
  const lacks = (t, r) => availableTechs(Object.keys(TECHS).filter(x => x !== t && x !== r)).includes(t);
  if (TECHS.horsearchery.era !== "ancient" || ["horseriding", "archery", "muster"].some(r => lacks("horsearchery", r)) || !lacks("horsearchery", null)) { bad++; console.log("fel krav för Beridet bågskytte"); }
  if (lacks("pacts", "writing") || !lacks("pacts", null)) { bad++; console.log("fel krav på Skrift"); }
  if (bad) process.exit(1);
}

// Jordbruk kräver Jakt
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7500 });
  const offer = techs => researchOffer({ ...st, techs: [techs, techs] }, 0);
  if (offer(["earlytools"]).includes("agriculture") || !offer(["earlytools", "hunting"]).includes("agriculture")) { bad++; console.log("Jordbruk ska kräva Jakt"); }
  if (bad) process.exit(1);
}
// Ingen forskning i en senare era förrän man har 80 % av sin egen, och då först bara inträdesteknologin (Gustafs beslut 2026-12-15)
{
  let bad = 0;
  const fail = m => { bad++; console.log("FEL:", m); };
  const stone = eraTechs("stone"), need = Math.ceil(stone.length * 0.8);
  const ancient = t => TECHS[t].era !== "stone";
  const few = ["earlytools", "woodworking"];
  if (availableTechs(few).some(ancient)) fail("antiken går att forska på i stenåldern");
  // en stenålder med kraven i ordning: forska fram tills 80 %
  const known = ["earlytools"];
  while (known.length < need) { const next = availableTechs(known).find(t => !ancient(t)); if (!next) break; known.push(next); }
  if (known.length < need) fail("kom inte till 80 % i stenåldern");
  if (playerEra(known) !== "stone") fail(`efter ${known.length} av ${stone.length}: era ${playerEra(known)}`);
  if (!availableTechs(known).some(ancient)) fail("antiken ska gå efter 80 %");
  const st = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 31 }), currentSeat: 0 };
  try { setResearch({ ...st, techs: [few, few] }, 0, "masonry"); fail("servern ska neka Stenhuggning i stenåldern"); } catch { /* rätt */ }
  console.log(`eralås: bad ${bad}`);
  if (bad) process.exit(1);
}
// I tidiga antiken går först bara Bronssmide; de andra kräver den
{
  let bad = 0;
  const fail = m => { bad++; console.log("FEL:", m); };
  const known = ["earlytools"];
  const need = Math.ceil(eraTechs("stone").length * 0.8);
  while (known.length < need) { const n = availableTechs(known).find(t => TECHS[t].era === "stone"); if (!n) break; known.push(n); }
  // 80 % av stenåldern men utan Bronssmide: fortfarande stenåldern
  if (playerEra(known) !== "stone") fail(`utan Bronssmide: ${playerEra(known)}`);
  if (playerEra([...known, "bronzeworking"]) !== "ancient") fail("med Bronssmide ska vara tidiga antiken");
  const before = availableTechs(known.slice(0, -1));
  if (before.includes("bronzeworking")) fail("Bronssmide före 80 %");
  const anc = () => availableTechs(known).filter(t => TECHS[t].era === "ancient");
  if (JSON.stringify(anc()) !== JSON.stringify(["bronzeworking"])) fail(`valen i antiken ${anc()}`);
  const after = availableTechs([...known, "bronzeworking"]).filter(t => TECHS[t].era === "ancient");
  if (!after.includes("masonry") || after.includes("bronzeworking")) fail(`efter Bronssmide: ${after}`);
  if (!techRequires("sailing").includes("bronzeworking")) fail("Seglings krav");
  console.log(`bronssmide: bad ${bad}`);
  if (bad) process.exit(1);
}
// Gustafs önskemål 2026-12-22: sena antiken börjar med Järnsmide, som går att forska på vid 80 % av tidiga antiken
{
  let bad = 0;
  const fail = m => { bad++; console.log("FEL:", m); };
  const stone = eraTechs("stone"), anc = eraTechs("ancient"), need = Math.ceil(anc.length * 0.8);
  const order = ["bronzeworking", ...anc.filter(t => t !== "bronzeworking")];
  const few = [...stone, ...order.slice(0, need - 1)], enough = [...stone, ...order.slice(0, need)];
  if (availableTechs(few).includes("ironworking")) fail("Järnsmide före 80 %");
  if (!availableTechs(enough).includes("ironworking")) fail("Järnsmide efter 80 %");
  if (playerEra(enough) !== "ancient" || playerEra([...enough, "ironworking"]) !== "iron") fail("eran före och efter Järnsmide");
  if (availableTechs([...stone.slice(0, 3)]).includes("ironworking")) fail("Järnsmide i stenåldern");
  if (!availableTechs([...stone, "bronzeworking", "writing"]).includes("pacts")) fail("Pakter efter Skrift");
  console.log(`järnsmide: bad ${bad}`);
  if (bad) process.exit(1);
}
// Flinta försvinner med Bronssmide, och flintyxan med den (Gustafs beslut 2026-12-15)
{
  let bad = 0;
  const fail = m => { bad++; console.log("FEL:", m); };
  const { resourceVisible } = await import("../src/shared/resources.js");
  if (!resourceVisible("flint", ["flintknapping"])) fail("flinta ska synas med Flintarbete");
  if (resourceVisible("flint", ["flintknapping", "bronzeworking"])) fail("flinta ska försvinna med Bronssmide");
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 12 }) };
  let st = foundCity(base, 0, base.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const w = { id: 900, owner: 0, type: "warrior", q: st.cities[0].q, r: st.cities[0].r, mp: 2, hp: 10, gear: { flintaxe: { city: st.cities[0].id, ready: true } } };
  const known = ["earlytools", "woodworking", "flintknapping"];
  const mineAt = cityTerritory(st.map, st.cities[0])[0];
  st = { ...st, improvements: { [mineAt]: "flint" }, improvedFor: { [mineAt]: st.cities[0].id } };
  st = { ...st, units: [...st.units, w], techs: [known, st.techs[1]], research: [{ tech: "bronzeworking", points: 999 }, st.research?.[1] ?? { tech: null, points: 0 }] };
  const after = endTurn({ ...st, currentSeat: 1 }, 1).state;   // spelare 0:s runda räknas när spelaren före avslutar
  const u = after.units.find(x => x.id === 900);
  if (!after.techs[0].includes("bronzeworking")) fail("Bronssmide lärdes inte");
  if (u?.gear?.flintaxe) fail("flintyxan ska försvinna med Bronssmide");
  if (after.improvements?.[mineAt]) fail("flintgruvan ska försvinna med Bronssmide");
  console.log(`flinta i antiken: bad ${bad}`);
  if (bad) process.exit(1);
}
// Gustafs beslut 2026-12-22: medeltiden börjar med Riddarskap, som går att forska på när järnåldern är klar till 80 %
{
  const stone = eraTechs("stone"), anc = eraTechs("ancient"), iron = eraTechs("iron"), early = [...stone, ...anc, ...iron], wrong = [];
  if (playerEra(early) !== "iron") wrong.push("inte i medeltiden före Riddarskap");
  if (availableTechs(early).join() !== "chivalry") wrong.push("Riddarskap efter järnåldern");
  if (availableTechs([...stone, ...anc]).includes("chivalry")) wrong.push("Riddarskap före Järnsmide");
  if (playerEra([...early, "chivalry"]) !== "medieval") wrong.push("Riddarskap ska ge medeltiden");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`medeltiden: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
// Gustafs önskemål 2026-12-22: Belägring i tidiga antiken kräver Stenhuggning
{
  const stone = eraTechs("stone"), wrong = [];
  if (availableTechs([...stone, "bronzeworking"]).includes("siege")) wrong.push("Belägring utan Stenhuggning");
  if (!availableTechs([...stone, "bronzeworking", "masonry"]).includes("siege")) wrong.push("Belägring med Stenhuggning");
  // Katapulter i järnåldern kräver Belägring, och Riddarskap kräver båda järnålderns teknologier
  const anc = eraTechs("ancient"), noSiege = [...stone, ...anc.filter(t => t !== "siege"), "ironworking"], iron = [...stone, ...anc, "ironworking"];
  if (availableTechs([...stone, ...anc]).includes("catapults")) wrong.push("Katapulter före Järnsmide");
  if (playerEra(noSiege) !== "iron" || availableTechs(noSiege).includes("catapults")) wrong.push("Katapulter utan Belägring");
  if (availableTechs(iron).join() !== "catapults") wrong.push("bara Katapulter efter Järnsmide");
  if (availableTechs([...iron, "catapults"]).join() !== "chivalry") wrong.push("Riddarskap efter Katapulter");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`belägring: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
// Gustafs beslut 2026-12-22: renässansen börjar med Krut, som kräver medeltiden (Riddarskap)
{
  const iron = ["stone", "ancient", "iron"].flatMap(e => eraTechs(e)), medieval = [...iron, "chivalry", "trebuchet"], wrong = [];
  if (availableTechs(iron).includes("gunpowder")) wrong.push("Krut före Riddarskap");
  if (playerEra(medieval) !== "medieval" || availableTechs(medieval).join() !== "gunpowder") wrong.push("Krut efter medeltiden");
  if (playerEra([...medieval, "gunpowder"]) !== "renaissance") wrong.push("Krut ska ge renässansen");
  if (availableTechs([...medieval, "gunpowder"]).join() !== "cannons") wrong.push("Kanoner efter Krut");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`renässansen: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
// Gustafs önskemål 2026-12-22: Trebuchet i medeltiden, och Krut kräver den också
{
  const medieval = [...["stone", "ancient", "iron"].flatMap(e => eraTechs(e)), "chivalry"], wrong = [];
  if (availableTechs(medieval.slice(0, -1)).includes("trebuchet")) wrong.push("Trebuchet före Riddarskap");
  if (availableTechs(medieval).join() !== "trebuchet") wrong.push("bara Trebuchet efter Riddarskap");
  if (availableTechs([...medieval, "trebuchet"]).join() !== "gunpowder") wrong.push("Krut efter Trebuchet");
  if (availableTechs(medieval.filter(t => t !== "catapults")).includes("trebuchet") || !techRequires("trebuchet").includes("catapults")) wrong.push("Trebuchet utan Katapulter");
  if (!techRequires("cannons").includes("trebuchet") || !techRequires("cannons").includes("gunpowder")) wrong.push("Kanoners krav");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`trebuchet: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
