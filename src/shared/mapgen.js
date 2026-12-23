// Kartgenerator. Deterministisk: samma seed, form och storlek ger alltid samma karta,
// i webbläsaren och på servern.
//
// Karta: { mapVersion, shape, size, width, height, wrapX, seed, terrain, rivers, resources }
//   width, height: rutor i sidled och höjdled; wrapX: kartan går runt öster–väster (grid.js)
//   terrain: terrängnamn per ruta, i rutnätets ordning (rad för rad)
//   rivers:  { rutindex: [riktning, …] } – rutor med flod och åt vilka grannar (index i DIRS)
//            floden fortsätter: till flodrutorna före och efter, och ut i havet vid mynningen
//   resources: { rutindex: resurs } – resurser (resources.js), högst en per ruta

import { gridOf } from "./grid.js";
import { makeRng, makeNoise, fbm } from "./rng.js";
import { TERRAIN, FEATURES, SEA, BLOCKER, isPassable, isSea, terrainInfo } from "./terrain.js";
import { RESOURCES } from "./resources.js";

export const MAP_VERSION = 6;   // 2: floder, 3: rektangel som går runt öster–väster, 4: kustvatten, 5: öken, 6: mer variation
// Terrängtyperna finns i terrain.js
export const TERRAINS = Object.keys(TERRAIN);
export { isPassable };

// Storlekar: bredd och höjd i rutor. Kartan går runt öster–väster; norr och söder tar slut.
// startDistance: hur långt isär två spelare minst börjar, i rutor, per antal spelare. Nära det kartan rymmer: blir det trängre
// skapas en annan karta (Gustafs önskemål 2026-12-19)
// maxPlayers: hur många spelare kartan rymmer (Gustafs beslut 2026-12-09: liten 2, mellan 4, stor 6)
export const MAP_SIZES = {
  small: { width: 18, height: 12, startDistance: { 2: 11 }, maxPlayers: 2 },    // 216 rutor
  medium: { width: 28, height: 17, startDistance: { 2: 16, 3: 12, 4: 10 }, maxPlayers: 4 },  // 476 rutor (förr 24 × 15)
  large: { width: 36, height: 22, startDistance: { 2: 20, 3: 15, 4: 13, 5: 11, 6: 10 }, maxPlayers: 6 },   // 792 rutor (förr 30 × 18)
};

// Hur många spelare ett parti kan ha (högst MAP_SIZES[size].maxPlayers)
export const PLAYER_COUNTS = [2, 3, 4, 5, 6];

// Höjden för en kontinent. cx och half: kontinentens mitt i öster–väster och halva bredden på världsdelen den ligger i (hela kartan
// för Pangea). Ger en funktion: rutindex -> höjd, som sjunker mot kanten.
// Mer variation mellan kartorna (Gustafs önskemål 2026-12-09): varje karta slumpar kontinentens läge i
// nord–syd, hur avlång och vriden den är, hur flikig kusten är (brusets skala och styrka, hur brant landet
// sluttar mot havet), en förvrängning av formen och några utbuktningar (halvöar) och inbuktningar (vikar).
function continent(rng, grid, cx = 0, half = grid.half.x) {
  const noise = makeNoise(rng), warp = makeNoise(rng);
  const R = (a, b) => a + rng() * (b - a);
  const cz = R(-0.12, 0.12), ang = R(0, Math.PI), stretch = R(0.7, 1.4);
  const freq = R(0.11, 0.22), rough = R(0.8, 1.4), fall = R(1.8, 3.4), edge = R(0.5, 0.8), bend = R(0.15, 0.5);
  const bumps = Array.from({ length: 2 + Math.floor(rng() * 4) }, () => {
    const a = R(0, Math.PI * 2), d = R(0.35, 0.8);
    return { u: Math.cos(a) * d, v: Math.sin(a) * d * 0.8, r: R(0.15, 0.35), h: rng() < 0.6 ? R(0.12, 0.3) : -R(0.15, 0.35) };
  });
  const cos = Math.cos(ang), sin = Math.sin(ang), around = 2 * grid.half.x;
  return i => {
    const { q, r } = grid.coord(i);
    const p = grid.pos(q, r), z = p.z;
    const x = cx ? p.x - cx - around * Math.round((p.x - cx) / around) : p.x;   // närmaste vägen runt jorden, så att sömmen inte syns
    // läge i förhållande till kontinentens mitt (1 vid kanten), förvrängt så att formen inte blir en ren ellips
    let u = x / half, v = z / grid.half.z - cz;
    u += (fbm(warp, x * 0.09 + 7.1, z * 0.09 + 3.3) - 0.5) * bend;
    v += (fbm(warp, x * 0.09 + 31.7, z * 0.09 + 17.9) - 0.5) * bend;
    const ru = (u * cos + v * sin) / stretch, rv = (v * cos - u * sin) * stretch;
    let e = fbm(noise, x * freq + 3.7, z * freq + 1.3) * rough - Math.pow(Math.hypot(ru, rv), fall) * edge;
    for (const b of bumps) e += b.h * Math.exp(-((u - b.u) ** 2 + (v - b.v) ** 2) / (b.r * b.r));
    return e;
  };
}

