// Regelversion 112 (Gustafs beslut 2026-12-25): utrustning, broar och fästningar tar resursen från boningen på platsen eller en boning med
// förbindelse dit; en enhet utrustas inom vilken egen gräns som helst. Version 111: bara från hemboningen, och utrustas bara inom dess gräns.
import { createGame, foundCity, endTurn, playerView, equipUnit, equipProblem, startFort, fortProblem, startRoad, roadProblem, resourceSource, cityResourceBalance, cityClaims,
  revokeClaim, FORT_ROUNDS, GEAR_LOSS_ROUNDS } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
const fails = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
// tre boningar på rad, väg mellan de två första; den första har 2 trä och 1 koppar
let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
for (const s of [0, 1]) st = foundCity({ ...st, currentSeat: s }, s, st.units.find(u => u.owner === s && u.type === "settler").id).state;
const grid = gridOf(st.map), step = (i, d) => grid.neighbors(i).find(x => x.d === d)?.j;
const line = (from, n) => { const out = [from]; while (out.length < n) out.push(step(out.at(-1), 0)); return out; };
const start = [...Array(grid.count).keys()].find(i => { try { return line(i, 9).every(j => grid.edgeDist(j) > 2); } catch { return false; } });
const path = line(start, 9), side = grid.neighbors(path[0]).filter(x => x.j !== path[1]).map(x => x.j);
const proto = st.cities.find(c => c.owner === 0), enemy = st.cities.find(c => c.owner === 1);
const city = (id, i, more = {}) => ({ ...proto, id, name: `B${id}`, ...grid.coord(i), capital: false, size: 2, store: 20, territory: [i], ...more });
const T = ["earlytools", "woodworking", "roadbuilding", "bridgebuilding", "bronzeworking"];
const by2 = grid.neighbors(path[4]).map(x => x.j).find(j => !path.includes(j));   // inom B2:s gräns, bredvid vägen
const unit = (id, type, i, home) => ({ id, owner: 0, type, ...grid.coord(i), mp: 2, home, ...(type === "warrior" ? { hp: 10 } : {}) });
const game = (rulesVersion, units, more = {}) => ({ ...st, rulesVersion, currentSeat: 0, amountSalt: null, units: [...st.units.filter(u => u.owner === 1), ...units],
  map: { ...st.map, terrain: st.map.terrain.map((_, i) => (side.slice(0, 2).includes(i) ? "forest" : "field")), rivers: {}, resources: { [side[2]]: "copper" } },
  roads: Object.fromEntries(path.slice(1, 4).map(i => [i, 1])), improvements: { [side[0]]: "wood", [side[1]]: "wood", [side[2]]: "copper" }, improvedFor: {},
  techs: [T, T], cities: [city(1, path[0], { capital: true, territory: [path[0], ...side.slice(0, 3)] }), city(2, path[4], { territory: [path[4], by2] }), city(3, path[8]), enemy], ...more });
const at = (s, id) => s.cities.find(c => c.id === id), used = (s, id, r) => cityResourceBalance(s, at(s, id), T)[r]?.used ?? 0, u = (s, id) => s.units.find(x => x.id === id);
const round = s => endTurn(endTurn(s, 0).state, 1).state;

