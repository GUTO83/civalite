// Förbindelser mellan boningar och byråkratins avdrag.
import { gridOf } from "./grid.js";
import { isSea } from "./terrain.js";
import { round1 } from "./rules.js";
import { alongRiver, hasRiver } from "./tiles.js";
import { isCapital } from "./territory.js";
import { roadsOf, lanesOf, harborsOf, harborOwner, harborShore } from "./structures.js";

// ---- Byråkrati och sammanknutna boningar (Gustafs beslut 2026-12-19) ----
// Varje boning som inte är sammanknuten med ägarens säte ger BUREAUCRACY i avdrag på matöverskott, produktion och
// forskning i var och en av ägarens boningar (även sätet). Golv: avdraget tar aldrig en boning under BUREAUCRACY_FLOOR; en
// boning som redan ligger där eller lägre (t.ex. matbrist av många enheter) får inget avdrag, så byråkratin ger aldrig svält.
export const BUREAUCRACY = 1, BUREAUCRACY_FLOOR = 1;
// Gustafs beslut 2026-12-19: matöverskottet får gå ned till 0, men inte under
export const BUREAUCRACY_FOOD_FLOOR = 0;
// Gustafs beslut 2026-12-20: avdraget på produktion och forskning är 2 per lös boning; maten som förut
export const BUREAUCRACY_OUTPUT = 2;
// per: avdraget per lös boning (BUREAUCRACY_OUTPUT för produktion och forskning)
export const bureaucracyCost = (amount, loose = 0, floor = BUREAUCRACY_FLOOR, per = BUREAUCRACY) => (loose > 0 ? round1(Math.min(loose * per, Math.max(0, amount - floor))) : 0);
// Rutorna som hänger ihop med spelarens säte: från väg till väg (egna boningar räknas som väg, andras inte) och längs
// flodens sträckning. Mellan väg och flod byter man på en bro (en väg på en flodruta) eller i en egen boning vid floden.
// Förbindelsen kan gå via andra boningar. Claudes val: allas vägar och broar räknas, och enheter på vägen bryter den inte.
// Gustafs beslut 2026-12-20: även över vattnet, mellan egna hamnar som en galär kan gå emellan. Till hamnen kommer man
// från en egen boning intill den, eller på väg till rutan som bryggan går ut från (harborShore). Claudes val: bara egna hamnar räknas, och
// främmande skepp bryter inte förbindelsen.
// Gustafs beslut 2026-12-26: även längs sjövägar (lanes), från ruta till ruta, och i land till en egen boning eller en väg intill. Allas räknas, som vägarna.
// start: boningen man räknar från (sätet om inget anges)
export function connectedTiles(state, seat, start = null) {
  const grid = gridOf(state.map), roads = roadsOf(state), lanes = lanesOf(state);
  const own = state.cities.filter(c => c.owner === seat), capital = start ?? own.find(c => isCapital(state.cities, c));
  if (!capital) return new Set();
  const tileOf = c => grid.index(c.q, c.r);
  const ownTiles = new Set(own.map(tileOf)), foreign = new Set(state.cities.filter(c => c.owner !== seat).map(tileOf));
  const roadLike = i => ownTiles.has(i) || (!!roads[i] && !foreign.has(i));
  const seen = new Set([tileOf(capital)]), queue = [...seen];
  const add = j => { if (!seen.has(j)) { seen.add(j); queue.push(j); } };
  // landrutorna man når varje egen hamn från, och alla hamnar vid samma vatten
  const ports = Object.keys(harborsOf(state)).map(Number).filter(i => harborOwner(state, i) === seat)
    .map(i => ({ i, quays: [...grid.neighbors(i).map(({ j }) => j).filter(j => ownTiles.has(j)), harborShore(state, i)].filter(j => j != null && roadLike(j)) }));
  const waterFrom = from => {
    const water = new Set([from]), next = [from];
    while (next.length) for (const { j } of grid.neighbors(next.pop())) if (j !== undefined && !water.has(j) && isSea(state.map.terrain[j])) { water.add(j); next.push(j); }
    return water;
  };
  const sailed = new Set();   // hamnar vars vatten redan är räknat
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (const port of ports) {
      if (sailed.has(port.i) || !port.quays.includes(i)) continue;
      const water = waterFrom(port.i);
      for (const p of ports) if (water.has(p.i)) { sailed.add(p.i); p.quays.forEach(add); }
    }
    for (const { j, d } of grid.neighbors(i)) {
      if (j === undefined || seen.has(j)) continue;
      const byLane = (lanes[i] || lanes[j]) && (lanes[i] || roadLike(i)) && (lanes[j] || roadLike(j));
      if (!byLane && !(roadLike(i) && roadLike(j)) && !(alongRiver(state.map, i, d) && hasRiver(state.map, j))) continue;
      add(j);
    }
  }
  return seen;
}
// Vägen hem till sätet från varje sammanknuten boning, ruta för ruta: { boningens id: [boningens ruta … sätets ruta] }. Den kortaste, med samma
// regler som connectedTiles (väg, flod, sjöväg, och över vattnet mellan egna hamnar). Till linjerna på jordgloben (Gustafs val 2026-12-24). I vyn
// kan vägen gå genom outforskat: då hoppar listan över gluggen där den är som smalast (world.loose säger vilka som saknar förbindelse).
// goal: en annan egen boning att räkna vägarna till (handelns linjer)
export function homeRoutes(world, seat, goal = null) {
  const { map } = world, grid = gridOf(map), roads = roadsOf(world), lanes = lanesOf(world), N = map.terrain.length, own = world.cities.filter(c => c.owner === seat), capital = goal ?? own.find(c => isCapital(world.cities, c)), out = {};
  if (!capital) return out;
  const tileOf = c => grid.index(c.q, c.r), ownTiles = new Set(own.map(tileOf)), foreign = new Set(world.cities.filter(c => c.owner !== seat).map(tileOf));
  const roadLike = i => ownTiles.has(i) || (!!roads[i] && !foreign.has(i)), sea = i => isSea(map.terrain[i]);
  const quays = new Map(Object.keys(harborsOf(world)).map(Number).filter(i => harborOwner(world, i) === seat)
    .map(i => [i, new Set([...grid.neighbors(i).map(({ j }) => j).filter(j => ownTiles.has(j)), harborShore(world, i)].filter(j => j != null && roadLike(j)))]));
  // Vattenrutor finns i två slag: i på en sjöväg och i + N på väg mellan hamnar, så att man inte byter mellan dem ute på vattnet
  const next = function* (i) {
    for (const { j, d } of grid.neighbors(i % N)) {
      if (j === undefined) continue;
      if (i >= N) { if (sea(j)) yield j + N; else if (quays.get(i - N)?.has(j)) yield j; }
      else if (sea(i)) { if (sea(j) ? lanes[j] : roadLike(j)) yield j; }
      else if (sea(j)) { if (lanes[j] && roadLike(i)) yield j; if (quays.get(j)?.has(i)) yield j + N; }
      else if ((roadLike(i) && roadLike(j)) || (alongRiver(map, i, d) && hasRiver(map, j))) yield j;
    }
  };
  const spread = start => {   // ruta -> rutan före, på vägen från start
    const back = new Map([[start, null]]);
    for (const i of back.keys()) for (const j of next(i)) if (!back.has(j)) back.set(j, i);
    return back;
  };
  const trail = (back, i) => { const list = []; for (; i != null; i = back.get(i)) list.push(i % N); return list; };
  const home = spread(tileOf(capital)), wrap = grid.wrapWidth || 0, place = i => { const c = grid.coord(i); return grid.pos(c.q, c.r); };
  for (const c of own) {
    if (c === capital) continue;
    const start = tileOf(c);
    if (home.has(start)) { out[c.id] = trail(home, start); continue; }
    if (goal ? !world.links || world.links[c.id] !== world.links[goal.id] : !world.loose || world.loose.includes(c.id)) continue;
    const near = spread(start), ends = [...home.keys()].filter(i => i < N && !sea(i)).map(i => [i, place(i)]);
    let best = null;
    for (const a of near.keys()) {
      if (a >= N || sea(a)) continue;
      const p = place(a);
      for (const [b, q] of ends) { let dx = p.x - q.x; if (wrap) dx -= wrap * Math.round(dx / wrap); const far = Math.hypot(dx, p.z - q.z); if (!best || far < best.far) best = { a, b, far }; }
    }
    if (best) out[c.id] = [...trail(near, best.a).reverse(), ...trail(home, best.b)];
  }
  return out;
}
// Spelarens boningar (id) utan förbindelse med sätet; tomt i äldre spel
export function looseCities(state, seat) {
  const own = state.cities.filter(c => c.owner === seat);
  if (own.length < 2) return [];
  const grid = gridOf(state.map), linked = connectedTiles(state, seat);
  return own.filter(c => !linked.has(grid.index(c.q, c.r))).map(c => c.id);
}

// Vilka egna boningar som hänger ihop: { boningens id: grupp }, samma grupp = förbindelse. Räknas på servern (vyn: links)
export function cityLinks(state, seat) {
  const own = state.cities.filter(c => c.owner === seat), grid = gridOf(state.map), out = {};
  for (const c of own) {
    if (out[c.id] != null) continue;
    const linked = connectedTiles(state, seat, c);
    for (const d of own) if (linked.has(grid.index(d.q, d.r))) out[d.id] ??= c.id;
  }
  return out;
}
export const linksOf = (world, seat) => world.links ?? cityLinks(world, seat);