// Världens form. Varje form ger en höjdkarta; resten (terräng, kontroller) är gemensamt.
// Nya former (t.ex. ögrupper) läggs till här.
//   count(rng, size)      antal landmassor (utelämnad: 1)
//   elevation(rng, grid, count)  en höjdfunktion per landmassa; allt annat land blir hav
//   waterShare            andelen hav
//   sizes                 kartstorlekar formen finns i (utelämnad: alla)
//   smallest              per antal landmassor: minsta andel av landet som den minsta landmassan får ha
//   startDistance         egna minsta avstånd mellan spelarna, per storlek och antal (annars MAP_SIZES)
export const MAP_SHAPES = {
  // En stor kontinent
  pangea: {
    elevation: (rng, grid) => [continent(rng, grid)],
    waterShare: rng => 0.44 + rng() * 0.14,   // 42–56 % land
  },
  // Två eller tre kontinenter, var och en formad som Pangea (Gustafs önskemål 2026-12-20). De får skilja sig mycket i storlek, spelarna delas
  // jämnt mellan dem, och på ungefär hälften av kartorna går det att ta sig över via kustvatten; annars är det öppet hav emellan.
  continents: {
    sizes: ["medium", "large"],
    // två kontinenter på mellanstor karta; på stor två eller tre, lika ofta (Gustafs beslut 2026-12-20)
    count: (rng, size) => (size === "large" && rng() < 0.5 ? 3 : 2),
    elevation(rng, grid, count) {
      // varje kontinent får sin del av jordens omkrets, och var den första ligger slumpas
      const parts = count === 2 ? [0.28 + rng() * 0.44] : Array.from({ length: 3 }, () => 0.7 + rng() * 0.6);
      if (count === 2) parts.push(1 - parts[0]);
      const total = parts.reduce((x, y) => x + y, 0), around = 2 * grid.half.x;
      let at = rng() * around || 1;
      return parts.map(p => {
        const wide = p / total * around, mid = at + wide / 2;
        at += wide;
        return continent(rng, grid, mid, wide / 2);
      });
    },
    waterShare: rng => 0.48 + rng() * 0.12,
    smallest: { 2: 0.25, 3: 0.18 },
    startDistance: { medium: { 2: 16, 3: 10, 4: 8 }, large: { 2: 20, 3: 13, 4: 11, 5: 10, 6: 8 } },
  },
};
export const shapeFits = (shape, size) => !MAP_SHAPES[shape]?.sizes || MAP_SHAPES[shape].sizes.includes(size);

