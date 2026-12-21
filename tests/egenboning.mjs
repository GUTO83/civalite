// Regelversion 77 (Gustafs beslut 2026-12-21): ett steg in i en egen boning kostar som ett fält, oavsett terrängen; en ny boning gör
// sin ruta till ett fält, utom en kulle (en flod blir kvar). Version 76: rutans terräng.
import { createGame, foundCity, reachableTiles } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0;
const ok = (c, why) => { if (!c) { bad++; console.log("FEL:", why); } };
for (let seed = 1; seed <= 30; seed++) for (const terrain of ["forest", "hill", "tundra", "desert"]) for (const rulesVersion of [76, 77]) {
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed }), rulesVersion };
  const settler = base.units.find(u => u.owner === 0 && u.type === "settler"), g = gridOf(base.map), at = g.index(settler.q, settler.r);
  const next = g.neighbors(at).find(({ j }) => j !== undefined && base.map.terrain[j] === "field" && !base.map.rivers?.[j]?.length && !base.map.rivers?.[at]?.length)?.j;
  if (next === undefined) continue;
  cases++;
  const river = base.map.rivers?.[at];
  const st0 = { ...base, map: { ...base.map, terrain: base.map.terrain.map((t, i) => (i === at ? terrain : t)) } };
  const st = foundCity(st0, 0, settler.id).state;
  const want = rulesVersion >= 77 && terrain !== "hill" ? "field" : terrain;
  ok(st.map.terrain[at] === want && st.map.rivers?.[at] === river, `v${rulesVersion}: ${terrain} blev ${st.map.terrain[at]}`);
  // en krigare intill med 1 av 2 kvar går in i boningen på skog/kulle (version 77; 76: bara med alla poäng)
  const keep = { ...st, map: { ...st.map, terrain: st.map.terrain.map((t, i) => (i === at ? terrain : t)) }, currentSeat: 0 };
  const w = { id: 990, owner: 0, type: "warrior", ...g.coord(next), mp: 1, hp: 10 };
  const step = reachableTiles({ ...keep, units: [...keep.units, w] }, w).get(at);
  const cost2 = ["forest", "hill"].includes(terrain);
  ok(rulesVersion >= 77 || !cost2 ? !!step : !step, `v${rulesVersion} ${terrain}: in i egen boning med 1 kvar ${!!step}`);
  // in i någon annans boning kostar som förut (ingen genväg)
}
ok(cases > 20, `för få fall ${cases}`);
console.log(`egenboning: ${cases} fall, bad ${bad}`);
