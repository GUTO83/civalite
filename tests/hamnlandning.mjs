// I land från egen hamn (Gustafs beslut 2026-12-17): utan straff bara på rutan hamnens brygga går ut
// från (harborShore); till en annan landruta intill hamnen som från vattnet. Enheten förbrukar
// all förflyttning men galären behåller sin. Ut på vattnet via egen hamn (och ombord på galären där) utan straff bara från bryggans ruta.
import { createGame, foundCity, reachableTiles, applyMove, cityTerritory, harborShore } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0;
const ok = (c, m) => { if (!c) { bad++; console.log("fel:", m); } };
for (let seed = 1; seed < 200 && cases < 3; seed++) {
  const base = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed });
  let st = foundCity(base, 0, base.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const g = gridOf(st.map), city = st.cities[0], T = st.map.terrain;
  const landOk = j => j !== undefined && T[j] === "field" && !st.map.rivers?.[j]?.length && !st.cities.some(c => g.index(c.q, c.r) === j);
  // hamn med minst två slätter intill, där bryggans ruta är en av dem
  const coast = cityTerritory(st.map, city).find(i => T[i] === "coast" && landOk(harborShore(st.map, i))
    && g.neighbors(i).filter(({ j }) => landOk(j)).length >= 2);
  if (coast === undefined) continue;
  cases++;
  const shore = harborShore(st.map, coast), other = g.neighbors(coast).find(({ j }) => landOk(j) && j !== shore).j;
  const gal = { id: 700, owner: 0, type: "galley", ...g.coord(coast), mp: 3, hp: 10 };
  const w = { id: 600, owner: 0, type: "warrior", ...g.coord(coast), mp: 2, hp: 10, aboard: 700 };
  const st0 = { ...st, harbors: { [coast]: { city: city.id } }, currentSeat: 0, units: [...st.units.filter(u => u.owner !== 0), gal, w] };
  const land = to => {
    const after = applyMove(st0, 0, 600, ...Object.values(g.coord(to))).state;
    return { w: after.units.find(u => u.id === 600).mp, gal: after.units.find(u => u.id === 700).mp };
  };
  const a = land(shore), b = land(other);
  ok(a.w === 0 && a.gal === 3, `bryggans ruta: krigare ${a.w}, galär ${a.gal}`);
  ok(reachableTiles(st0, { ...w, mp: 1 }).get(shore) != null, "bryggans ruta: även utan alla poäng");
  ok(b.w === 0 && b.gal === 0, `annan ruta: krigare ${b.w}, galär ${b.gal}`);
  ok(reachableTiles(st0, { ...w, mp: 1 }).get(other) == null, "annan ruta: bara med alla poäng");
  // ut på vattnet: en krigare (kanot) och en som går ombord, från bryggans ruta och från en annan ruta
  const out = (from, withGalley) => {
    const k = { id: 601, owner: 0, type: "warrior", ...g.coord(from), mp: 4, hp: 10 };   // gott om poäng: straffet syns som 0
    const techs = ["earlytools", "woodworking", "fishing", "canoebuilding", "sailing"];
    const s = { ...st0, techs: [techs, techs], units: [...st0.units.filter(u => u.id !== 600 && (withGalley || u.id !== 700)), k] };
    const after = applyMove(s, 0, 601, ...Object.values(g.coord(coast))).state;
    return { w: after.units.find(u => u.id === 601).mp, gal: after.units.find(u => u.id === 700)?.mp };
  };
  ok(out(shore, false).w > 0, `ut från bryggans ruta: krigare ${out(shore, false).w}`);
  ok(out(shore, true).gal === 3, `ombord från bryggans ruta: galär ${out(shore, true).gal}`);
  ok(out(other, false).w === 0, `ut från annan ruta: krigare ${out(other, false).w}`);
  ok(out(other, true).gal === 0, `ombord från annan ruta: galär ${out(other, true).gal}`);
}
ok(cases > 0, "ingen karta med hamn hittades");
if (bad) { console.log(`hamnlandning: ${bad} fel`); process.exit(1); }
console.log(`hamnlandning: OK (${cases} kartor)`);