export function generateMap({ seed, shape = "pangea", size = "medium" }) {
  const shapeDef = MAP_SHAPES[shape], sizeDef = MAP_SIZES[size];
  if (!shapeDef) throw new Error("Okänd kartform: " + shape);
  if (!sizeDef) throw new Error("Okänd kartstorlek: " + size);
  if (!shapeFits(shape, size)) throw new Error("Formen kräver en större karta");
  // Kontinenter: hur många, och vilka som har kustväg till varandra. Avgörs av fröet och inte per försök, så att andelarna stämmer
  const plan = makeRng((seed ^ 0x5bd1e995) >>> 0), count = shapeDef.count?.(plan, size) ?? 1, group = count > 1 ? linkGroups(plan, count) : null;
  for (let attempt = 0; attempt < 200; attempt++) {
    const s = ((seed >>> 0) + attempt * 7919) >>> 0;
    const grid = gridOf({ width: sizeDef.width, height: sizeDef.height, wrapX: true });
    const made = tryGenerate(s, grid, shapeDef, count, group);
    if (made) {
      const rivers = makeRivers(s, grid, made.terrain, made.elev);
      const resources = placeResources(s, grid, made.terrain);
      return {
        mapVersion: MAP_VERSION, shape, size, width: grid.width, height: grid.height, wrapX: true,
        seed: s, terrain: made.terrain, rivers, resources,
      };
    }
  }
  throw new Error("Kunde inte skapa en karta");
}

// Landtyper i den ordning de prövas när kartan skapas (polernas typ läggs på efteråt)
const LAND_TYPES = Object.keys(TERRAIN).filter(t => !TERRAIN[t].sea && !TERRAIN[t].place?.poleRows);

const quantile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)))];

// Sammanhängande områden av rutor som uppfyller `ok`. Ger komponent-id per ruta och storlekar.
function components(grid, ok) {
  const comp = new Array(grid.count).fill(-1), sizes = [];
  for (let i = 0; i < grid.count; i++) {
    if (comp[i] !== -1 || !ok(i)) continue;
    const id = sizes.length, stack = [i];
    comp[i] = id;
    let n = 0;
    while (stack.length) {
      const c = stack.pop(); n++;
      for (const { j } of grid.neighbors(c)) {
        if (j !== undefined && comp[j] === -1 && ok(j)) { comp[j] = id; stack.push(j); }
      }
    }
    sizes.push(n);
  }
  const main = sizes.length ? sizes.indexOf(Math.max(...sizes)) : -1;
  return { comp, sizes, main };
}

// De n största områdena ur components(), störst först
const largest = ({ sizes }, n) => sizes.map((_, id) => id).sort((a, b) => sizes[b] - sizes[a] || a - b).slice(0, n);

// Håller kontinenterna isär: land för nära en annan kontinent blir hav, tills minst gap(a, b) havsrutor skiljer dem.
// Av två rutor som ligger för nära försvinner den lägsta.
function splitLand(grid, isLand, owner, elev, gap) {
  const land = grid.indices().filter(i => isLand[i]), at = land.map(i => grid.coord(i)), pairs = [];
  land.forEach((i, k) => { for (let l = k + 1; l < land.length; l++) { const j = land[l]; if (owner[i] !== owner[j] && grid.dist(at[k], at[l]) <= gap(owner[i], owner[j])) pairs.push([i, j]); } });
  pairs.sort((x, y) => Math.min(elev[x[0]], elev[x[1]]) - Math.min(elev[y[0]], elev[y[1]]));
  for (const [i, j] of pairs) if (isLand[i] && isLand[j]) isLand[elev[i] <= elev[j] ? i : j] = false;
}

