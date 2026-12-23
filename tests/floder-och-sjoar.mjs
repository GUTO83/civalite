import { generateMap } from "../src/shared/mapgen.js";
import { gridOf } from "../src/shared/grid.js";
import { isSea, TERRAIN } from "../src/shared/terrain.js";
let bad = 0, oneWay = 0, intoLake = 0, lakesAdjRiver = 0, maps = 0, falls = 0;
for (let s = 1; s <= 300; s++) {
  const m = generateMap({ seed: s * 7777, shape: "pangea", size: ["small", "medium", "large"][s % 3] });
  const g = gridOf(m); maps++;
  for (const [k, dirs] of Object.entries(m.rivers)) {
    const i = +k;
    // floder rinner genom all land utom berg (Gustafs beslut), aldrig i hav eller sjö; på ett berg kan de bara börja (2026-12-23)
    if (m.terrain[i] === "mountain") { falls++; if (dirs.length !== 1 || m.terrain[g.neighbors(i).find(n => n.d === dirs[0]).j] === "mountain") bad++; }
    else if (isSea(m.terrain[i]) || TERRAIN[m.terrain[i]]?.rivers === false) bad++;
    for (const d of dirs) {
      const j = g.neighbors(i)[d].j;
      if (j === undefined || !(isSea(m.terrain[j]) || m.rivers[j])) bad++;
      if (m.terrain[j] === "lake") intoLake++;
      if (!isSea(m.terrain[j]) && !(m.rivers[j] ?? []).includes((d + 3) % 6)) oneWay++;
    }
  }
  // sjöar ska inte ligga mot världshavet
  for (let i = 0; i < g.count; i++) if (m.terrain[i] === "lake" && g.neighbors(i).some(({ j }) => j !== undefined && m.terrain[j] === "water")) lakesAdjRiver++;
}
console.log({ maps, bad, oneWay, waterfalls: falls, riverMouthsInLakes: intoLake, lakesTouchingOcean: lakesAdjRiver });
