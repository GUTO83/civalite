// Platsbyte och att gå igenom andras figurer (Gustafs önskemål 2026-12-06): två egna figurer av samma slag på
// grannrutor kan byta plats; man kan gå igenom andra spelares figurer om relationen inte är fientlig eller krig,
// men inte stanna där; en stridande figur och en civil kan fortsatt stå på samma ruta.
import { createGame, applyMove, reachableTiles, tileMoveCost, replayFor } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";

let checks = 0, bad = 0, games = 0;
const ok = (cond, msg) => { checks++; if (!cond) { bad++; console.log("fel:", msg); } };

for (let g = 0; g < 40 && games < 15; g++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7700 + g });
  const grid = gridOf(base.map);
  // tre slätrutor i rad (a – b – c) där inga floder eller vägar påverkar: kostnad 1 vardera
  const flat = i => base.map.terrain[i] != null && tileMoveCost(base.map, i) === 1 && !base.map.rivers?.[i];
  let line = null;
  for (let a = 0; a < grid.count && !line; a++) {
    if (!flat(a)) continue;
    for (const { j: b, d } of grid.neighbors(a)) {
      if (b === undefined || !flat(b)) continue;
      const c = grid.neighbors(b).find(n => n.d === d)?.j;
      if (c !== undefined && flat(c) && c !== a) { line = [a, b, c]; break; }
    }
  }
  if (!line) continue;
  games++;
  const [a, b, c] = line.map(i => grid.coord(i));
  const unit = (id, owner, type, at) => ({ id, owner, type, q: at.q, r: at.r });
  const world = (units, relations = {}) => ({ ...base, cities: [], units, currentSeat: 0, relations });

  // platsbyte: två egna krigare på a och b
  let s = world([unit(1, 0, "warrior", a), unit(2, 0, "warrior", b)]);
  const reach = reachableTiles(s, s.units[0]);
  ok(reach.get(line[1])?.swap?.id === 2, "platsbyte erbjuds inte");
  const moved = applyMove(s, 0, 1, b.q, b.r);
  const u1 = moved.state.units.find(u => u.id === 1), u2 = moved.state.units.find(u => u.id === 2);
  ok(u1.q === b.q && u1.r === b.r && u2.q === a.q && u2.r === a.r, "figurerna bytte inte plats");
  ok(u2.mp === 1, "den andra figuren betalar inte steget");
  ok(moved.event.payload.swap?.unit.id === 2, "platsbytet saknas i händelsen");
  // inte platsbyte över två rutor
  s = world([unit(1, 0, "warrior", a), unit(2, 0, "warrior", c)]);
  ok(!reachableTiles(s, s.units[0]).has(line[2]), "platsbyte på avstånd");
  // stridande + civil på samma ruta går fortfarande, utan byte
  s = world([unit(1, 0, "warrior", a), unit(2, 0, "worker", b)]);
  const st = reachableTiles(s, s.units[0]).get(line[1]);
  ok(st && !st.swap, "stridande kan inte gå till arbetarens ruta");
  // en annan spelares figur: neutral går att gå igenom men inte stanna på
  s = world([unit(1, 0, "warrior", a), unit(2, 1, "warrior", b)]);
  let r = reachableTiles(s, s.units[0]);
  ok(!r.has(line[1]) && r.has(line[2]), "neutral figur: genom men inte stanna");
  s = world([unit(1, 0, "warrior", a), unit(2, 1, "worker", b)]);
  ok(!reachableTiles(s, s.units[0]).has(line[1]), "stannar på annans arbetare");
  for (const rel of ["war", "hostile"]) {
    s = world([unit(1, 0, "warrior", a), unit(2, 1, "warrior", b)], { "0-1": rel });
    ok(!reachableTiles(s, s.units[0]).has(line[2]), `går igenom vid ${rel}`);
  }
  // vyn: relationTo ersätter state.relations
  s = { ...world([unit(1, 0, "warrior", a), unit(2, 1, "warrior", b)]), relationTo: () => "war" };
  ok(!reachableTiles(s, s.units[0]).has(line[2]), "relationTo används inte");
  // en lika bra omväg (väg till en bro och sedan längs floden) får inte hindra bytet (fel rättat 2026-12-19, spelet XRGT)
  const x = grid.neighbors(line[0]).map(n => n.j).find(j => j !== undefined && j !== line[1] && grid.neighbors(line[1]).some(n => n.j === j));
  const dir = (from, to) => grid.neighbors(from).find(n => n.j === to).d;
  const terrain = [...base.map.terrain];
  terrain[line[0]] = terrain[line[1]] = "forest"; terrain[x] = "field";
  const rivers = { [line[1]]: [dir(line[1], x)], [x]: [dir(x, line[1])] };
  s = { ...world([unit(1, 0, "archer", a), unit(2, 0, "warrior", b)]), map: { ...base.map, terrain, rivers }, roads: { [line[0]]: 1, [x]: 1 } };
  const alone = reachableTiles({ ...s, units: [s.units[0]] }, s.units[0]).get(line[1]);
  ok(alone?.path.length === 3, "provet har ingen omväg");
  ok(reachableTiles(s, s.units[0]).get(line[1])?.swap?.id === 2, "omvägen hindrar platsbytet");
  ok(reachableTiles(s, s.units[1]).get(line[0])?.swap?.id === 1, "omvägen hindrar platsbytet åt andra hållet");
  // uppspelning: båda figurerna (spelare 1 ser allt i det här provet: seenBy från applyMove)
  const rep = replayFor([{ id: 1, seat: 0, type: "move", payload: { ...moved.event.payload, seenBy: [[1], [1]], swap: { ...moved.event.payload.swap, seenBy: [[1], [1]] } } }], 1);
  ok(rep.length === 2 && rep[1].unit.id === 2, "platsbytet spelas inte upp");
}
console.log(`platsbyte: ${games} spel, ${checks} kontroller, bad ${bad}`);