// Vilka kontinenter som ska ha kustväg till varandra: ett gruppnummer per kontinent. Varje par hör ihop på ungefär hälften av
// kartorna; med tre räcker det att gå via den tredje, därför lägre chans per sund
function linkGroups(rng, count) {
  const group = Array.from({ length: count }, (_, k) => k);
  for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) if (rng() < (count === 2 ? 0.5 : 0.4)) { const from = group[b]; group.forEach((g, k) => { if (g === from) group[k] = group[a]; }); }
  return group;
}
// Stämmer kartan med grupperna: går det att ta sig mellan två kontinenter bara via kustvatten precis när de hör ihop?
function linksMatch(grid, terrain, owner, group) {
  const part = components(grid, i => !!TERRAIN[terrain[i]].place?.coast || isPassable(terrain[i]));
  const coast = group.map((_, k) => new Set(grid.indices().filter(i => owner[i] === k && isPassable(terrain[i])).map(i => part.comp[i])));
  return coast.every(c => c.size === 1) && group.every((g, a) => group.every((h, b) => (g === h) === ([...coast[a]][0] === [...coast[b]][0])));
}

function tryGenerate(seed, grid, shapeDef, masses = 1, group = null) {
  const all = grid.indices();
  const rng = makeRng(seed);
  const parts = shapeDef.elevation(rng, grid, masses);
  const moistNoise = makeNoise(rng);
  const tempNoise = makeNoise(rng);   // (efter de andra, så att höjd och fukt blir som förut)

  const heights = parts.map(f => all.map(f));
  const elev = all.map(i => Math.max(...heights.map(h => h[i])));
  const at = i => { const { q, r } = grid.coord(i); return grid.pos(q, r); };
  const moist = all.map(i => { const { x, z } = at(i); return fbm(moistNoise, x * 0.22 + 50.5, z * 0.22 + 20.5); });
  // Temperatur: 0 vid polerna, 1 vid ekvatorn, med lite variation så att gränserna slingrar sig
  const temp = all.map(i => {
    const { x, z } = at(i);
    const t = 1 - Math.abs(z) / grid.half.z + (fbm(tempNoise, x * 0.2 + 9.1, z * 0.2 + 4.7) - 0.5) * 0.3;
    return Math.max(0, Math.min(1, t));
  });
  const border = all.map(i => grid.edgeDist(i) === 0);   // norra och södra kanten är alltid hav (eller is)

  // Land eller hav, med tröskel som andel så att alla kartor får ungefär lika mycket land
  const inner = all.filter(i => !border[i]);
  const waterShare = typeof shapeDef.waterShare === "function" ? shapeDef.waterShare(rng) : shapeDef.waterShare;
  const waterT = quantile(inner.map(i => elev[i]).sort((a, b) => a - b), waterShare);
  let isLand = all.map(i => !border[i] && elev[i] >= waterT);

  const owner = all.map(i => heights.findIndex(h => h[i] === elev[i]));   // kontinenten varje ruta hör till
  if (group) splitLand(grid, isLand, owner, elev, (a, b) => (group[a] === group[b] ? 1 : 3));
  const land = components(grid, i => isLand[i]), keep = largest(land, masses);
  isLand = isLand.map((l, i) => l && keep.includes(land.comp[i]));
  const kept = keep.map(id => land.sizes[id]);
  if (kept.length < masses || kept.at(-1) < kept.reduce((a, b) => a + b, 0) * (shapeDef.smallest?.[masses] ?? 0)) return null;
  const landIdx = inner.filter(i => isLand[i]);
  if (landIdx.length < inner.length * (1 - waterShare) * (masses > 1 ? 0.8 : 0.9)) return null;   // landmassorna är nästan allt land

  // Landets typer fördelas efter höjd, fukt och temperatur, enligt `place` i terrain.js. Höjd
  // och fukt räknas som andel av landet (0 = lägst/torrast, 1 = högst/blötast), så att alla
  // kartor får ungefär lika mycket av varje typ; temperaturen efter avståndet till polerna.
  const share = values => {
    const order = [...landIdx].sort((a, b) => values[a] - values[b]);
    const out = new Map();
    order.forEach((i, n) => out.set(i, n / order.length));
    return out;
  };
  const elevShare = share(elev), moistShare = share(moist);
  const inRange = (v, range) => !range || (v >= range[0] && (v < range[1] || range[1] >= 1));
  const fallback = LAND_TYPES.find(t => TERRAIN[t].place?.fallback) ?? LAND_TYPES.find(t => isPassable(t));
  const landType = i => LAND_TYPES.find(t => {
    const p = TERRAIN[t].place;
    return p && !p.fallback && !p.poleRows && inRange(elevShare.get(i), p.elevation)
      && inRange(moistShare.get(i), p.moisture) && inRange(temp[i], p.temperature);
  }) ?? fallback;

  const terrain = all.map(i => (isLand[i] ? landType(i) : SEA));
  // Polerna: havet närmast norra och södra kanten blir t.ex. is
  for (const [t, def] of Object.entries(TERRAIN)) {
    const rows = def.place?.poleRows;
    if (rows) all.forEach(i => { if (isSea(terrain[i]) && grid.edgeDist(i) < rows) terrain[i] = t; });
  }

  // Allt land man kan gå på (på samma kontinent) ska hänga ihop, så att inga områden stängs in av berg
  const walk = components(grid, i => isPassable(terrain[i]));
  const passableCount = walk.sizes.reduce((a, b) => a + b, 0);
  const open = largest(walk, masses);
  if (open.length < masses || open.reduce((n, id) => n + walk.sizes[id], 0) < passableCount * 0.98) return null;
  // ett område per kontinent: två stora på samma, delade av berg, duger inte
  if (new Set(open.map(id => land.comp[walk.comp.indexOf(id)])).size < masses) return null;
  // Rutor som ändå är instängda (högst 2 %) blir berg, så att all gångbar mark hänger ihop
  all.forEach(i => { if (isPassable(terrain[i]) && !open.includes(walk.comp[i])) terrain[i] = BLOCKER; });

  makeLakes(seed, grid, terrain, elevShare, masses);
  makeCoast(grid, terrain);
  if (group && !linksMatch(grid, terrain, owner, group)) return null;
  return { terrain, elev };
}

