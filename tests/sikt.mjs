// Sikt (Gustafs beslut 2026-12-18): pjäser ser 2 rutor, boningar 3.
import { createGame, visibleTiles, foundCity } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log("fel:", m); } };
const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7 });
const g = gridOf(base.map);
const u = base.units.find(x => x.owner === 0);
const only = { ...base, units: [u], cities: [] };
const maxDist = st => Math.max(...[...visibleTiles(st, 0)].map(i => g.dist(u, g.coord(i))));
ok(maxDist(only) === 2, `pjäsen ser ${maxDist(only)}`);
const settler = base.units.find(x => x.owner === 0 && x.type === "settler");
const withCity = foundCity(base, 0, settler.id).state;
const c = withCity.cities[0];
const cityOnly = { ...withCity, units: [] };
const far = Math.max(...[...visibleTiles(cityOnly, 0)].map(i => g.dist(c, g.coord(i))));
ok(far === 3, `boningen ser ${far}`);
if (bad) { console.log(`sikt: ${bad} fel`); process.exit(1); }
console.log("sikt: OK");
