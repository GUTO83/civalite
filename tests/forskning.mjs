// Forskning: boningarnas storlek ger forskning varje runda; när den räcker får spelaren
// teknologin och resursen den låser upp syns. Bara tillgängliga teknologier kan väljas.
import { createGame, foundCity, endTurn, cityTerritory, setResearch, playerView, researchPerRound, researchTurnsLeft, researchOffer } from "../src/shared/game.js";
import { TECHS, START_TECHS, availableTechs, ERAS, eraProgress, playerEra, eraTechs, techCost, techRequires } from "../src/shared/techs.js";
import { RESOURCES } from "../src/shared/resources.js";
import { TECHS as ALL_TECHS, HIDDEN_ERAS } from "../src/shared/techs.js";
import * as techRules from "../src/shared/techs.js";

// Dolda eror (Gustafs beslut 2026-12-23): inget efter tidiga antiken syns eller går att forska på
{
  const shown = ["stone", "ancient"].flatMap(e => techRules.eraTechs(e, 91)), wrong = [];
  if (HIDDEN_ERAS.some(e => techRules.eraTechs(e, 91).length)) wrong.push("dold era har teknologier");
  if (techRules.availableTechs(shown, 91).length || techRules.playerEra(shown, 91) !== "ancient") wrong.push("tidiga antiken ska vara sista eran");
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
// regelversion 25: 80 % av stenålderns teknologier (avrundat uppåt) krävs för antiken; version 24: 9 teknologier (Beridet bågskytte är antiken)
{ const stone = eraTechs("stone", 25), need = Math.ceil(stone.length * 0.8);
  if (playerEra(START_TECHS, 25) !== "stone" || eraProgress(START_TECHS, 25).stone.needed !== need || eraProgress(START_TECHS, 24).stone.total !== 9) bad++;
  if (playerEra(stone.slice(0, need), 25) !== "ancient" || playerEra(stone.slice(0, need - 1), 25) !== "stone") { bad++; console.log("fel era"); } }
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
  if (!researchOffer({ ...state, rulesVersion: 29 }, 0).includes("masonry")) { bad++; console.log("Stenhuggning saknas bland valen"); }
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

// Regelversion 95 (Gustafs beslut 2026-12-23): senare teknologier dyrare, de första i stenåldern som förut
{
  const same = ["woodworking", "hunting", "fishing", "flintknapping", "roadbuilding"];
  for (const t of Object.keys(TECHS).filter(t => ["stone", "ancient"].includes(TECHS[t].era) && (TECHS[t].fromRules ?? 1) <= 94)) {   // de som fanns före höjningen
    const [was, now] = [techCost(t, 94), techCost(t, 95)];
    if (same.includes(t) || t === "earlytools" ? now !== was : now < was * 1.3) { bad++; console.log("fel kostnad", t, was, now); }
    for (const r of techRequires(t, 95)) if (techCost(r, 95) > now) { bad++; console.log(`${t} är billigare än ${r}, som den kräver`); }
  }
  if (techCost("bronzeworking", 95) !== 80 || techCost("bronzeworking", 94) !== 36) { bad++; console.log("Bronssmide"); }
  if (bad) process.exit(1);
}
// Beridet bågskytte (Gustafs beslut 2026-12-14): antiken, kostar 44 från regelversion 25, 36 i äldre spel
{
  if (TECHS.horsearchery.era !== "ancient" || techCost("horsearchery", 25) !== 44 || techCost("horsearchery", 24) !== 36) { bad++; console.log("fel kostnad/era"); }
  if (bad) process.exit(1);
}

// Beridet bågskytte kräver också Pilbåge från regelversion 55 (Gustafs beslut 2026-12-19); äldre spel som förut
{
  const all = Object.keys(TECHS).filter(t => t !== "horsearchery"), without = all.filter(t => t !== "archery");
  const can = (known, rules) => availableTechs(known, rules).includes("horsearchery");
  // regelversion 103 (Gustafs beslut 2026-12-25): Beridet bågskytte kräver också Mönstring, och Pakter kräver Skrift
  const lacks = (t, r, rules) => availableTechs(Object.keys(TECHS).filter(x => x !== t && x !== r), rules).includes(t);
  if (!lacks("horsearchery", "muster", 102) || lacks("horsearchery", "muster", 103) || !lacks("horsearchery", null, 103)) { bad++; console.log("fel krav på Mönstring"); }
  if (!lacks("pacts", "writing", 102) || lacks("pacts", "writing", 103) || !lacks("pacts", null, 103)) { bad++; console.log("fel krav på Skrift"); }
  if (!can(without, 54) || can(without, 55) || !can(all, 55) || can(all.filter(t => t !== "horseriding"), 55)) { bad++; console.log("fel krav för Beridet bågskytte"); }
  if (bad) process.exit(1);
}

// Jordbruk kräver Jakt (regelversion 25)
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7500 });
  const offer = techs => researchOffer({ ...st, techs: [techs, techs] }, 0);
  if (offer(["earlytools"]).includes("agriculture") || !offer(["earlytools", "hunting"]).includes("agriculture")) { bad++; console.log("Jordbruk ska kräva Jakt"); }
  if (bad) process.exit(1);
}
// Regelversion 30 (Gustafs beslut 2026-12-15): ingen forskning i en senare era förrän man gått över till den (80 %)
{
  let bad = 0;
  const fail = m => { bad++; console.log("FEL:", m); };
  const stone = eraTechs("stone", 30), need = Math.ceil(stone.length * 0.8);
  const ancient = t => TECHS[t].era !== "stone";
  const few = ["earlytools", "woodworking"];
  if (availableTechs(few, 30).some(ancient)) fail("v30: antiken går att forska på i stenåldern");
  if (!availableTechs(few, 29).some(ancient)) fail("v29: antiken ska gå att forska på när som helst");
  // en stenålder med kraven i ordning: forska fram tills 80 %
  const known = ["earlytools"];
  while (known.length < need) { const next = availableTechs(known, 30).find(t => !ancient(t)); if (!next) break; known.push(next); }
  if (known.length < need) fail("kom inte till 80 % i stenåldern");
  if (playerEra(known, 30) !== "ancient") fail(`efter ${known.length} av ${stone.length}: era ${playerEra(known, 30)}`);
  if (!availableTechs(known, 30).some(ancient)) fail("v30: antiken ska gå efter 80 %");
  const st = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 31 }), rulesVersion: 30, currentSeat: 0 };
  try { setResearch({ ...st, techs: [few, few] }, 0, "masonry"); fail("servern ska neka Stenhuggning i stenåldern"); } catch { /* rätt */ }
  console.log(`eralås: bad ${bad}`);
  if (bad) process.exit(1);
}
// Regelversion 36 (Gustafs beslut 2026-12-15): i tidiga antiken går först bara Bronssmide; de andra kräver den
{
  let bad = 0;
  const fail = m => { bad++; console.log("FEL:", m); };
  const known = ["earlytools"];
  const need = Math.ceil(eraTechs("stone", 36).length * 0.8);
  while (known.length < need) { const n = availableTechs(known, 36).find(t => TECHS[t].era === "stone"); if (!n) break; known.push(n); }
  // 80 % av stenåldern men utan Bronssmide: fortfarande stenåldern (version 36); i version 35 redan antiken
  if (playerEra(known, 36) !== "stone") fail(`v36 utan Bronssmide: ${playerEra(known, 36)}`);
  if (playerEra(known, 35) !== "ancient") fail(`v35 vid 80 %: ${playerEra(known, 35)}`);
  if (playerEra([...known, "bronzeworking"], 36) !== "ancient") fail("v36 med Bronssmide ska vara tidiga antiken");
  const before = availableTechs(known.slice(0, -1), 36);
  if (before.includes("bronzeworking")) fail("Bronssmide före 80 %");
  const anc = rules => availableTechs(known, rules).filter(t => TECHS[t].era === "ancient");
  if (JSON.stringify(anc(36)) !== JSON.stringify(["bronzeworking"])) fail(`v36: valen i antiken ${anc(36)}`);
  if (anc(35).includes("bronzeworking") || !anc(35).length) fail(`v35: ${anc(35)}`);
  const after = availableTechs([...known, "bronzeworking"], 36).filter(t => TECHS[t].era === "ancient");
  if (!after.includes("masonry") || after.includes("bronzeworking")) fail(`v36 efter Bronssmide: ${after}`);
  if (!techRequires("sailing", 36).includes("bronzeworking") || techRequires("sailing", 35).includes("bronzeworking")) fail("Seglings krav");
  console.log(`bronssmide: bad ${bad}`);
  if (bad) process.exit(1);
}
// Regelversion 80 (Gustafs önskemål 2026-12-22): sena antiken börjar med Järnsmide, som går att forska på vid 80 % av tidiga antiken
{
  let bad = 0;
  const fail = m => { bad++; console.log("FEL:", m); };
  const stone = eraTechs("stone", 80), anc = eraTechs("ancient", 80), need = Math.ceil(anc.length * 0.8);
  if (!anc.includes("pacts") || eraTechs("ancient", 79).includes("pacts") || eraTechs("iron", 79).length) fail("Pakter och järnåldern bara från version 80");
  const order = ["bronzeworking", ...anc.filter(t => t !== "bronzeworking")];
  const few = [...stone, ...order.slice(0, need - 1)], enough = [...stone, ...order.slice(0, need)];
  if (availableTechs(few, 80).includes("ironworking")) fail("Järnsmide före 80 %");
  if (!availableTechs(enough, 80).includes("ironworking")) fail("Järnsmide efter 80 %");
  if (availableTechs([...stone, ...anc], 79).includes("ironworking")) fail("Järnsmide i version 79");
  if (playerEra(enough, 80) !== "ancient" || playerEra([...enough, "ironworking"], 80) !== "iron") fail("eran före och efter Järnsmide");
  if (availableTechs([...stone.slice(0, 3)], 80).includes("ironworking")) fail("Järnsmide i stenåldern");
  if (!availableTechs(["earlytools", "woodworking", ...stone.slice(1), "bronzeworking"], 80).includes("pacts")) fail("Pakter efter Bronssmide");
  if (eraTechs("ancient", 80).includes("muster") || !eraTechs("ancient", 81).includes("muster") || eraProgress([], 81).ancient.needed !== 5) fail("Mönstring bara från version 81");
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
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 12 }), rulesVersion: 36 };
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
// Regelversion 88 (Gustafs beslut 2026-12-22): medeltiden börjar med Riddarskap, som går att forska på när järnåldern är klar till 80 %
{
  const stone = eraTechs("stone", 88), anc = eraTechs("ancient", 88), iron = eraTechs("iron", 88), early = [...stone, ...anc, ...iron], wrong = [];
  if (eraTechs("medieval", 87).length || availableTechs(early, 87).length || playerEra(early, 87) !== "iron") wrong.push("medeltiden före version 88");
  if (playerEra(early, 88) !== "iron") wrong.push("inte i medeltiden före Riddarskap");
  if (availableTechs(early, 88).join() !== "chivalry") wrong.push("Riddarskap efter järnåldern");
  if (availableTechs([...stone, ...anc], 88).includes("chivalry")) wrong.push("Riddarskap före Järnsmide");
  if (playerEra([...early, "chivalry"], 88) !== "medieval") wrong.push("Riddarskap ska ge medeltiden");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`medeltiden: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
// Regelversion 89 (Gustafs önskemål 2026-12-22): Belägring i tidiga antiken kräver Stenhuggning
{
  const stone = eraTechs("stone", 89), wrong = [];
  if (eraTechs("ancient", 88).includes("siege") || !eraTechs("ancient", 89).includes("siege")) wrong.push("Belägring bara från version 89");
  if (availableTechs([...stone, "bronzeworking"], 89).includes("siege")) wrong.push("Belägring utan Stenhuggning");
  if (!availableTechs([...stone, "bronzeworking", "masonry"], 89).includes("siege")) wrong.push("Belägring med Stenhuggning");
  // Katapulter i järnåldern kräver Belägring, och Riddarskap kräver båda järnålderns teknologier
  const anc = eraTechs("ancient", 89), noSiege = [...stone, ...anc.filter(t => t !== "siege"), "ironworking"], iron = [...stone, ...anc, "ironworking"];
  if (eraTechs("iron", 88).includes("catapults")) wrong.push("Katapulter bara från version 89");
  if (availableTechs([...stone, ...anc], 89).includes("catapults")) wrong.push("Katapulter före Järnsmide");
  if (playerEra(noSiege, 89) !== "iron" || availableTechs(noSiege, 89).includes("catapults")) wrong.push("Katapulter utan Belägring");
  if (availableTechs(iron, 89).join() !== "catapults") wrong.push("bara Katapulter efter Järnsmide");
  if (availableTechs([...iron, "catapults"], 89).join() !== "chivalry") wrong.push("Riddarskap efter Katapulter");
  if (eraProgress([], 88).ancient.needed !== 5 || eraProgress([], 89).ancient.needed !== 6) wrong.push("kravet för Järnsmide");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`belägring: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
// Regelversion 90 (Gustafs beslut 2026-12-22): renässansen börjar med Krut, som kräver medeltiden (Riddarskap)
{
  const iron = ["stone", "ancient", "iron"].flatMap(e => eraTechs(e, 90)), medieval = [...iron, "chivalry"], wrong = [];
  if (eraTechs("renaissance", 89).length || availableTechs(medieval, 89).length) wrong.push("Krut bara från version 90");
  if (availableTechs(iron, 90).includes("gunpowder")) wrong.push("Krut före Riddarskap");
  if (playerEra(medieval, 90) !== "medieval" || availableTechs(medieval, 90).join() !== "gunpowder") wrong.push("Krut efter Riddarskap");
  if (playerEra([...medieval, "gunpowder"], 90) !== "renaissance") wrong.push("Krut ska ge renässansen");
  if (availableTechs([...medieval, "gunpowder"], 90).join() !== "cannons") wrong.push("Kanoner efter Krut");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`renässansen: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
// Regelversion 91 (Gustafs önskemål 2026-12-22): Trebuchet i medeltiden, och Krut kräver den också
{
  const medieval = [...["stone", "ancient", "iron"].flatMap(e => eraTechs(e, 91)), "chivalry"], wrong = [];
  if (eraTechs("medieval", 90).includes("trebuchet")) wrong.push("Trebuchet bara från version 91");
  if (availableTechs(medieval.slice(0, -1), 91).includes("trebuchet")) wrong.push("Trebuchet före Riddarskap");
  if (availableTechs(medieval, 91).join() !== "trebuchet") wrong.push("bara Trebuchet efter Riddarskap");
  if (availableTechs([...medieval, "trebuchet"], 91).join() !== "gunpowder") wrong.push("Krut efter Trebuchet");
  if (availableTechs(medieval.filter(t => t !== "catapults"), 91).includes("trebuchet") || !techRequires("trebuchet", 91).includes("catapults")) wrong.push("Trebuchet utan Katapulter");
  if (techRequires("cannons", 90).includes("trebuchet") || !techRequires("cannons", 91).includes("trebuchet") || !techRequires("cannons", 91).includes("gunpowder")) wrong.push("Kanoners krav");
  for (const w of wrong) console.log("FEL:", w);
  console.log(`trebuchet: bad ${wrong.length}`);
  if (wrong.length) process.exit(1);
}