// Kustvatten (typen med place.coast i terrain.js): havsrutor intill land. Is räknas inte som land; sjöar påverkas inte.
function makeCoast(grid, terrain) {
  const coast = Object.keys(TERRAIN).find(t => TERRAIN[t].place?.coast);
  if (!coast) return;
  const isLand = j => j !== undefined && !isSea(terrain[j]) && !TERRAIN[terrain[j]]?.place?.poleRows;
  const near = grid.indices().filter(i => terrain[i] === SEA && grid.neighbors(i).some(({ j }) => isLand(j)));
  for (const i of near) terrain[i] = coast;
}

// Sjöar (typen med place.lakes i terrain.js): vatten som är instängt av land blir sjö, och några
// små sjöar läggs i låglandet en bit från kusten. En sjö får aldrig stänga in land man kan gå på.
// Egen slump, så att resten av kartan blir densamma.
function makeLakes(seed, grid, terrain, elevShare, masses = 1) {
  const lake = Object.keys(TERRAIN).find(t => TERRAIN[t].place?.lakes);
  if (!lake) return;
  const rule = TERRAIN[lake].place.lakes;
  const all = grid.indices();
  const rng = makeRng((seed ^ 0x3c6ef372) >>> 0);

  // 1. Vatten som inte hänger ihop med världshavet. Världshavet är den största vattenytan och
  //    allt vatten som når polerna (raderna närmast isen).
  const water = components(grid, i => terrain[i] === SEA);
  const ocean = new Set([water.main, ...all.filter(i => terrain[i] === SEA && grid.edgeDist(i) <= 1).map(i => water.comp[i])]);
  all.forEach(i => { if (terrain[i] === SEA && !ocean.has(water.comp[i])) terrain[i] = lake; });

  // 2. Små sjöar i låglandet, minst två rutor från kusten och inte intill annat vatten
  const nearWater = i => grid.neighbors(i).some(({ j }) => j === undefined || isSea(terrain[j]));
  const coastDist = i => (isSea(terrain[i]) ? 0 : nearWater(i) ? 1 : 2);
  const connected = () => { const w = components(grid, i => isPassable(terrain[i])); return w.sizes.length === masses; };
  const land = all.filter(i => !isSea(terrain[i]) && TERRAIN[terrain[i]]?.passable);
  const want = Math.round(land.length / rule.landPerLake);
  const candidates = land
    .filter(i => coastDist(i) >= 2 && (elevShare.get(i) ?? 1) < 0.45 && terrain[i] !== BLOCKER)
    .map(i => ({ i, score: rng() }))
    .sort((a, b) => a.score - b.score)
    .map(c => c.i);
  let made = 0;
  for (const start of candidates) {
    if (made >= want) break;
    if (!isPassable(terrain[start]) || nearWater(start)) continue;
    const size = rule.size[0] + Math.floor(rng() * (rule.size[1] - rule.size[0] + 1));
    const tiles = [start];
    while (tiles.length < size) {
      const next = tiles.flatMap(t => grid.neighbors(t).map(n => n.j))
        .find(j => j !== undefined && !tiles.includes(j) && isPassable(terrain[j]) && !nearWater(j));
      if (next === undefined) break;
      tiles.push(next);
    }
    const before = tiles.map(t => terrain[t]);
    tiles.forEach(t => { terrain[t] = lake; });
    if (!connected()) { tiles.forEach((t, k) => { terrain[t] = before[k]; }); continue; }   // stängde in land
    made++;
  }
}

