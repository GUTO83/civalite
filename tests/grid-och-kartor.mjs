import { gridOf } from "../src/shared/grid.js";
import { generateMap, findStartPositions } from "../src/shared/mapgen.js";
import { isPassable, isSea } from "../src/shared/terrain.js";
import { DIRS } from "../src/shared/hex.js";

// 1. Rutnätet: grannar åt båda hållen, runt sömmen, avstånd symmetriskt
for (const g of [gridOf({ width: 24, height: 15, wrapX: true }), gridOf({ radius: 9 })]) {
  let bad = 0, seam = 0;
  for (let i = 0; i < g.count; i++) {
    const { q, r } = g.coord(i);
    if (g.index(q, r) !== i) bad++;
    for (const { d, j } of g.neighbors(i)) {
      if (j === undefined) continue;
      if (!g.neighbors(j).some(n => n.d === (d + 3) % 6 && n.j === i)) bad++;
      if (g.dist(g.coord(i), g.coord(j)) !== 1) bad++;
      if (g.kind === "rect" && Math.abs((i % g.width) - (j % g.width)) > 1) seam++;
    }
  }
  for (let k = 0; k < 2000; k++) {
    const a = g.coord(Math.floor(Math.random() * g.count)), b = g.coord(Math.floor(Math.random() * g.count));
    if (g.dist(a, b) !== g.dist(b, a)) bad++;
  }
  console.log(g.kind, { tiles: g.count, bad, seamLinks: seam });
}

// 2. Kartor: deterministiska, ett sammanhängande land, gångbar mark hänger ihop, hav vid sömmen och polerna
for (const size of ["small", "medium", "mediumlarge", "large"]) {
  let fails = 0, land = 0, n = 0, seamLand = 0, starts = { 2: 0, 3: 0, 4: 0 }, mix = {};
  for (let s = 1; s <= 200; s++) {
    const m = generateMap({ seed: s * 1000003, shape: "pangea", size });
    const g = gridOf(m);
    if (JSON.stringify(m) !== JSON.stringify(generateMap({ seed: s * 1000003, shape: "pangea", size }))) fails++;
    const comps = ok => { const seen = new Set(); let c = 0; for (let i = 0; i < g.count; i++) { if (seen.has(i) || !ok(i)) continue; c++; const st = [i]; seen.add(i); while (st.length) { const x = st.pop(); for (const { j } of g.neighbors(x)) if (j !== undefined && !seen.has(j) && ok(j)) { seen.add(j); st.push(j); } } } return c; };
    if (comps(i => !isSea(m.terrain[i]) && m.terrain[i] !== "ice") !== 1) fails++;
    if (comps(i => isPassable(m.terrain[i])) !== 1) fails++;
    for (let i = 0; i < g.count; i++) {
      const col = i % g.width, row = Math.floor(i / g.width);
      if (!isSea(m.terrain[i]) && m.terrain[i] !== "ice" && (col === 0 || col === g.width - 1)) seamLand++;
      if (m.terrain[i] !== "ice" && (row === 0 || row === g.height - 1)) fails++;
      if (m.terrain[i] === "ice" && row > 0 && row < g.height - 1) fails++;
      mix[m.terrain[i]] = (mix[m.terrain[i]] ?? 0) + 1;
    }
    land += m.terrain.filter(t => !isSea(t) && t !== "ice").length; n++;
    for (const p of [2, 3, 4]) if (findStartPositions(m, p)) starts[p]++;
  }
  const tot = Object.values(mix).reduce((a, b) => a + b, 0);
  console.log(size, { fails, landPerMap: Math.round(land / n), seamLandTiles: seamLand, startsOk200: starts, mix: Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, (v / tot * 100).toFixed(0) + "%"])) });
}
