// Ny gräns flyttar ut andras enheter (regelversion 11, Gustafs önskemål 2026-12-12): anlägger eller utökar en spelare sin
// gräns så att en annan spelares enhet hamnar inom den, flyttas enheten till närmaste ruta utanför – inte med fri passage,
// inte vid krig (Claudes val). Version 10: enheten står kvar.
import { createGame, skipUnit, movesLeft, foundCity, expandBorder, borderCandidates, cityTerritory, unitMoveCost, foundCityProblem } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
// start (Gustafs önskemål 2026-12-12): en bosättare och två krigare per spelare, krigarna på var sin ruta bredvid
for (let seed = 1; seed < 20; seed++) {
  const st = createGame({ settings: { shape: "pangea", size: "medium", players: 3 }, seed });
  for (const seat of [0, 1, 2]) {
    const mine = st.units.filter(u => u.owner === seat);
    const w = mine.filter(u => u.type === "warrior"), s = mine.filter(u => u.type === "settler");
    ok(mine.length === 3 && w.length === 2 && s.length === 1, "en bosättare och två krigare");
    ok(w.every(u => Math.max(Math.abs(u.q - s[0].q), Math.abs(u.r - s[0].r), Math.abs(u.q + u.r - s[0].q - s[0].r)) === 1), "krigarna bredvid bosättaren");
  }
}
// stå över (Gustafs önskemål 2026-12-12): alla förflyttningspoäng går åt, inte "agerat"
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 3 });
  for (const u of st.units.filter(x => x.owner === 0)) {
    const r = skipUnit(st, 0, u.id);
    const after = r.state.units.find(x => x.id === u.id);
    ok(movesLeft(after) === 0 && !after.acted && r.event.type === "skip", "stå över");
    let threw = false; try { skipUnit(r.state, 0, u.id); } catch { threw = true; }
    ok(threw, "stå över utan förflyttning kvar");
  }
  // upptagen: inget stå över
  for (const busy of [{ fortify: "done" }, { fortify: "pending" }, { work: { kind: "farm", left: 2 } }, { raze: { kind: "improvement" } }, { gear: { horse: { ready: false } } }]) {
    const u = st.units.find(x => x.owner === 0);
    let t = false; try { skipUnit({ ...st, units: st.units.map(x => (x.id === u.id ? { ...x, ...busy } : x)) }, 0, u.id); } catch { t = true; }
    ok(t, "stå över för upptagen enhet: " + Object.keys(busy)[0]);
  }
  let threw = false; try { skipUnit(st, 1, st.units.find(x => x.owner === 1).id); } catch { threw = true; }
  ok(threw, "stå över på någon annans tur");
}
let tried = 0;
for (let seed = 1; seed < 40 && tried < 10; seed++) {
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed }), currentSeat: 0, met: [[1], [0]] };
  const grid = gridOf(base.map);
  const settler = base.units.find(u => u.owner === 0 && u.type === "settler");
  if (!settler || foundCityProblem(base, settler)) continue;
  const foe = base.units.find(u => u.owner === 1 && !u.civilian && u.type !== "settler") ?? base.units.find(u => u.owner === 1);
  // en ruta inom den blivande gränsen (inte boningens) där fienden kan stå
  const probe = foundCity(base, 0, settler.id).state;
  const city = probe.cities.at(-1);
  const spot = cityTerritory(probe.map, city).find(i => i !== grid.index(city.q, city.r) && unitMoveCost(base, foe, i) != null
    && !base.units.some(u => grid.index(u.q, u.r) === i));
  if (spot == null) continue;
  tried++;
  const placed = { ...base, units: base.units.map(u => (u.id === foe.id ? { ...u, ...grid.coord(spot), fortify: true } : u)) };
  const where = st => { const u = st.units.find(x => x.id === foe.id); return grid.index(u.q, u.r); };
  const inside = st => cityTerritory(st.map, st.cities.at(-1)).includes(where(st));
  // anlägga
  const v11 = foundCity({ ...placed, rulesVersion: 11 }, 0, settler.id).state;
  ok(!inside(v11) && !v11.units.find(x => x.id === foe.id).fortify, "version 11: flyttad ut när boningen anläggs");
  ok(where(foundCity({ ...placed, rulesVersion: 10 }, 0, settler.id).state) === spot, "version 10: står kvar");
  ok(where(foundCity({ ...placed, rulesVersion: 11, passage: { "1>0": true } }, 0, settler.id).state) === spot, "fri passage: står kvar");
  ok(where(foundCity({ ...placed, rulesVersion: 11, relations: { "0-1": "war" } }, 0, settler.id).state) === spot, "krig: står kvar");
  // utöka: fienden på en kandidatruta
  const grown = foundCity({ ...base, rulesVersion: 11 }, 0, settler.id).state;
  const c = { ...grown.cities.at(-1), expand: 1 };
  const g = { ...grown, cities: grown.cities.map(x => (x.id === c.id ? c : x)) };
  const cand = [...borderCandidates(g, c, new Set(g.explored[0]))].find(i => unitMoveCost(g, foe, i) != null && !g.units.some(u => grid.index(u.q, u.r) === i));
  if (cand == null) continue;
  const g2 = { ...g, units: g.units.map(u => (u.id === foe.id ? { ...u, ...grid.coord(cand) } : u)) };
  const e11 = expandBorder(g2, 0, c.id, grid.coord(cand).q, grid.coord(cand).r).state;
  ok(where(e11) !== cand && !cityTerritory(e11.map, e11.cities.find(x => x.id === c.id)).includes(where(e11)), "version 11: flyttad ut när gränsen utökas");
  ok(where(expandBorder({ ...g2, rulesVersion: 10 }, 0, c.id, grid.coord(cand).q, grid.coord(cand).r).state) === cand, "version 10: står kvar vid utökning");
}
ok(tried >= 5, "för få spel att pröva");
console.log(`utflyttning: ${tried} spel, ${checks} kontroller, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