// Floder: börjar långt inne i landet, gärna högt, och rinner mot havet – aldrig bort från det –
// med slingor genom den lägsta marken tills de fått ungefär den längd de lottats. Når de en
// annan flod rinner de ihop med den.
// Hur många och hur långa styrs av FEATURES.river i terrain.js. Egen slump, så att
// terrängen blir densamma som utan floder.
// Strör ut resurserna enligt resources.js. Egen slump (från kartans seed), så att resten av
// kartan blir densamma som innan resurser fanns.
function placeResources(seed, grid, terrain) {
  const rng = makeRng((seed ^ 0x7e5a11d) >>> 0);
  const nearLand = i => grid.neighbors(i).some(({ j }) => j !== undefined && !isSea(terrain[j]));
  const out = {};
  for (let i = 0; i < grid.count; i++) {
    for (const [id, r] of Object.entries(RESOURCES)) {
      const { terrains = [], chance = 0, coast = false, always = false } = r.place ?? {};
      if (always || !terrains.includes(terrain[i]) || (coast && !nearLand(i))) continue;   // always: följer terrängen
      if (rng() < (typeof chance === "number" ? chance : chance[terrain[i]] ?? 0)) { out[i] = id; break; }
    }
  }
  return out;
}

function makeRivers(seed, grid, terrain, elev) {
  const rule = FEATURES.river?.place;
  if (!rule) return {};
  const all = grid.indices();
  const rng = makeRng((seed ^ 0x7a3c19) >>> 0);
  // floder rinner genom all land utom typer med rivers: false (berg; där kan de bara börja); hav och sjöar är mynningar
  const canFlow = i => i !== undefined && !isSea(terrain[i]) && TERRAIN[terrain[i]].rivers !== false;
  const nb = i => grid.neighbors(i);

  // Avstånd till havet för varje landruta
  const seaDist = all.map(i => (isSea(terrain[i]) ? 0 : Infinity));
  const queue = all.filter(i => seaDist[i] === 0);
  for (let k = 0; k < queue.length; k++) {
    for (const n of nb(queue[k])) {
      if (n.j !== undefined && seaDist[n.j] === Infinity) { seaDist[n.j] = seaDist[queue[k]] + 1; queue.push(n.j); }
    }
  }

  const land = all.filter(i => !isSea(terrain[i]));
  const want = Math.max(1, Math.round(land.length / rule.landPerRiver));
  const [minLen, maxLen] = rule.length;

  // Källor: rutor långt från havet, högst först, med lite slump så att varje karta blir olika
  const deepest = Math.max(...land.filter(canFlow).map(i => seaDist[i]));
  const sources = land
    .filter(i => canFlow(i) && seaDist[i] >= Math.max(2, Math.ceil(deepest * 0.6)))
    .map(i => ({ i, score: elev[i] + rng() * 0.15 }))
    .sort((a, b) => b.score - a.score)
    .map(c => c.i);

  const rivers = {};
  const link = (i, d) => { if (!(rivers[i] ?? []).includes(d)) rivers[i] = [...(rivers[i] ?? []), d]; };
  let made = 0;
  for (const src of sources) {
    if (made >= want) break;
    if (rivers[src] || nb(src).some(n => rivers[n.j] && canFlow(n.j))) continue;   // inte för nära en annan flod
    const path = [src], seen = new Set([src]);
    const target = minLen + Math.floor(rng() * (maxLen - minLen + 1));   // ungefär så lång vill floden bli
    let end = null;   // sista steget: ut i havet eller in i en annan flod
    while (path.length <= maxLen) {
      const cur = path[path.length - 1];
      const around = nb(cur).filter(n => n.j !== undefined);
      const out = around.find(n => isSea(terrain[n.j])) ?? (path.length >= minLen ? around.find(n => rivers[n.j] && canFlow(n.j)) : null);
      if (out) { end = out; break; }
      // nästa steg: inte längre från havet, inte intill flodens tidigare rutor, lägsta marken
      const next = around
        .filter(n => canFlow(n.j) && !rivers[n.j] && !seen.has(n.j) && seaDist[n.j] <= seaDist[cur]
          && !path.slice(0, -1).some(p => nb(p).some(m => m.j === n.j)))
        // så länge floden är kortare än den vill bli slingrar den sig hellre längs kusten än rakt ut
        .map(n => {
          const sideways = seaDist[n.j] === seaDist[cur];
          const wantLonger = path.length + seaDist[cur] < target;
          return { ...n, score: elev[n.j] + (sideways === wantLonger ? 0 : 0.3) + rng() * 0.05 };
        })
        .sort((a, b) => a.score - b.score)[0];
      if (!next) break;
      path.push(next.j);
      seen.add(next.j);
    }
    if (!end || path.length < minLen) continue;
    // Varje flodruta får riktningarna floden fortsätter åt, både uppströms och nedströms
    path.forEach((i, k) => {
      const d = k + 1 < path.length ? nb(i).find(n => n.j === path[k + 1]).d : end.d;
      link(i, d);
      if (k + 1 < path.length) link(path[k + 1], (d + 3) % 6);
      else if (rivers[end.j]) link(end.j, (d + 3) % 6);   // mynnar i en annan flod
    });
    // börjar floden intill ett berg rinner den fram ur berget, som ett vattenfall (Gustafs beslut 2026-12-23)
    const high = nb(src).filter(n => n.j !== undefined && terrain[n.j] === "mountain" && !rivers[n.j]).sort((a, b) => elev[b.j] - elev[a.j])[0];
    if (high) { link(src, high.d); link(high.j, (high.d + 3) % 6); }
    made++;
  }
  return rivers;
}