// utrustning: krigaren hör till B3 (utan förbindelse) och står inom B2:s gräns
{
  const w = unit(900, "warrior", by2, 3);
  let g = game(112, [w, unit(901, "warrior", path[4], 2)]);
  ok(equipProblem(g, w, "copper", T) == null && resourceSource(g, w, "copper", T).city?.id === 1, "koppar från B1 via vägen");
  g = equipUnit(g, 0, 900, "copper").state;
  ok(u(g, 900).gear.copper.city === 1 && u(g, 900).home === 3, "kopparn hör till B1, hemboningen är kvar");
  ok(used(g, 1, "copper") === 1 && used(g, 2, "copper") === 0, "i anspråk i B1");
  ok(/koppar i B2 eller en boning med förbindelse/.test(fails(() => equipUnit(g, 0, 901, "copper"))), "kopparn räcker till en");
  g = round({ ...g, roads: {} });
  ok(u(g, 900).gear.copper.ready && u(g, 900).gear.copper.city === 1, "bryts förbindelsen behålls utrustningen");
  g = revokeClaim(g, 0, 1, { kind: "gear", unitId: 900, item: "copper" }).state;
  for (let k = 0; k < GEAR_LOSS_ROUNDS; k++) g = round(g);
  ok(!u(g, 900).gear && used(g, 1, "copper") === 0, "återkallad i B1");
  ok(/egen gräns/.test(equipProblem(game(112, [w]), { ...w, ...grid.coord(path[2]) }, "copper", T)), "inte utanför gränserna");
  ok(/egen gräns/.test(equipProblem(game(112, [w]), { ...w, q: enemy.q, r: enemy.r }, "copper", T)), "inte inom andras gräns");
  ok(/koppar i B3/.test(equipProblem(game(112, [w]), { ...w, ...grid.coord(path[8]) }, "copper", T)), "B3 saknar förbindelse");
  ok(/koppar i B2/.test(equipProblem(game(112, [w], { roads: {} }), w, "copper", T)), "utan väg");
  // version 111
  ok(/B3s gräns/.test(equipProblem(game(111, [w]), w, "copper", T)), "111: bara inom hemboningens gräns");
  ok(/koppar i B2 \(ingen ledig\)/.test(equipProblem(game(111, [w]), { ...w, home: 2 }, "copper", T)), "111: bara hemboningens koppar");
  // vyn ger samma svar som servern
  const s = game(112, [w]), pv = playerView(s, 0), world = { map: pv.map, units: pv.units, cities: pv.cities, links: pv.links, rulesVersion: pv.rulesVersion };
  ok(equipProblem(world, u(pv, 900), "copper", T) == null && resourceSource(world, u(pv, 900), "copper", T).city?.id === 1, "vyn");
}
// fästning: arbetaren hör till B3, bygger vid B2, sedan utanför alla gränser
{
  const units = [unit(910, "worker", by2, 3), unit(911, "worker", path[2], 3), unit(912, "worker", path[7], 1)];
  let g = game(112, units);
  g = startFort(g, 0, 910).state;
  ok(u(g, 910).work.city === 1 && used(g, 1, "wood") === 1, "fästningen vid B2 tar trä från B1");
  ok(/trä i B3 eller/.test(fortProblem(g, units[2], T)), "närmast B3, som saknar förbindelse, även om arbetaren kommer från B1");
  g = startFort(g, 0, 911).state;
  ok(used(g, 1, "wood") === 2, "utanför gränserna: från den närmaste boningen");
  ok(/Kräver 1 trä/.test(fortProblem(g, { ...units[0], id: 913, ...grid.coord(path[1]) }, T)), "inget trä kvar");
  for (let k = 0; k < FORT_ROUNDS; k++) g = round(g);
  ok(g.forts[by2]?.city === 1 && cityClaims(g, at(g, 1)).filter(c => c.kind === "fort").length === 2, "fästningarna håller träet i B1");
  const old = game(111, units);
  ok(fortProblem(old, units[0], T) === "Kräver 1 trä i B3", "111: hemboningens trä");
  ok(fortProblem(old, units[2], T) == null, "111: arbetaren från B1 bygger var som helst");
}
// bro: på en flodruta
{
  const w = unit(920, "worker", path[2], 3), river = s => ({ ...s, roads: { [path[1]]: 1, [path[3]]: 1 }, map: { ...s.map, rivers: { [path[2]]: [1, 4] } } });
  const g = river(game(112, [w]));
  ok(roadProblem(g, w, T) == null, `bron: ${roadProblem(g, w, T)}`);
  ok(u(startRoad(g, 0, 920).state, 920).work.city === 1, "bron tar trä från B1, lika nära som B2");
  ok(roadProblem(river(game(111, [w])), w, T) === "Kräver 1 trä i B3", "111: hemboningens trä");
}
console.log({ checks, bad });
