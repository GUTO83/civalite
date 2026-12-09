// Förstöra förädlingar (Gustafs beslut 2026-12-05): en stridande figur på en annan spelares förädlade ruta
// kan förstöra förädlingen. Inom ägarens gräns → krig, annars fientlig (blir aldrig bättre). Tar en hel runda
// (Gustafs önskemål 2026-12-07): klart när spelarens nästa tur börjar; anfalls figuren innan dess avbryts det.
import { applyAttack } from "../src/shared/combat.js";
import { createGame, endTurn, pillage, pillageProblem, pillageRelationRisks, relationBetween, cityTerritory, playerView, replayFor,
  cityResourceBalance, improveProblem } from "../src/shared/game.js";
import { START_TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";

let cases = 0, checks = 0, bad = 0, attacks = 0, stopped = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
for (let g = 0; g < 40 && cases < 15; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5200 + g });
  const grid = gridOf(base.map);
  const land = [...Array(grid.count).keys()].filter(i => base.map.terrain[i] === "field");
  const c = land[0];
  const city = { id: 1, owner: 1, name: "B", ...grid.coord(c), size: 1 };
  const terr = new Set(cityTerritory(base.map, city));
  const inT = land.find(i => terr.has(i) && i !== c);
  const outT = land.find(i => !terr.has(i) && grid.neighbors(i).some(({ j }) => terr.has(j)));
  if (inT === undefined || outT === undefined) continue;
  cases++;
  const res = { ...(base.map.resources ?? {}), [inT]: "wheat", [outT]: "wheat" };
  const st = { ...base, map: { ...base.map, resources: res }, cities: [city], currentSeat: 0, relations: {}, met: [[], []],
    improvements: { [inT]: "wheat", [outT]: "wheat" }, improvedFor: { [inT]: 1, [outT]: 1 },
    techs: [[...START_TECHS, "agriculture"], [...START_TECHS, "agriculture"]] };   // vete syns med Jordbruk
  const at = i => ({ id: 9, owner: 0, type: "warrior", ...grid.coord(i), mp: 2, hp: 10 });
  const worker = i => ({ ...at(i), type: "worker" });
  ok(pillageProblem({ ...st, units: [worker(outT)] }, worker(outT)) != null, "arbetare kan inte förstöra");
  ok(pillageProblem(st, { ...at(outT), mp: 0 }) != null, "kräver förflyttning kvar");
  ok(pillageProblem(st, { ...at(outT), owner: 1 }) != null, "inte egna förädlingar");
  // utanför gränsen: fientlig
  const s1 = { ...st, units: [at(outT)] };
  ok(pillageRelationRisks(s1, at(outT), () => "neutral")[0]?.to === "hostile", "varning: fientlighet");
  const p0 = pillage(s1, 0, 9);
  ok(p0.state.improvements[outT] === "wheat" && p0.state.units[0].raze?.tile === outT, "står kvar medan figuren bränner");
  ok(relationBetween(p0.state, 0, 1) === "hostile", "utanför gränsen: fientlig (redan när det börjar)");
  ok(p0.state.units[0].mp === 0, "tar figurens tur");
  ok(replayFor([{ id: 4, ...p0.event }], 1).some(e => e.type === "razing" && e.resource === "wheat"), "ägaren får veta att det brinner");
  ok(playerView({ ...p0.state, explored: [[], [...Array(grid.count).keys()]] }, 1).units.find(u => u.id === 9)?.razing === true || !playerView(p0.state, 1).units.some(u => u.id === 9), "andra ser facklan");
  expectError(() => pillage({ ...p0.state, units: [{ ...p0.state.units[0], mp: 2 }] }, 0, 9), "bränner redan");
  const e1 = endTurn(p0.state, 0), e2 = endTurn(e1.state, 1);
  const p1 = { state: e2.state };
  ok(!p1.state.improvements[outT] && p1.state.improvedFor[outT] == null, "förädlingen borta efter en runda");
  ok(!p1.state.units.find(u => u.id === 9)?.raze, "figuren bränner inte längre");
  ok(cityResourceBalance(p1.state, city, [...START_TECHS, "agriculture"]).wheat?.total === 1, "ägarens boning förlorar resursen");
  // det blev klart när ägaren (spelare 1) avslutade sin tur: ägaren får veta det av sitt eget turslut
  ok(replayFor([{ id: 5, seat: 1, ...e2.event }], 1).some(e => e.type === "pillaged" && e.resource === "wheat" && e.seat === 0), "ägaren får veta");
  ok(!replayFor([{ id: 5, seat: 1, ...e2.event }], 0).some(e => e.type === "pillaged"), "bara ägaren");
  expectError(() => pillage(p1.state, 0, 9), "inget kvar att förstöra");
  // anfalls figuren innan spelarens nästa tur avbryts förstörelsen
  const nb = grid.neighbors(outT).map(({ j }) => j).find(j => j !== undefined && base.map.terrain[j] === "field" && j !== c);
  if (nb !== undefined) {
    const foe = { id: 12, owner: 1, type: "warrior", ...grid.coord(nb), mp: 2, hp: 10 };
    const hit = applyAttack({ ...e1.state, units: [...e1.state.units, foe] }, 1, 12, p0.state.units[0].q, p0.state.units[0].r);
    const me = hit.state.units.find(u => u.id === 9);
    attacks++; if (me) stopped++;
    ok(!me || !me.raze, "anfallen: förstörelsen avbryts");
    ok(!me || hit.event.payload.razeStopped === true, "anfallet säger att det avbröts");
    ok(endTurn(hit.state, 1).state.improvements[outT] === "wheat", "utvinningen står kvar");
  }
  // ruiner, resursen kvar och kan förädlas igen (Gustafs beslut 2026-12-05)
  ok(p1.state.pillaged?.[outT] === 1 && p1.state.map.resources[outT] === "wheat", "ruiner, resursen kvar på rutan");
  ok(playerView({ ...p1.state, explored: [[...Array(grid.count).keys()], []] }, 0).map.pillaged?.[outT] === 1, "ruinerna syns");
  const w2 = { id: 11, owner: 1, type: "worker", ...grid.coord(outT), mp: 2, home: 1 };
  ok(improveProblem({ ...p1.state, units: [w2] }, w2, "wheat", [...START_TECHS, "agriculture"]) == null, "kan förädlas igen");
  // inom gränsen: krig; redan krig: oförändrat och ingen varning
  const s2 = { ...st, units: [at(inT)] };
  ok(relationBetween(pillage(s2, 0, 9).state, 0, 1) === "war", "inom gränsen: krig");
  ok(pillageRelationRisks(s2, at(inT), () => "war").length === 0, "ingen varning vid krig");
  ok(relationBetween(pillage({ ...s1, relations: { "0-1": "war" } }, 0, 9).state, 0, 1) === "war", "krig förblir krig");
  // vyn visar vems förädlingen är för andra (även utanför gränsen)
  ok(playerView({ ...s1, explored: [[...Array(grid.count).keys()], []] }, 0).map.improvementOwners?.[outT] === 1, "vyn: ägaren syns");
  expectError(() => pillage({ ...s1, currentSeat: 1 }, 0, 9), "inte ens tur");
  // regelversion 1 (spel skapade före v0.255): förstörelsen sker direkt, som förut (Gustafs beslut 2026-12-09)
  const v1 = pillage({ ...s1, rulesVersion: 1 }, 0, 9);
  ok(!v1.state.improvements[outT] && v1.state.pillaged?.[outT] === 1 && !v1.state.units[0].raze, "version 1: borta direkt");
  ok(v1.event.type === "pillage" && relationBetween(v1.state, 0, 1) === "hostile", "version 1: gammal händelse och fientlig");
  ok(replayFor([{ id: 6, ...v1.event }], 1).some(e => e.type === "pillaged"), "version 1: ägaren får veta");
}
console.log(`förstöra: ${cases} fall, ${checks} kontroller (anfall ${attacks}, avbrutna ${stopped}), bad ${bad}`);
if (stopped < 3) { bad++; console.log("för få avbrutna förstörelser"); }
if (cases < 5) { bad++; console.log("för få fall"); }
process.exitCode = bad ? 1 : 0;
