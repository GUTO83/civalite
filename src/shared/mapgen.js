// Kartgenerator. Deterministisk: samma seed, form och storlek ger alltid samma karta,
// i webbläsaren och på servern.
//
// Karta: { mapVersion, shape, size, radius, seed, terrain }
//   terrain: terrängnamn per ruta, i hexesInRadius(radius)-ordning

import { hexesInRadius, hexDist, neighborCoords, key, toWorld } from "./hex.js";
import { makeRng, makeNoise, fbm } from "./rng.js";

export const MAP_VERSION = 1;
export const TERRAINS = ["water", "field", "forest", "hill", "mountain"];
export const isPassable = t => t !== "water" && t !== "mountain";

// Storlekar: radie i rutor från mitten
export const MAP_SIZES = {
  small: { radius: 7 },    // 169 rutor
  medium: { radius: 9 },   // 271 rutor
  large: { radius: 11 },   // 397 rutor
};

// Hur många spelare ett parti kan ha
export const PLAYER_COUNTS = [2, 3, 4];

// Världens form. Varje form ger en höjdkarta; resten (terräng, kontroller) är gemensamt.
// Nya former (t.ex. flera kontinenter, ögrupper) läggs till här.
export const MAP_SHAPES = {
  pangea: {
    // En stor kontinent: höjden sjunker mot kanten, och allt land utanför den största
    // landmassan blir hav.
    elevation(rng, radius) {
      const noise = makeNoise(rng);
      return h => {
        const { x, z } = toWorld(h.q, h.r);
        const d = hexDist(h, { q: 0, r: 0 }) / radius;
        return fbm(noise, x * 0.16 + 3.7, z * 0.16 + 1.3) - Math.pow(d, 2.6) * 0.62;
      };
    },
    waterShare: 0.32,
    singleLandmass: true,
  },
};

export function generateMap({ seed, shape = "pangea", size = "medium" }) {
  const shapeDef = MAP_SHAPES[shape], sizeDef = MAP_SIZES[size];
  if (!shapeDef) throw new Error("Okänd kartform: " + shape);
  if (!sizeDef) throw new Error("Okänd kartstorlek: " + size);
  for (let attempt = 0; attempt < 60; attempt++) {
    const s = ((seed >>> 0) + attempt * 7919) >>> 0;
    const terrain = tryGenerate(s, sizeDef.radius, shapeDef);
    if (terrain) return { mapVersion: MAP_VERSION, shape, size, radius: sizeDef.radius, seed: s, terrain };
  }
  throw new Error("Kunde inte skapa en karta");
}

// Uppslag från koordinat till index i terrain-listan
export function indexMap(radius) {
  const m = new Map();
  hexesInRadius(radius).forEach((h, i) => m.set(key(h.q, h.r), i));
  return m;
}

const quantile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)))];

// Sammanhängande områden av rutor som uppfyller `ok`. Ger komponent-id per ruta och storlekar.
function components(hexes, idx, ok) {
  const comp = new Array(hexes.length).fill(-1), sizes = [];
  hexes.forEach((h, i) => {
    if (comp[i] !== -1 || !ok(i)) return;
    const id = sizes.length, stack = [i];
    comp[i] = id;
    let n = 0;
    while (stack.length) {
      const c = stack.pop(); n++;
      for (const nb of neighborCoords(hexes[c].q, hexes[c].r)) {
        const j = idx.get(key(nb.q, nb.r));
        if (j !== undefined && comp[j] === -1 && ok(j)) { comp[j] = id; stack.push(j); }
      }
    }
    sizes.push(n);
  });
  const main = sizes.length ? sizes.indexOf(Math.max(...sizes)) : -1;
  return { comp, sizes, main };
}

