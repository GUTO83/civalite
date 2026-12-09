// Kustvatten (Gustafs önskemål 2026-12-09): havsrutor intill land (inte is) blir kustvatten; sjöar påverkas inte
import { generateMap } from "../src/shared/mapgen.js";
import { gridOf } from "../src/shared/grid.js";
import { isSea } from "../src/shared/terrain.js";
let bad = 0, maps = 0, coast = 0;
for (const size of ["small", "medium"]) for (let s = 1; s <= 4; s++) {
  const m = generateMap({ seed: s * 101, shape: "pangea", size }), g = gridOf(m);
  maps++;
  m.terrain.forEach((t, i) => {
    const land = g.neighbors(i).some(({ j }) => j !== undefined && !isSea(m.terrain[j]) && m.terrain[j] !== "ice");
    if (t === "coast") { coast++; if (!land) { bad++; console.log("kustvatten utan land intill", i); } }
    if (t === "water" && land) { bad++; console.log("hav intill land", i); }
  });
}
if (!coast) { bad++; console.log("inget kustvatten"); }
console.log(`kustvatten: ${maps} kartor, ${coast} rutor, bad ${bad}`);
process.exitCode = bad ? 1 : 0;
