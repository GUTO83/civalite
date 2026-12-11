// Kontrollzon (Gustafs önskemål 2026-12-11, regelversion 8): vid Fientlig eller Krig tar ett steg in på en ruta med eller
// intill den andras stridande figur all förflyttning; figuren kommer inte förbi. Vid Neutral och i äldre versioner inte.
import { createGame, reachableTiles, applyMove } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0;
const ok = (c, why) => { if (!c) { bad++; console.log("FEL:", why); } };
// en smal remsa (3 rader): zonen runt figuren i mitten täcker hela bredden, så att man inte kan gå runt
const field = { width: 12, height: 3, wrapX: false, terrain: Array(36).fill("field"), rivers: {} };
const grid = gridOf(field);
for (const [relation, version, zocOn] of [["war", 8, true], ["hostile", 8, true], ["neutral", 8, false], ["war", 7, false]]) {
  cases++;
  const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(grid.index(1, 1)), mp: 8 };
  const foe = { id: 2, owner: 1, type: "warrior", ...grid.coord(grid.index(5, 1)) };
  const st = { map: field, units: [me, foe], cities: [], relations: { "0-1": relation }, rulesVersion: version, settings: { players: 2 } };
  const reach = reachableTiles(st, me);
  const near = grid.neighbors(grid.index(5, 1)).map(n => n.j).filter(j => j !== undefined);
  const entered = near.filter(j => reach.has(j));
  ok(entered.length > 0, `${relation} v${version}: kom inte fram till zonen`);
  const allZero = entered.every(j => reach.get(j).left === 0);
  ok(zocOn ? allZero : !allZero, `${relation} v${version}: fel förflyttning kvar i zonen`);
  // förbi figuren: rutan på andra sidan (8, 1) går inte att nå om zonen gäller (8 poäng räcker annars)
  ok(zocOn ? !reach.has(grid.index(8, 1)) : reach.has(grid.index(8, 1)), `${relation} v${version}: kom förbi figuren`);
  if (zocOn) {   // efter steget in i zonen: inga poäng och inget extrasteg
    const j = entered[0], { q, r } = grid.coord(j);
    const moved = applyMove({ ...st, currentSeat: 0, explored: [[], []], met: [[1], [0]] }, 0, 1, q, r).state.units.find(u => u.id === 1);
    ok(moved.mp === 0 && moved.riverStep, "efter zonen: förflyttning eller extrasteg kvar");
  }
}
// en arbetare (civil) har ingen zon
{
  const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(grid.index(1, 1)), mp: 8 };
  const w = { id: 3, owner: 1, type: "worker", ...grid.coord(grid.index(5, 1)) };
  const st = { map: field, units: [me, w], cities: [], relations: { "0-1": "war" }, rulesVersion: 8, settings: { players: 2 } };
  ok(reachableTiles(st, me).has(grid.index(8, 1)), "en arbetare har en kontrollzon");
}
console.log(`kontrollzon: ${cases} fall, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