function tryGenerate(seed, radius, shapeDef) {
  const hexes = hexesInRadius(radius);
  const idx = indexMap(radius);
  const rng = makeRng(seed);
  const elevAt = shapeDef.elevation(rng, radius);
  const moistNoise = makeNoise(rng);
  const center = { q: 0, r: 0 };

  const elev = hexes.map(elevAt);
  const moist = hexes.map(h => { const { x, z } = toWorld(h.q, h.r); return fbm(moistNoise, x * 0.22 + 50.5, z * 0.22 + 20.5); });
  const border = hexes.map(h => hexDist(h, center) >= radius);   // ytterkanten är alltid hav

  // Land eller hav, med tröskel som andel så att alla kartor får ungefär lika mycket land
  const inner = hexes.map((_, i) => i).filter(i => !border[i]);
  const waterT = quantile(inner.map(i => elev[i]).sort((a, b) => a - b), shapeDef.waterShare);
  let isLand = hexes.map((_, i) => !border[i] && elev[i] >= waterT);

  if (shapeDef.singleLandmass) {
    const land = components(hexes, idx, i => isLand[i]);
    isLand = isLand.map((l, i) => l && land.comp[i] === land.main);
  }
  const landIdx = inner.filter(i => isLand[i]);
  if (landIdx.length < inner.length * 0.5) return null;

  // Berg, kullar och skog fördelas efter höjd och fukt inom landet
  const landElev = landIdx.map(i => elev[i]).sort((a, b) => a - b);
  const mountainT = quantile(landElev, 0.93), hillT = quantile(landElev, 0.8);
  const flat = landIdx.filter(i => elev[i] < hillT);
  const forestT = quantile(flat.map(i => moist[i]).sort((a, b) => a - b), 0.65);

  const terrain = hexes.map((_, i) => {
    if (!isLand[i]) return "water";
    if (elev[i] >= mountainT) return "mountain";
    if (elev[i] >= hillT) return "hill";
    return moist[i] >= forestT ? "forest" : "field";
  });

  // Allt land man kan gå på ska hänga ihop, så att inga områden stängs in av berg
  const walk = components(hexes, idx, i => isPassable(terrain[i]));
  const passableCount = walk.sizes.reduce((a, b) => a + b, 0);
  if (walk.main < 0 || walk.sizes[walk.main] < passableCount * 0.98) return null;
  // Rutor som ändå är instängda (högst 2 %) blir berg, så att all gångbar mark hänger ihop
  hexes.forEach((_, i) => { if (isPassable(terrain[i]) && walk.comp[i] !== walk.main) terrain[i] = "mountain"; });

  return terrain;
}

// Startplatser för spelarna: fält med bra mark runt omkring, så långt isär som möjligt.
// Används när ett parti skapas. Ger null om kartan inte rymmer så många spelare.
export function findStartPositions(map, players, seed = map.seed) {
  const hexes = hexesInRadius(map.radius);
  const idx = indexMap(map.radius);
  const rng = makeRng(seed ^ 0x51a7);
  const center = { q: 0, r: 0 };
  const candidates = [];
  hexes.forEach((h, i) => {
    if (map.terrain[i] !== "field" || hexDist(h, center) > map.radius - 2) return;
    let passable = 0, score = 0;
    for (const nb of neighborCoords(h.q, h.r)) {
      const t = map.terrain[idx.get(key(nb.q, nb.r))];
      if (isPassable(t)) passable++;
      score += { field: 2, forest: 1.5, hill: 1.5, water: 0.5, mountain: 0 }[t];
    }
    if (passable >= 4) candidates.push({ i, score });
  });
  if (candidates.length < players) return null;

  const minNeeded = Math.max(4, Math.round(map.radius * (players === 2 ? 1.0 : 0.7)));
  let best = null;
  for (let trial = 0; trial < 400; trial++) {
    const pick = [];
    while (pick.length < players) {
      const c = candidates[Math.floor(rng() * candidates.length)];
      if (!pick.includes(c)) pick.push(c);
    }
    let minD = Infinity;
    for (let a = 0; a < pick.length; a++)
      for (let b = a + 1; b < pick.length; b++) minD = Math.min(minD, hexDist(hexes[pick[a].i], hexes[pick[b].i]));
    const score = pick.reduce((s, c) => s + c.score, 0);
    if (!best || minD > best.minD || (minD === best.minD && score > best.score)) best = { pick, minD, score };
  }
  if (best.minD < minNeeded) return null;
  return best.pick.map(c => ({ q: hexes[c.i].q, r: hexes[c.i].r }));
}