// Minsta avstånd (rutor) mellan två spelare vid start, efter kartans storlek och antalet spelare (Gustafs önskemål 2026-12-19)
const START_TRIALS = 24;
export function startDistance(map, players) {
  return (MAP_SHAPES[map.shape]?.startDistance?.[map.size] ?? MAP_SIZES[map.size]?.startDistance)?.[players] ?? 6;
}

// Startplatser för spelarna: rutor där man får börja (startTile) med bra mark runt omkring, så
// långt isär som möjligt (runt jorden räknas den kortaste vägen). Används när ett parti skapas.
// Ger null om kartan inte rymmer så många spelare.
// relax: så många rutor under startDistance som ändå godtas (createGame, om ingen karta räckte)
export function findStartPositions(map, players, seed = map.seed, relax = 0) {
  const grid = gridOf(map);
  const rng = makeRng(seed ^ 0x51a7);
  const candidates = [];
  for (let i = 0; i < grid.count; i++) {
    if (!TERRAIN[map.terrain[i]]?.startTile || grid.edgeDist(i) < 2) continue;
    let passable = 0, score = 0;
    for (const { j } of grid.neighbors(i)) {
      const t = j === undefined ? undefined : map.terrain[j];
      if (isPassable(t)) passable++;
      score += terrainInfo(t).startValue ?? 0;
    }
    if (passable >= 4) candidates.push({ i, score });
  }
  if (candidates.length < players) return null;

  // Avstånden mellan alla möjliga startrutor
  const n = candidates.length, at = candidates.map(c => grid.coord(c.i));
  const dist = at.map(a => at.map(b => grid.dist(a, b)));
  const nearest = (pick, k, c) => pick.reduce((m, o, l) => (l === k ? m : Math.min(m, dist[c][o])), Infinity);
  const spread = pick => Math.min(...pick.map((c, k) => nearest(pick, k, c)));
  // Flera kontinenter: spelarna delas jämnt mellan dem (Gustafs beslut 2026-12-20), den största får den som blir över.
  // home: kontinenten för varje plats i pick; may: om en startruta får användas för platsen
  const parts = MAP_SHAPES[map.shape]?.sizes ? components(grid, i => isPassable(map.terrain[i])) : null;
  const home = parts && largest(parts, parts.sizes.length), may = (k, c) => !home || parts.comp[candidates[c].i] === home[k % home.length];
  if (home && Array.from({ length: players }, (_, k) => candidates.filter((_, c) => may(k, c)).length).some(m => m < Math.ceil(players / home.length))) return null;
  // Från flera slumpade lägen: flytta en spelare i taget dit hen får längst till närmaste granne, så länge det blir bättre
  let widest = 0;
  const tries = [];
  for (let trial = 0; trial < START_TRIALS; trial++) {
    const pick = [];
    while (pick.length < players) { const c = Math.floor(rng() * n); if (!pick.includes(c) && may(pick.length, c)) pick.push(c); }
    for (let better = true, round = 0; better && round < 30; round++) {
      better = false;
      for (let k = 0; k < players; k++) {
        let far = nearest(pick, k, pick[k]), to = pick[k];
        for (let c = 0; c < n; c++) { if (!may(k, c)) continue; const d = nearest(pick, k, c); if (d > far) { far = d; to = c; } }
        if (to !== pick[k]) { pick[k] = to; better = true; }
      }
    }
    const d = spread(pick);
    widest = Math.max(widest, d);
    tries.push({ pick, d });
  }
  const needed = startDistance(map, players) - relax;
  if (widest < needed) return null;   // en annan karta i stället
  // Bland lägena som är högst en ruta sämre än det bästa: den bästa marken, så att inte alla alltid hamnar ytterst på uddarna
  const enough = Math.max(needed, widest - 1);
  let best = null;
  for (const { pick, d } of tries) {
    if (d < enough) continue;
    for (let k = 0; k < players; k++) {
      let top = candidates[pick[k]].score, to = pick[k];
      for (let c = 0; c < n; c++) if (candidates[c].score > top && may(k, c) && nearest(pick, k, c) >= enough) { top = candidates[c].score; to = c; }
      pick[k] = to;
    }
    const score = pick.reduce((sum, c) => sum + candidates[c].score, 0);
    if (!best || score > best.score) best = { pick, score };
  }
  return best.pick.map(c => at[c]);
}
