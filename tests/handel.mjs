// Handel (Gustafs beslut 2026-12-23): 1 av en resurs per handelsväg, från en egen boning till en annan med förbindelse
import { createGame, foundCity, endTurn, playerView, startTrade, endTrade, tradeProblem, tradableResources, cityTrades, cityLinks, cityResources, cityResourceBalance, bonusResources, cityYields, foodSources, productionSources, captureCity } from "../src/shared/game.js";
import { tradeOverview } from "../src/client/trades.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("fel:", m); } };
const fails = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
// en karta av bara fält; tre boningar på rad, väg mellan de två första och utvunnet trä intill den första
let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
for (const s of [0, 1]) st = foundCity({ ...st, currentSeat: s }, s, st.units.find(u => u.owner === s && u.type === "settler").id).state;
const grid = gridOf(st.map), step = (i, d) => grid.neighbors(i).find(x => x.d === d)?.j;
const line = (from, n) => { const out = [from]; while (out.length < n) out.push(step(out.at(-1), 0)); return out; };
const start = [...Array(grid.count).keys()].find(i => { try { return line(i, 9).every(j => grid.edgeDist(j) > 2); } catch { return false; } });
const path = line(start, 9), side = grid.neighbors(path[0]).filter(x => x.j !== path[1]).map(x => x.j);
const proto = st.cities.find(c => c.owner === 0), enemy = st.cities.find(c => c.owner === 1);
const city = (id, i, more = {}) => ({ ...proto, id, name: `B${id}`, ...grid.coord(i), capital: false, size: 2, store: 0, food: 0, territory: [i], ...more });
const game = (more = {}) => ({ ...st, currentSeat: 0, amountSalt: null, units: st.units.filter(u => u.owner === 1), 
  map: { ...st.map, terrain: st.map.terrain.map((_, i) => (side.slice(0, 2).includes(i) ? "forest" : "field")), rivers: {}, resources: {} },
  roads: Object.fromEntries(path.slice(1, 4).map(i => [i, 1])), improvements: Object.fromEntries(side.slice(0, 2).map(i => [i, "wood"])), improvedFor: {},
  techs: [["earlytools", "woodworking"], ["earlytools", "woodworking"]],
  cities: [city(1, path[0], { capital: true, territory: [path[0], ...side.slice(0, 2)] }), city(2, path[4]), city(3, path[8]), enemy], ...more });
