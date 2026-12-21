// Kontrollzon (Gustafs önskemål 2026-12-11, regelversion 8): vid Fientlig eller Krig tar ett steg från en zonruta (med eller
// intill den andras stridande figur) till en annan zonruta all förflyttning; in i zonen utifrån kostar som vanligt. Figuren
// kommer inte förbi. Vid Neutral och i äldre versioner inte.
import { reachableTiles, applyMove } from "../src/shared/game.js";
import { attackProblem } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0;
const ok = (c, why) => { if (!c) { bad++; console.log("FEL:", why); } };
// en smal remsa (3 rader): zonen runt figuren i mitten täcker hela bredden, så att man inte kan gå runt
const field = { width: 12, height: 3, wrapX: false, terrain: Array(36).fill("field"), rivers: {} };
const grid = gridOf(field);
const foeTile = grid.index(5, 1), zone = new Set([foeTile, ...grid.neighbors(foeTile).map(n => n.j).filter(j => j !== undefined)]);
// (koordinaterna är axiella; zonen är (5,1) och dess grannar (6,1) (6,0) (5,0) (4,1) (4,2) (5,2))
const edge = grid.index(5, 0);    // zonruta som nås utifrån, från (4, 0)
const inner = grid.index(6, 0);   // zonruta på andra sidan: från väster bara via andra zonrutor
for (const [relation, version, zocOn] of [["war", 8, true], ["hostile", 8, true], ["neutral", 8, false], ["war", 7, false]]) {
  cases++;
  const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(grid.index(1, 1)), mp: 8 };
  const foe = { id: 2, owner: 1, type: "warrior", ...grid.coord(foeTile) };
  const st = { map: field, units: [me, foe], cities: [], relations: { "0-1": relation }, rulesVersion: version, settings: { players: 2 } };
  const reach = reachableTiles(st, me);
  ok(zone.has(edge) && inner !== undefined, "testkartan");
  ok(reach.get(edge)?.left > 0, `${relation} v${version}: in i zonen utifrån tog all förflyttning`);
  ok(zocOn ? !reach.has(grid.index(8, 1)) : reach.has(grid.index(8, 1)), `${relation} v${version}: förbi figuren`);
  // från zonrutan till en zonruta som bara nås inifrån zonen (dit man kan gå runt kostar det som vanligt)
  const fromEdge = { ...me, ...grid.coord(edge) };
  const st2 = { ...st, units: [fromEdge, foe] };
  const step = reachableTiles(st2, fromEdge).get(inner);
  ok(zocOn ? !step || step.left === 0 : step?.left > 0, `${relation} v${version}: steg inom zonen (${step?.left})`);
  if (zocOn && step) {
    const { q, r } = grid.coord(inner);
    const moved = applyMove({ ...st2, currentSeat: 0, explored: [[], []], met: [[1], [0]] }, 0, 1, q, r).state.units.find(u => u.id === 1);
    ok(moved.mp === 0 && moved.riverStep, "efter steget inom zonen: förflyttning eller extrasteg kvar");
  }
}
// en arbetare (civil) har ingen zon
{
  const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(grid.index(1, 1)), mp: 8 };
  const w = { id: 3, owner: 1, type: "worker", ...grid.coord(foeTile) };
  const st = { map: field, units: [me, w], cities: [], relations: { "0-1": "war" }, rulesVersion: 8, settings: { players: 2 } };
  ok(reachableTiles(st, me).has(grid.index(8, 1)), "en arbetare har en kontrollzon");
}
// regelversion 12: vid Neutral gäller zonen redan i draget in i den andras gräns (där blir det krig), men inte med fri passage
// och inte utanför gränsen
{
  const me = { id: 1, owner: 0, type: "warrior", ...grid.coord(grid.index(1, 1)), mp: 8 };
  const foe = { id: 2, owner: 1, type: "warrior", ...grid.coord(foeTile) };
  const city = { id: 9, owner: 1, name: "X", ...grid.coord(grid.index(9, 1)), territory: [...zone, grid.index(9, 1)] };
  const st = { map: field, units: [me, foe], cities: [city], relations: {}, settings: { players: 2 } };
  ok(!reachableTiles({ ...st, rulesVersion: 12 }, me).has(grid.index(8, 1)), "v12: zonen gäller i draget in i gränsen");
  ok(reachableTiles({ ...st, rulesVersion: 13 }, me).has(grid.index(8, 1)), "v13: bara vid Fientlig/Krig");
  ok(reachableTiles({ ...st, rulesVersion: 11 }, me).has(grid.index(8, 1)), "v11: zonen gällde först nästa drag");
  ok(reachableTiles({ ...st, rulesVersion: 12, passage: { "0>1": true } }, me).has(grid.index(8, 1)), "v12 med fri passage: ingen zon");
  ok(reachableTiles({ ...st, rulesVersion: 12, cities: [{ ...city, territory: [grid.index(9, 1)] }] }, me).has(grid.index(8, 1)), "v12 utanför gränsen: ingen zon");
  cases++;
}
// regelversion 13: från zonen till zonen går inte alls, men figuren kan anfallas om förflyttningen räcker
{
  const foe = { id: 2, owner: 1, type: "warrior", ...grid.coord(foeTile), hp: 10 };
  const st = { map: field, cities: [], relations: { "0-1": "war" }, settings: { players: 2 } };
  const fromEdge = { id: 1, owner: 0, type: "warrior", ...grid.coord(edge), mp: 2, hp: 10 };
  const w = { ...st, units: [fromEdge, foe] };
  ok(!reachableTiles({ ...w, rulesVersion: 13 }, fromEdge).has(inner), "v13: steg inom zonen gick");
  ok(reachableTiles({ ...w, rulesVersion: 12 }, fromEdge).get(inner)?.left === 0, "v12: steget inom zonen tar all förflyttning");
  ok(reachableTiles({ ...w, rulesVersion: 13 }, fromEdge).get(grid.index(4, 0))?.left > 0, "v13: ut ur zonen går");
  ok(attackProblem({ ...w, rulesVersion: 13 }, fromEdge, foe.q, foe.r) === null, "v13: anfall från zonen gick inte");
  ok(attackProblem({ ...w, rulesVersion: 13 }, { ...fromEdge, mp: 0 }, foe.q, foe.r) !== null, "v13: anfall utan förflyttning");
  // version 16: steget inom zonen går men tar all förflyttning; in i zonen utifrån likaså; ut ur zonen som vanligt
  ok(reachableTiles({ ...w, rulesVersion: 16 }, fromEdge).get(inner)?.left === 0, "v16: ett steg inom zonen, sedan inget mer");
  ok(reachableTiles({ ...w, rulesVersion: 16 }, fromEdge).get(grid.index(4, 0))?.left > 0, "v16: ut ur zonen går");
  ok(attackProblem({ ...w, rulesVersion: 16 }, fromEdge, foe.q, foe.r) === null, "v16: anfall från zonen");
  const outside = { ...fromEdge, ...grid.coord(grid.index(3, 0)) };
  const r16 = reachableTiles({ ...st, units: [outside, foe], rulesVersion: 16 }, outside);
  ok(r16.get(edge)?.left === 0 && ![...r16.values()].some(t => t.path.length > 1 && t.path.slice(0, -1).some(([q, r]) => grid.index(q, r) === edge)), "v16: in i zonen utifrån tar all förflyttning");
  // version 23 (Gustafs önskemål 2026-12-13): in i zonen utifrån kostar som vanligt och man kan anfalla, men inte gå vidare i zonen
  const near = { ...outside, ...grid.coord(grid.index(4, 0)) };   // bredvid zonen, utanför den
  const r23 = reachableTiles({ ...st, units: [near, foe], rulesVersion: 23 }, near);
  ok(r23.get(edge)?.left > 0, "v23: in i zonen utifrån ska inte ta all förflyttning");
  ok(!r23.has(inner), "v23: vidare till en annan zonruta samma tur");
  const atEdge = { ...outside, ...grid.coord(edge), mp: 1 };   // gått in i zonen, förflyttning kvar
  ok(attackProblem({ ...st, units: [atEdge, foe], rulesVersion: 23 }, atEdge, foe.q, foe.r) === null, "v23: anfall efter att ha gått in i zonen");
  ok(!reachableTiles({ ...st, units: [atEdge, foe], rulesVersion: 23 }, atEdge).has(inner), "v23: zon till zon efter att ha gått");
  const r23s = reachableTiles({ ...w, rulesVersion: 23 }, fromEdge);   // står i zonen från turens början
  ok(r23s.get(inner)?.left === 0, "v23: ett steg inom zonen från turens början, sedan inget mer");
  // en annan fiendefigur vars zon täcker båda rutorna stoppar inte anfallet
  const foe2 = { id: 3, owner: 1, type: "warrior", ...grid.coord(inner), hp: 10 };
  ok(attackProblem({ ...st, units: [fromEdge, foe, foe2], rulesVersion: 13 }, fromEdge, foe.q, foe.r) === null, "v13: anfall i två figurers zon gick inte");
  cases++;
}
// regelversion 74 (Gustafs beslut 2026-12-21): skepp och landenheter påverkas inte av varandras zon. En havsremsa: skeppen går på kustvatten,
// landenheterna i kanot (Kanotbygge). Zonen märks på att rutan bakom (6,0) inte nås via zonen.
{
  const sea = { ...field, terrain: Array(36).fill("coast") };
  const techs = [["canoebuilding", "sailing"], ["canoebuilding", "sailing"]];
  for (const [mine, theirs] of [["galley", "warrior"], ["warrior", "galley"], ["galley", "galley"], ["warrior", "warrior"]]) for (const version of [73, 74]) {
    cases++;
    const me = { id: 1, owner: 0, type: mine, ...grid.coord(edge), mp: 8 }, foe = { id: 2, owner: 1, type: theirs, ...grid.coord(foeTile) };
    const st = { map: sea, units: [me, foe], cities: [], techs, relations: { "0-1": "war" }, rulesVersion: version, settings: { players: 2 } };
    const step = reachableTiles(st, me).get(inner), free = version >= 74 && mine !== theirs;
    ok(free ? step && step.left > 0 && !step.zoc : !step || step.left === 0 || step.zoc, `v${version} ${mine} mot ${theirs}: ${JSON.stringify(step && { left: step.left, zoc: step.zoc })}`);
  }
}
console.log(`kontrollzon: ${cases} fall, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
