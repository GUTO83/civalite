// Kanotbygge (Gustafs beslut 2026-12-14): stridande enheter går på kustvatten och sjöar (inte hav), med samma
// regler för förflyttningen som arbetarna. Äldre spel och enheter utan teknologin: inte på vattnet.
import { createGame, unitMoveCost, foundCityProblem, reachableTiles, applyMove, canAct, UNIT_TYPES } from "../src/shared/game.js";
import { TECHS } from "../src/shared/techs.js";
import { combatStrength, RIVER_CITY_DEFENSE, predictAttack, applyAttack, attackProblem } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
import { terrainInfo } from "../src/shared/terrain.js";
let bad = 0, checks = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
ok(JSON.stringify(TECHS.canoebuilding.requires) === '["woodworking","fishing"]', "Kanotbygge kräver Träarbete och Fiske");
const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7800 });
const find = t => st.map.terrain.findIndex(x => x === t);
const coast = find("coast"), sea = find("water"), lake = find("lake");
const canoe = { ...st, techs: [["earlytools", "woodworking", "fishing", "canoebuilding"], ["earlytools"]] };
for (const type of ["warrior", "archer"]) {
  const u = { id: 1, owner: 0, type, q: 0, r: 0 };
  ok(unitMoveCost(canoe, u, coast) === 1, `${type}: kustvatten med Kanotbygge`);
  if (lake >= 0) ok(unitMoveCost(canoe, u, lake) === 1, `${type}: sjö med Kanotbygge`);
  if (sea >= 0) ok(unitMoveCost(canoe, u, sea) == null, `${type}: inte hav`);
  ok(unitMoveCost(st, u, coast) == null, `${type}: utan Kanotbygge inte på vattnet`);
}
// bosättaren går på vattnet med Kanotbygge (på flotten) men anlägger ingen boning där
ok(unitMoveCost(canoe, { id: 2, owner: 0, type: "settler", q: 0, r: 0 }, coast) === 1, "bosättaren med Kanotbygge på kustvattnet");
if (sea >= 0) ok(unitMoveCost(canoe, { id: 2, owner: 0, type: "settler", q: 0, r: 0 }, sea) == null, "bosättaren inte på hav");
ok(unitMoveCost(st, { id: 2, owner: 0, type: "settler", q: 0, r: 0 }, coast) == null, "bosättaren utan Kanotbygge");
ok(foundCityProblem(canoe, { id: 2, owner: 0, type: "settler", ...gridOf(st.map).coord(coast), mp: 2 }) === "Det går inte att anlägga en boning på vattnet", "boning på vattnet");
ok(unitMoveCost(canoe, { id: 3, owner: 0, type: "warrior", q: 0, r: 0, gear: { horse: { city: 1, ready: true } } }, coast) == null, "till häst: inte i kanot");
// i kanot: −50 % i försvar (Gustafs beslut 2026-12-14)
{
  const g = gridOf(st.map), field = st.map.terrain.findIndex(t => t === "field");
  const w = i => ({ id: 4, owner: 0, type: "warrior", ...g.coord(i), hp: 10 });
  ok(Math.abs(combatStrength(w(coast), st.map, true) - combatStrength(w(field), st.map, true) / 2) < 1e-9, "i kanot: halva försvaret");
  ok(Math.abs(combatStrength(w(coast), st.map, false) - combatStrength(w(field), st.map, false) / 2) < 1e-9, "i kanot: halva anfallet");
  const a = i => ({ ...w(i), type: "archer" });
  ok(Math.abs(combatStrength(a(coast), st.map, false) - combatStrength(a(field), st.map, false) / 2) < 1e-9, "i kanot: bågskytten skjuter med halv styrka");
  // galären som anfaller en krigare på vattnet tar ingen skada; mot en annan galär gör den det
  for (const [foeType, harmless] of [["warrior", true], ["galley", false]]) {
    const other = g.neighbors(coast).find(({ j }) => j !== undefined && ["coast", "water"].includes(st.map.terrain[j]))?.j;
    if (other === undefined) break;
    const me = { id: 9, owner: 0, type: "galley", ...g.coord(coast), hp: 10, mp: 3 }, foe = { id: 10, owner: 1, type: foeType, ...g.coord(other), hp: 10 };
    const s2 = { ...st, units: [me, foe], relations: { "0-1": "war" }, currentSeat: 0 }, p = predictAttack(s2, me, foe.q, foe.r);
    ok(p.military && (harmless ? p.toAttacker[1] === 0 && p.unharmed : p.toAttacker[1] > 0), `mot ${foeType}: förutsägelsen ${JSON.stringify(p.toAttacker)}`);
    // utfallen följer beskedet: galären slår med full styrka även i själva anfallet (förut −50 % där, rättat 2026-12-25)
    if (foeType === "galley") { let sum = 0; for (let k = 0; k < 600; k++) sum += applyAttack({ ...s2, combats: k * 7 }, 0, 9, foe.q, foe.r).event.payload.toDefender; ok(Math.abs(sum / 600 - p.expected.toDefender) < 0.15, `medelskada ${sum / 600}, väntad ${p.expected.toDefender}`); }
    for (let k = 0; k < 6; k++) { const out = applyAttack({ ...s2, turn: k }, 0, 9, foe.q, foe.r).event.payload; if (harmless) ok(out.toAttacker === 0, `skadad ${out.toAttacker}`); }
  }
  // (Gustafs beslut 2026-12-21): landenheter utan distansanfall anfaller inte skepp; bågskyttar och skepp gör det
  { const other = g.neighbors(coast).find(({ j }) => j !== undefined && ["coast", "water"].includes(st.map.terrain[j]))?.j, land = g.neighbors(coast).find(({ j }) => j !== undefined && st.map.terrain[j] === "field")?.j;
    if (land !== undefined) {
      const ship = { id: 20, owner: 1, type: "galley", ...g.coord(coast), hp: 10 }, techs = [["canoebuilding", "sailing", "archery"], []];
      for (const [type, at, can] of [["warrior", land, false], ["spearman", land, false], ["warrior", other, false], ["archer", land, true], ["galley", other, true]]) {
        if (at === undefined) continue;
        const me = { id: 21, owner: 0, type, ...g.coord(at), hp: 10, mp: 3 }, s2 = { ...st, techs, units: [me, ship], relations: { "0-1": "war" }, currentSeat: 0 };
        const why = attackProblem(s2, me, ship.q, ship.r);
        ok(can ? why == null || !/skepp/.test(why) : /kan inte anfalla ett skepp/.test(why ?? ""), `${type} mot galär: ${why}`);
      }
    } }
  // skepp får inget avdrag på vattnet (Gustafs beslut 2026-12-21), men landenheter får det
  const gal = { id: 9, owner: 0, type: "galley", ...g.coord(coast), hp: 15 }, full = UNIT_TYPES.galley.strength;
  for (const d of [true, false]) {
    ok(Math.abs(combatStrength(gal, st.map, d, null, null) - full * (d ? 1 + (terrainInfo("coast")?.defense ?? 0) : 1)) < 1e-9, `galären utan avdrag (${d})`);
    ok(Math.abs(combatStrength(w(coast), st.map, d, null, null) - combatStrength(w(field), st.map, d, null, null) / 2) < 1e-9, `krigaren på vatten (${d})`);
  }
}
// boning på en flod: försvararen +25 % (Gustafs beslut 2026-12-14)
{
  const g = gridOf(st.map), ri = st.map.terrain.findIndex((t, k) => t === "field" && st.map.rivers?.[k]?.length);
  const fi = st.map.terrain.findIndex((t, k) => t === "field" && !st.map.rivers?.[k]?.length);
  const w = i => ({ id: 4, owner: 0, type: "warrior", ...g.coord(i), hp: 10 });
  const city = i => [{ id: 1, owner: 0, ...g.coord(i), size: 1 }];
  const plain = combatStrength(w(fi), st.map, true, city(fi), null);
  ok(Math.abs(combatStrength(w(ri), st.map, true, city(ri), null) - plain * (1 + RIVER_CITY_DEFENSE)) < 1e-9, "boning vid flod +25 %");
  // mot distansanfall ingen flodbonus
  ok(Math.abs(combatStrength(w(ri), st.map, true, city(ri), null, true) - plain) < 1e-9, "boning vid flod: ingen bonus mot distans");
  ok(Math.abs(combatStrength(w(ri), st.map, true, null, null, true) - combatStrength(w(fi), st.map, true, null, null, true)) < 1e-9, "flodruta: ingen bonus mot distans");
}
// (Gustafs önskemål 2026-12-15): ut på vattnet tar all förflyttning; i land bara som första steg med alla poäng
{
  let cases = 0;
  for (let seed = 7800; seed < 7840 && cases < 6; seed++) {
    const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
    const g = gridOf(base.map), T = base.map.terrain;
    const isLand = k => ["field", "forest"].includes(T[k]) && !base.map.rivers?.[k]?.length;
    // land l intill kustvatten c, och c har en kustvattengranne c2
    let l, c, c2;
    for (let k = 0; k < g.count && c2 === undefined; k++) {
      if (!isLand(k)) continue;
      for (const { j } of g.neighbors(k)) {
        if (j === undefined || T[j] !== "coast") continue;
        const n2 = g.neighbors(j).find(({ j: x }) => x !== undefined && x !== k && T[x] === "coast");
        if (n2) { l = k; c = j; c2 = n2.j; break; }
      }
    }
    if (c2 === undefined) continue;
    cases++;
    const techs = [["earlytools", "woodworking", "fishing", "canoebuilding"], ["earlytools"]];
    {
      const st = { ...base, techs, units: [], cities: [], currentSeat: 0 };
      const w = { id: 50, owner: 0, type: "warrior", ...g.coord(l), mp: 2, hp: 10 };
      const out = reachableTiles({ ...st, units: [w] }, w).get(c);
      ok(out, `kan gå ut på vattnet`);
      if (!out) continue;
      ok(out.left === 0 && out.stop, `kvar efter steget ut ${out.left}`);
      const moved = applyMove({ ...st, units: [w] }, 0, 50, out.q, out.r).state.units.find(u => u.id === 50);
      ok(moved.mp === 0 && moved.riverStep, `mp ${moved.mp}`);
      // på vattnet: i land med alla poäng går, efter ett steg på vattnet inte
      const onWater = { ...w, ...g.coord(c2), mp: 2 };
      const reach = reachableTiles({ ...st, units: [onWater] }, onWater);
      const ashoreLater = [...reach.values()].some(t => !["coast", "lake", "water"].includes(T[t.i]) && t.path.length > 2
        && ["coast", "lake"].includes(T[g.index(...t.path[t.path.length - 2])]));
      ok(!ashoreLater, "i land efter ett steg på vattnet");
      const fromC = { ...w, ...g.coord(c), mp: 2 };
      ok(reachableTiles({ ...st, units: [fromC] }, fromC).has(l), `i land med alla poäng`);
      ok(!reachableTiles({ ...st, units: [{ ...fromC, mp: 1 }] }, { ...fromC, mp: 1 }).has(l), "i land utan alla poäng");
      // i land (Gustafs beslut 2026-12-17) tar all förflyttning, och enheten kan inte göra något mer
      const land = reachableTiles({ ...st, units: [fromC] }, fromC).get(l);
      {
        ok(land.left === 0 && land.stop, `kvar efter steget i land ${land.left}`);
        const ashore = applyMove({ ...st, units: [fromC] }, 0, 50, land.q, land.r).state.units.find(u => u.id === 50);
        ok(ashore.mp === 0 && ashore.riverStep && !canAct({ ...st, units: [ashore] }, ashore), "i land: inga poäng, kan inte göra något");
      }
      // samma för arbetare och bosättare
      for (const type of ["worker", "settler"]) {
        const civ = { id: 60, owner: 0, type, ...g.coord(l), mp: 2 };
        const out2 = reachableTiles({ ...st, units: [civ] }, civ).get(c);
        if (!out2) continue;
        ok(out2.left === 0 && out2.stop, `${type} ut på vattnet`);
        const fromW = { ...civ, ...g.coord(c), mp: 2 };
        const land2 = reachableTiles({ ...st, units: [fromW] }, fromW).get(l);
        ok(land2?.left === 0 && land2?.stop, `${type} i land`);
        ok(!reachableTiles({ ...st, units: [{ ...fromW, mp: 1 }] }, { ...fromW, mp: 1 }).has(l), `${type} i land utan alla poäng`);
      }
    }
  }
  ok(cases >= 3, `för få fall (${cases})`);
}
// boning på en kulle: kullens försvarsbonus (Gustafs beslut 2026-12-15)
{
  const g = gridOf(st.map), hi = st.map.terrain.findIndex((t, k) => t === "hill" && !st.map.rivers?.[k]?.length);
  const fi = st.map.terrain.findIndex((t, k) => t === "field" && !st.map.rivers?.[k]?.length);
  const w = i => ({ id: 6, owner: 0, type: "warrior", ...g.coord(i), hp: 10 });
  const city = i => [{ id: 1, owner: 0, ...g.coord(i), size: 1 }];
  const s = i => combatStrength(w(i), st.map, true, city(i), null);
  ok(Math.abs(s(hi) - s(fi) * 1.25) < 1e-9, "boning på kulle +25 %");
}
console.log(`kanot: ${checks} kontroller, bad ${bad}`);
if (bad) process.exit(1);
