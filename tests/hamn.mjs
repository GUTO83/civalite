// Hamn (Gustafs beslut 2026-12-16): arbetaren bygger på kustvatten inom egen gräns med Segling; tar IMPROVE_ROUNDS rundor,
// arbetaren förbrukas; via egen hamn går stridande enheter ut på vattnet och i land utan regelversion 29:s straff
import { createGame, foundCity, startHarbor, harborProblem, destroyHarbor, destroyHarborProblem, endTurn, reachableTiles, cityTerritory, HARBOR_ROUNDS, harborShore, playerView, replayFor } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0;
const ok = (c, m) => { if (!c) { bad++; console.log("fel:", m); } };
for (let seed = 1; seed < 80 && cases < 4; seed++) {
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed }), rulesVersion: 37 };
  let st = foundCity(base, 0, base.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const g = gridOf(st.map), city = st.cities[0], T = st.map.terrain;
  const coast = cityTerritory(st.map, city).find(i => T[i] === "coast"
    && g.neighbors(i).some(({ j }) => j !== undefined && T[j] === "field" && !st.map.rivers?.[j]?.length && cityTerritory(st.map, city).includes(j)));
  if (coast === undefined) continue;
  cases++;
  const land = g.neighbors(coast).find(({ j }) => j !== undefined && T[j] === "field" && !st.map.rivers?.[j]?.length && cityTerritory(st.map, city).includes(j)).j;
  const techs = ["earlytools", "woodworking", "fishing", "canoebuilding", "archery", "bronzeworking", "sailing"];
  const worker = { id: 500, owner: 0, type: "worker", ...g.coord(coast), mp: 2, home: city.id };
  st = { ...st, techs: [techs, st.techs[1]], units: [...st.units, worker], currentSeat: 0 };
  ok(harborProblem(st, worker, ["earlytools"]) === "Kräver Segling", "utan Segling");
  ok(harborProblem(st, { ...worker, ...g.coord(land) }, techs) === "En hamn byggs på kustvatten", "på land");
  // aldrig på en sjö (eller ute till havs), bara på kustvatten (Gustafs beslut 2026-12-20)
  for (const t of ["lake", "water"]) ok(harborProblem({ ...st, map: { ...st.map, terrain: T.map((x, i) => (i === coast ? t : x)) } }, worker, techs) === "En hamn byggs på kustvatten", `hamn på ${t}`);
  ok(harborProblem(st, worker, techs) == null, `med Segling: ${harborProblem(st, worker, techs)}`);
  st = startHarbor(st, 0, 500).state;
  for (let k = 0; k < HARBOR_ROUNDS; k++) st = endTurn(endTurn({ ...st, currentSeat: 0 }, 0).state, 1).state;
  ok(st.harbors?.[coast], "hamnen står inte klar");
  ok(!st.units.some(u => u.id === 500), "arbetaren ska förbrukas");
  ok(playerView(st, 0).map.harbors?.[coast]?.owner === 0, "vyn ska visa hamnen med ägaren");
  // en krigare går ut via hamnen med poäng kvar, och i land från hamnen utan alla poäng
  const w = { id: 600, owner: 0, type: "warrior", ...g.coord(land), mp: 2, hp: 10 };
  const out = reachableTiles({ ...st, units: [w] }, w).get(coast);
  ok(out && !out.stop, "ut via hamnen ska inte förbruka allt");
  const inBoat = { ...w, ...g.coord(coast), mp: 1 };
  ok(reachableTiles({ ...st, units: [inBoat] }, inBoat).has(land), "i land från hamnen utan alla poäng");
  // förstöra hamnen (Gustafs önskemål 2026-12-16): en stridande figur på hamnens ruta; klar när ägarens nästa tur börjar
  const raider = { id: 700, owner: 1, type: "warrior", ...g.coord(coast), mp: 2, hp: 10 };
  const withRaider = { ...st, units: [...st.units, raider], currentSeat: 1 };
  ok(destroyHarborProblem(withRaider, raider) == null, `förstöra: ${destroyHarborProblem(withRaider, raider)}`);
  ok(destroyHarborProblem(withRaider, { ...raider, type: "worker" }) != null, "en arbetare ska inte kunna förstöra");
  let rz = destroyHarbor(withRaider, 1, 700).state;
  ok(rz.relations?.["0-1"] === "hostile" || rz.relations?.["0-1"] === "war", `relationen ${rz.relations?.["0-1"]}`);
  rz = endTurn(endTurn(rz, 1).state, 0).state;   // spelare 1:s nästa tur börjar
  ok(!rz.harbors?.[coast], "hamnen ska vara förstörd");
  // lämningen vet åt vilket håll hamnen stod, syns i vyn och försvinner när en ny hamn byggs (Gustafs önskemål 2026-12-20)
  ok(rz.wrecks?.[coast]?.harbor === harborShore(st, coast) && playerView(rz, 0).map.wrecks[coast]?.harbor != null, "ingen lämning efter hamnen");
  {
    const builder = { id: 800, owner: 0, type: "worker", ...g.coord(coast), mp: 2, work: { tile: coast, harbor: true, left: 1, city: city.id } };
    const again = endTurn({ ...rz, currentSeat: 1, units: [...rz.units.filter(u => u.id !== 700), builder] }, 1).state;
    ok(again.harbors?.[coast] && !again.wrecks?.[coast], "lämningen finns kvar efter en ny hamn");
  }
  // regelversion 72 (Gustafs önskemål 2026-12-21): en galär som byggs när hamnen förstörs avbryts när ägarens tur börjar, med en ruta
  for (const rulesVersion of [71, 72, 76]) {
    const building = { ...rz, rulesVersion, cities: rz.cities.map(c => (c.id === city.id ? { ...c, build: "galley", buildClaim: "wood", production: 12 } : c)) };
    const after = endTurn(building, 1), c2 = after.state.cities.find(c => c.id === city.id), note = replayFor([{ id: 1, seat: 1, type: "end_turn", payload: after.event.payload }], 0).find(e => e.type === "cancelled");
    if (rulesVersion === 76) ok(c2.build == null && c2.production === 0 && note?.lost, `v76: produktionen förlorad ${JSON.stringify([c2.production, note])}`);
    else if (rulesVersion === 72) ok(c2.build == null && !c2.buildClaim && c2.production > 12 && note?.why === "hamnen finns inte längre" && note.build === "galley", `v72: galären avbryts ${JSON.stringify([c2.build, note])}`);
    else ok(c2.build === "galley" && !note, "v71: galären väntar");
  }
  // regelversion 111 (Gustafs beslut 2026-12-25): även det sparade arbetet på skepp (v104) försvinner med hamnen, annat ligger kvar
  for (const rulesVersion of [110, 111]) for (const harbor of [false, true]) {
    const from = harbor ? { ...st, currentSeat: 1 } : rz;
    const after = endTurn({ ...from, rulesVersion, cities: from.cities.map(c => (c.id === city.id ? { ...c, build: "warrior", production: 1, saved: { galley: 6, worker: 3 } } : c)) }, 1);
    const c2 = after.state.cities.find(c => c.id === city.id), want = rulesVersion === 111 && !harbor ? { worker: 3 } : { galley: 6, worker: 3 };
    ok(JSON.stringify(c2.saved) === JSON.stringify(want) && c2.build === "warrior" && c2.production > 1, `v${rulesVersion}, hamn ${harbor}: sparat arbete ${JSON.stringify(c2.saved)}`);
  }
  { const withHarbor = endTurn({ ...st, currentSeat: 1, rulesVersion: 72, cities: st.cities.map(c => (c.id === city.id ? { ...c, build: "galley", production: 0 } : c)) }, 1).state;
    ok(withHarbor.cities.find(c => c.id === city.id).build === "galley", "v72: med hamn byggs galären vidare"); }
  const noHarbor = { ...st, harbors: {} };
  ok(!reachableTiles({ ...noHarbor, units: [inBoat] }, inBoat).has(land), "utan hamn: i land kräver alla poäng");
}
ok(cases >= 2, `för få fall (${cases})`);
console.log(`hamn: ${cases} fall, bad ${bad}`);
if (bad) process.exit(1);
