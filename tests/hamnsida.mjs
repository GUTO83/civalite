// Hamnens sida (Gustafs önskemål 2026-12-19): regelversion 54 – när hamnen står klar väljer ägaren vilken landruta intill den,
// inom den egna gränsen, som bryggan går ut från. Version 53: den första landgrannen, utan val.
import { createGame, foundCity, endTurn, cityTerritory, harborShore, harborShores, chooseHarborShore, playerView } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0, seen = 0;
const ok = (c, m) => { if (!c) { bad++; console.log("fel:", m); } };
const fails = fn => { try { fn(); return false; } catch { return true; } };
for (let seed = 1; seed < 300 && cases < 5; seed++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
  const st = foundCity(base, 0, base.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const g = gridOf(st.map), city = st.cities[0];
  const coast = cityTerritory(st.map, city).find(i => st.map.terrain[i] === "coast" && harborShores(st, i, 0).size >= 2);
  if (coast === undefined) continue;
  cases++;
  const build = rv => {
    const worker = { id: 600, owner: 0, type: "worker", ...g.coord(coast), mp: 0, hp: 10, work: { tile: coast, harbor: true, left: 1, city: city.id } };
    return endTurn({ ...st, rulesVersion: rv, currentSeat: 1, units: [...st.units, worker] }, 1).state;
  };
  const old = build(53);
  ok(old.harbors[coast] && !old.harbors[coast].pick && old.harbors[coast].shore == null, "v53 ändrad");
  ok(harborShore(old, coast) === harborShore(old.map, coast), "v53 annan sida");
  const s = build(54), h = s.harbors[coast], shores = [...harborShores(s, coast)];
  ok(h.pick && shores.includes(h.shore), "v54 inget val");
  ok(playerView(s, 0).map.harbors[coast].pick === true, "valet syns inte för ägaren");
  const other = playerView({ ...s, explored: s.explored?.map(() => [...Array(g.count).keys()]) }, 1).map.harbors[coast];
  if (other) { seen++; ok(other.pick === true && other.city === undefined, "den andra spelaren ser hamnen före valet"); }
  const to = shores.at(-1), c = g.coord(to);
  const after = chooseHarborShore(s, 0, coast, c.q, c.r).state;
  ok(!playerView(after, 0).map.harbors[coast].pick, "hamnen syns inte efter valet");
  ok(harborShore(after, coast) === to && !after.harbors[coast].pick, "valet gäller inte");
  ok(harborShore(playerView(after, 0).map, coast) === to, "valet syns inte i vyn");
  ok(fails(() => chooseHarborShore(after, 0, coast, c.q, c.r)), "går att välja två gånger");
  ok(fails(() => chooseHarborShore(s, 1, coast, c.q, c.r)), "en annan spelare kan välja");
  const outside = g.neighbors(coast).map(n => n.j).find(j => j !== undefined && !shores.includes(j));
  if (outside !== undefined) ok(fails(() => chooseHarborShore(s, 0, coast, ...Object.values(g.coord(outside)))), "ruta utanför gränsen eller i vattnet");
}
ok(cases > 0 && seen > 0, "inga fall");
console.log(`hamnsida: ${cases} fall, bad ${bad}`);