const T = ["earlytools", "woodworking"], wood = (s, id) => cityResources(s, s.cities.find(c => c.id === id), T).wood ?? 0, at = (s, id) => s.cities.find(c => c.id === id);
const direct = r => ({ ...r.state, cities: r.state.cities.map(c => (c.trades ? { ...c, trades: c.trades.map(({ pending, ...x }) => x) } : c)) });   // handelsvägen i gång direkt (annars en runda senare)
let g = game();
ok(wood(g, 1) === 2 && wood(g, 2) === 0, `utgångsläget: ${wood(g, 1)} och ${wood(g, 2)} trä`);
const links = cityLinks(g, 0);
ok(links[1] === links[2] && links[3] !== links[1], "förbindelserna");
// starta
ok(/förbindelse/.test(fails(() => startTrade(g, 0, 1, 3, "wood"))), "utan förbindelse");
ok(/ingen ledig/.test(fails(() => startTrade(g, 0, 2, 1, "wood"))), "utan resurs");
ok(fails(() => startTrade(g, 0, 1, 1, "wood")) && fails(() => startTrade(g, 0, 1, enemy.id, "wood")) && fails(() => startTrade(g, 1, 1, 2, "wood")), "sig själv, andras boningar och fel tur");
let t = direct(startTrade(g, 0, 1, 2, "wood"));
ok(wood(t, 1) === 1 && wood(t, 2) === 1 && cityTrades(t, at(t, 1), T).length === 1 && cityTrades(t, at(t, 2), T)[0].active, "1 trä flyttat");
ok(!tradableResources(t, at(t, 2), T).wood, "mottaget trä kan inte skickas vidare");
const both = direct(startTrade(t, 0, 1, 2, "wood"));
ok(wood(both, 1) === 0 && wood(both, 2) === 2 && !("wood" in cityResources(both, at(both, 1), T)), "två vägar med samma resurs");
ok(JSON.stringify(direct(startTrade(g, 0, 1, 2, "wood", 2)).cities) === JSON.stringify(both.cities) && startTrade(g, 0, 1, 2, "wood", 2).event.payload.count === 2, "två på en gång");
ok([0, 3, 1.5, NaN, 1e9].every(n => fails(() => startTrade(g, 0, 1, 2, "wood", n))), "fel antal");
ok(/ingen ledig/.test(fails(() => startTrade(both, 0, 1, 2, "wood"))), "slut på trä");
// skickade resurser är i anspråk hos avsändaren (Gustafs beslut 2026-12-23)
const bal = (s, id) => JSON.stringify(cityResourceBalance(s, at(s, id), T).wood);
ok(bal(t, 1) === '{"total":2,"used":1,"free":1}' && bal(both, 1) === '{"total":2,"used":2,"free":0}' && bal(t, 2) === '{"total":1,"used":0,"free":1}', `i anspråk: ${bal(t, 1)} ${bal(both, 1)} ${bal(t, 2)}`);
// bonusen upphör när alla är i anspråk, skickade eller använda hemma
const prod = (s, id, loose = 0) => cityYields(s.map, at(s, id), 1, bonusResources(s, at(s, id), T), null, loose).production;   // loose: en boning saknar förbindelse med sätet
const claim = (s, id) => ({ ...s, cities: s.cities.map(c => (c.id === id ? { ...c, buildClaim: "wood" } : c)) });
ok(prod(t, 1) === prod(g, 1) && prod(claim(t, 1), 1) === prod(g, 1) - 1, "en ledig räcker, ett skickat och ett använt tar bort bonusen");
ok(prod(both, 1) === prod(g, 1) - 1 && prod(both, 2) === prod(g, 2) + 1, "allt skickat: bonusen följer med till mottagaren");
ok(prod(claim(t, 2), 2) === prod(g, 2), "mottagaren använder det: ingen bonus");
ok(prod(claim(claim(g, 1), 1), 1) === prod(g, 1), "ett av två använt hemma");
{ const s = both, after = endTurn(endTurn(s, 0).state, 1).state; ok(at(after, 1).production - (at(s, 1).production ?? 0) === prod(s, 1, 1), "turens slut räknar likadant"); }
// (Gustafs beslut 2026-12-23): en ny handelsväg tar en runda att sätta igång
{
  const step = s => endTurn(endTurn(s, 0).state, 1).state, made = (a, b, id) => at(b, id).production - (at(a, id).production ?? 0);
  const g2 = { ...g, cities: g.cities.filter(c => c.id !== 3) };   // utan den lösa boningen: byråkratin skulle äta upp bonusen
  const s0 = startTrade(startTrade(g2, 0, 1, 2, "wood").state, 0, 1, 2, "wood").state, s1 = step(s0), s2 = step(s1);
  ok(at(s0, 1).trades.every(x => x.pending), "på väg");
  ok(bal(s0, 1) === '{"total":2,"used":2,"free":0}' && wood(s0, 2) === 0, "i anspråk hos avsändaren men inte framme");
  ok(wood(s1, 2) === 2 && !at(s1, 1).trades.some(x => x.pending), "framme när nästa tur börjat");
  // jämfört med samma rundor utan handel (boningarna växer under tiden): avsändaren tappar bonusen direkt, mottagaren får den rundan efter
  const n0 = g2, n1 = step(n0), n2 = step(n1), diff = [[1, 0], [1, 1], [2, 0], [2, 1]].map(([id, k]) => made([s0, s1][k], [s1, s2][k], id) - made([n0, n1][k], [n1, n2][k], id));
  ok(diff.join() === "-1,-1,0,1", `bonusen räknas från turen efter: ${diff}`);
  ok(!("trades" in at(endTrade(endTrade(s0, 0, 1, 2, "wood").state, 0, 1, 2, "wood").state, 1)), "går att ångra direkt");
  const cut = step({ ...s0, roads: {} }), again = step({ ...cut, roads: s0.roads });
  ok(at(cut, 1).trades.every(x => x.cut && x.pending) && wood(cut, 1) === 2 && wood(again, 2) === 2, "bruten medan den är på väg");
}
// upptagen hos avsändaren: kan inte skickas
const held = game({ cities: g.cities.map(c => (c.id === 1 ? { ...c, buildClaim: "wood" } : c)) });
ok(tradableResources(held, at(held, 1), T).wood === 1, "bara lediga går att skicka");
// vyn ger samma svar som servern, och andra ser inte handeln
const pv = playerView(t, 0), w = { map: pv.map, units: pv.units, cities: pv.cities, rulesVersion: pv.rulesVersion, links: pv.links };
ok(cityResources(w, at(pv, 2), T).wood === 1 && tradeProblem(w, at(pv, 1), at(pv, 2), "wood", T) === null && tradeProblem(w, at(pv, 1), at(pv, 3), null, T), "vyn");
ok(!JSON.stringify(playerView({ ...t, explored: [t.explored[0], [...Array(grid.count).keys()]] }, 1).cities).includes("trades"), "motståndaren ser inte handeln");
// jordgloben: rikets resurser (det som skickas räknas en gång) och förbindelserna, B3 saknar förbindelse
{
  const o = tradeOverview(pv, 0, T), busy = tradeOverview({ ...pv, cities: pv.cities.map(c => (c.id === 2 ? { ...c, buildClaim: "wood" } : c)) }, 0, T);
  ok(JSON.stringify(o.all) === '[["wood",{"free":2,"total":2}]]' && busy.all[0][1].free === 1, `rikets trä: ${JSON.stringify(o.all)}`);
  ok(JSON.stringify(o.open) === '[{"from":2,"to":1}]' && o.lines[0].state === "on", `förbindelserna: ${JSON.stringify(o.open)}`);
}
// avsluta: inte när mottagaren använder resursen
const used = { ...t, cities: t.cities.map(c => (c.id === 2 ? { ...c, buildClaim: "wood" } : c)) };
ok(/tagit resursen i anspråk/.test(fails(() => endTrade(used, 0, 1, 2, "wood"))), "använd resurs kan inte tas tillbaka");
const ended = endTrade(t, 0, 1, 2, "wood").state;
ok(wood(ended, 1) === 2 && wood(ended, 2) === 0 && !("trades" in at(ended, 1)), "avslutad");
ok(at(endTrade(both, 0, 1, 2, "wood").state, 1).trades.length === 1, "bara en avslutas");
ok(fails(() => endTrade(ended, 0, 1, 2, "wood")) && fails(() => endTrade(t, 1, 1, 2, "wood")), "finns inte, fel tur");
// förbindelsen bryts: vägen står still från ägarens nästa tur och kommer i gång igen
const round = s => endTurn(endTurn(s, 0).state, 1).state;
ok(wood(round(t), 2) === 1 && !at(round(t), 1).trades[0].cut, "står kvar över turen");
const broken = round({ ...t, roads: {} });
ok(at(broken, 1).trades[0].cut && wood(broken, 1) === 2 && wood(broken, 2) === 0, "bruten");
ok(wood(round({ ...broken, roads: t.roads }), 2) === 1, "i gång igen");
ok(!fails(() => endTrade(broken, 0, 1, 2, "wood")), "bruten väg går att avsluta");
// resursen tar slut hos avsändaren
const lost = { ...t, improvements: {} };
ok(wood(lost, 1) === 0 && wood(lost, 2) === 0 && !cityTrades(lost, at(lost, 2), T)[0].active, "resursen saknas");
// en boning tas över: inget kommer fram, och vägen försvinner när ägarens tur börjar
const taken = captureCity({ ...t, currentSeat: 1 }, 1, path[4], "take").state;
ok(wood(taken, 1) === 2 && wood(taken, 2) === 0, "övertagen mottagare");
ok(!("trades" in at(endTurn(taken, 1).state, 1)), "vägen till en förlorad boning försvinner");
const from = captureCity({ ...t, currentSeat: 1 }, 1, path[0], "take").state;
ok(!("trades" in at(from, 1)) && wood(from, 2) === 0, "övertagen avsändare");
// raden "varav" i fliken Mat (Gustafs önskemål 2026-12-24): eget och mottaget var för sig, och summan är det boningen får utöver rutorna
{
  const D = ["earlytools", "woodworking", "hunting"], [a, b] = side, base = game({ improvements: { [a]: "deer", [b]: "deer" } });
  base.map = { ...base.map, resources: { [a]: "deer", [b]: "deer" } };
  base.techs = [D, D];
  const s = direct(startTrade(base, 0, 1, 2, "deer")), of = (st, id, more = {}) => { const c = { ...at(st, id), ...more }; return foodSources(st.map, c, bonusResources(st, c, D), cityTrades(st, c, D)); };
  ok(JSON.stringify(of(s, 1).filter(x => x.kind === "resource")) === '[{"kind":"resource","resource":"deer","food":1}]', `eget: ${JSON.stringify(of(s, 1))}`);
  ok(JSON.stringify(of(s, 2).filter(x => x.kind === "resource")) === '[{"kind":"resource","resource":"deer","food":1,"from":1}]', `mottaget: ${JSON.stringify(of(s, 2))}`);
  for (const [id, more] of [[1, {}], [2, { build: "gatherFood", buildings: ["granary"] }], [3, {}]]) {
    const c = { ...at(s, id), ...more }, bare = cityYields(s.map, { ...c, build: null, buildings: [] }, 1, null, null).food, all = cityYields(s.map, c, 1, bonusResources(s, c, D), null).food;
    const sum = of(s, id, more).reduce((n, x) => n + x.food, 0), tiles = cityYields({ ...s.map }, { ...c, build: null, buildings: [] }, 1, null, null).food - foodSources(s.map, { ...c, build: null, buildings: [] }, null, []).reduce((n, x) => n + x.food, 0);
    ok(all === tiles + sum && bare >= 0, `summan för boning ${id}: ${all} mot ${tiles} + ${sum}`);
  }
}
// "varav" i fliken Produktion: storlek, redskapsbod och resurser; avsändaren bara när boningen inte har någon egen
{
  const s = direct(startTrade(game(), 0, 1, 2, "wood")), of = (id, more = {}) => { const c = { ...at(s, id), ...more }; return productionSources(c, bonusResources(s, c, T), cityTrades(s, c, T)); };
  ok(of(1).find(x => x.resource === "wood")?.from === undefined && of(1).some(x => x.resource === "wood"), `eget trä: ${JSON.stringify(of(1))}`);
  ok(of(2).find(x => x.resource === "wood")?.from === 1, `mottaget trä: ${JSON.stringify(of(2))}`);
  for (const id of [1, 2, 3]) {
    const more = { buildings: ["toolshed"], size: 5 }, c = { ...at(s, id), ...more }, sum = of(id, more).reduce((n, x) => n + x.production, 0);
    const all = cityYields(s.map, c, 1, bonusResources(s, c, T), null).production, tiles = cityYields(s.map, { ...c, buildings: [], size: 5 }, 1, null, null).production - productionSources({ ...c, buildings: [] }, null, []).reduce((n, x) => n + x.production, 0);
    ok(all - sum <= tiles + 1e-9 && all - sum >= 0, `produktionen för boning ${id}: ${all}, varav ${sum}, rutorna ${tiles}`);
  }
}
console.log(`handel: ${checks} kontroller, bad ${bad}`);
