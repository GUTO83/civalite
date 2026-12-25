// Läkning (Gustafs beslut 2026-12-18): skepp läker +2 i en egen hamn, och alla enheter läker inom vänligt
// sinnades och allierades gränser som inom den egna.
import { createGame, endTurn, unitHp, fortifyProblem, replayFor } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const st0 = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 5300 });
const grid = gridOf(st0.map), T = st0.map.terrain;
const land = T.findIndex(t => t === "field"), center = T.findIndex((t, i) => t === "field" && i !== land);
const sea = T.findIndex(t => t === "coast");   // på öppet hav tar galären skada
// en enhet med 4 i hälsa på rutan; boningen (ägaren owner) har rutan inom gränsen
const healed = ({ type, tile, owner, rel = "neutral", harbor = false, fortify = false, acted = false }) => {
  const st = { ...st0, currentSeat: 0, relations: { "0-1": rel },
    cities: [{ id: 9, owner, name: "X", ...grid.coord(center), size: 1, territory: [center, tile] }],
    ...(harbor ? { harbors: { [tile]: { city: 9 } } } : {}),
    units: [{ id: 1, owner: 0, type, ...grid.coord(tile), mp: 1, hp: 4, ...(fortify ? { fortify: "done" } : {}), ...(acted ? { acted } : {}) }] };
  return unitHp(endTurn(st, 0).state.units.find(u => u.id === 1)) - 4;
};
const galley = { type: "galley", tile: sea }, warrior = { type: "warrior", tile: land };
ok(healed({ ...galley, owner: 0, harbor: true }) === 2, "galär i egen hamn +2");
ok(healed({ ...galley, owner: 0 }) === 1, "galär inom egen gräns +1");
ok(healed({ ...galley, owner: 0, harbor: true, acted: true }) === 0, "galär som agerat läker inte");
for (const rel of ["war", "hostile", "neutral", "friendly", "allied"]) {
  const good = rel === "friendly" || rel === "allied" ? 1 : 0;
  ok(healed({ ...warrior, owner: 1, rel }) === good, `krigare inom gränsen, ${rel}`);
    ok(healed({ ...galley, owner: 1, rel, harbor: true }) === good, `galär i den andras hamn, ${rel}`);
}
// (Gustafs beslut 2026-12-19): ingen läkning inom en fientlig gräns, inte heller förskansad; neutral bara förskansad
for (const [rel, want] of [["war", 0], ["hostile", 0], ["neutral", 1], ["friendly", 2], ["allied", 2]]) {
  ok(healed({ ...warrior, owner: 1, rel, fortify: true }) === want, `förskansad krigare, ${rel}`);
}
ok(healed({ ...warrior, owner: 0, rel: "war", fortify: true }) === 2, "hemma under krig");
// (Gustafs beslut 2026-12-22): en landenhet ombord på ett skepp läker inte, inte heller i egen hamn; skeppet gör det
const aboard = harbor => {
  const st = { ...st0, currentSeat: 0, cities: [{ id: 9, owner: 0, name: "X", ...grid.coord(center), size: 1, territory: [center, sea] }],
    ...(harbor ? { harbors: { [sea]: { city: 9 } } } : {}),
    units: [{ id: 1, owner: 0, type: "galley", ...grid.coord(sea), mp: 1, hp: 4 }, { id: 2, owner: 0, type: "warrior", aboard: 1, ...grid.coord(sea), mp: 1, hp: 4 }] };
  const after = endTurn(st, 0).state.units;
  return [1, 2].map(id => unitHp(after.find(u => u.id === id)) - 4).join();
};
ok(aboard(false) === "1,0" && aboard(true) === "2,0", `ombord: ${aboard(false)} ${aboard(true)}`);
ok(healed({ ...warrior, owner: 0 }) === 1, "på land");
// (Gustafs beslut 2026-12-22): en landenhet i kanot eller eka läker inte, inte ens i egen hamn; och kan inte förskansa sig
const canoe = { type: "warrior", tile: sea, owner: 0 };
ok(healed({ ...canoe }) === 0 && healed({ ...canoe, harbor: true }) === 0, "i kanot");
ok(healed({ ...warrior, owner: 0 }) === 1 && healed({ ...galley, owner: 0, harbor: true }) === 2, "på land och skepp");
ok(/till havs/.test(fortifyProblem({ id: 1, owner: 0, type: "warrior", ...grid.coord(sea), mp: 2, hp: 4 }, { ...st0, units: [] }) ?? ""), "förskansning i kanot");
// (Gustafs beslut 2026-12-25): öknen tar 1 när turen avslutas; ingen läkning där, utom förskansad inom gränsen (+1)
{
  const T2 = [...T]; T2[land] = "desert";
  const end = ({ owner = null, rel = "neutral", own = false, hp = 4, ...u } = {}) => {
    const st = { ...st0, map: { ...st0.map, terrain: T2 }, currentSeat: 0, relations: { "0-1": rel },
      cities: [{ id: 9, owner: owner ?? 0, name: "X", ...grid.coord(own ? land : center), size: 1, territory: owner == null ? [center] : [center, land] }],
      units: [{ id: 1, owner: 0, type: "warrior", ...grid.coord(land), mp: 1, hp, ...u }, { id: 2, owner: 1, type: "warrior", ...grid.coord(land), mp: 1, hp: 5 }] };
    return endTurn(st, 0);
  };
  const hp = (...a) => { const u = end(...a).state.units.find(u => u.id === 1); return u ? unitHp(u) : 0; };
  ok(hp() === 3, "öken: -1");
  ok(hp({ acted: true }) === 3, "öken: även den som har agerat");
  ok(hp({ hp: 10 }) === 9, "öken: från full hälsa");
  ok(hp({ fortify: "done" }) === 3, "öken: förskansad utanför gränsen läker inte");
  ok(hp({ owner: 0 }) === 3, "öken: inom gränsen utan förskansning");
  ok(hp({ owner: 0, fortify: "done" }) === 5, "öken: förskansad inom gränsen +1 i stället för +2");
  ok(hp({ owner: 0, fortify: "done", hp: 10 }) === 10, "öken: förskansad inom gränsen med full hälsa");
  ok(hp({ owner: 1, rel: "war", fortify: "done" }) === 3, "öken: inom en fiendes gräns");
  ok(hp({ owner: 0, own: true }) === 6, "öken: i en egen boning som förut");
  const worker = end({ type: "worker", hp: null });
  ok(worker.state.units.find(u => u.id === 1)?.hp == null && !worker.event.payload.desert, `öken: arbetaren har ingen hälsa (${JSON.stringify(worker.state.units)})`);
  const dead = end({ hp: 1 });
  ok(!dead.state.units.some(u => u.id === 1) && dead.state.units.find(u => u.id === 2).hp === 5, "öken: dör vid 0, den andres enhet rörs inte");
  const events = [{ id: 7, ...dead.event }];
  const seen = replayFor(events, 0).filter(e => e.type === "desert");
  ok(seen.length === 1 && seen[0].hp === 0 && seen[0].unit.id === 1 && !replayFor(events, 1).some(e => e.type === "desert"), "öken: bara ägaren ser det i uppspelningen");
}
// (Gustafs beslut 2026-12-25): havet gör samma sak med galären; inte kustvatten, sjö eller en egen hamn, och lasten går under med den
{
  const end = (terrain, { hp = 4, mine = false, harbor = false, aboard = false, ...u } = {}) => {
    const T3 = [...T]; T3[sea] = terrain;
    const st = { ...st0, map: { ...st0.map, terrain: T3 }, currentSeat: 0,
      cities: [{ id: 9, owner: 0, name: "X", ...grid.coord(center), size: 1, territory: mine ? [center, sea] : [center] }],
      ...(harbor ? { harbors: { [sea]: { city: 9 } } } : {}),
      units: [{ id: 1, owner: 0, type: "galley", ...grid.coord(sea), mp: 1, hp, ...u }, ...(aboard ? [{ id: 3, owner: 0, type: "settler", ...grid.coord(sea), mp: 1, aboard: 1 }] : [])] };
    return endTurn(st, 0);
  };
  const hp = (...a) => { const u = end(...a).state.units.find(u => u.id === 1); return u ? unitHp(u) : 0; };
  ok(hp("water") === 3, "hav: -1");
  ok(hp("coast") === 4 && hp("lake") === 4, "hav: inte kustvatten eller sjö");
  ok(hp("water", { fortify: "done" }) === 3, "hav: vilande utanför gränsen läker inte");
  ok(hp("water", { mine: true }) === 3 && hp("water", { mine: true, fortify: "done" }) === 5, "hav: inom gränsen, vilande +1");
  ok(hp("water", { mine: true, harbor: true }) === 6, "hav: egen hamn som förut");
  const kept = end("water", { aboard: true });
  ok(kept.state.units.length === 2 && kept.event.payload.desert.length === 1, "hav: lasten rörs inte");
  const sunk = end("water", { hp: 1, aboard: true });
  ok(sunk.state.units.length === 0, "hav: sjunker med lasten");
  const seen = replayFor([{ id: 8, ...sunk.event }], 0).filter(e => e.type === "desert");
  ok(seen.length === 1 && seen[0].sea && seen[0].cargo[0] === "settler", "hav: i uppspelningen med lasten");
}
console.log(`läkning: ${checks} kontroller, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
