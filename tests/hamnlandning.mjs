// I land från egen hamn (Gustafs beslut 2026-12-17): regelversion 46 – utan straff bara på rutan hamnens brygga går ut
// från (harborShore); till en annan landruta intill hamnen som från vattnet. Version 45: alla landrutor intill hamnen.
// Regelversion 47: ut på vattnet via egen hamn (och ombord på galären där) utan straff bara från bryggans ruta.
import { createGame, foundCity, reachableTiles, applyMove, cityTerritory, harborShore } from "../src/shared/game.js";
import { isSea } from "../src/shared/terrain.js";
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
  const land = (rv, to) => {
    const s = { ...st0, rulesVersion: rv };
    const after = applyMove(s, 0, 600, ...Object.values(g.coord(to))).state;
    return { w: after.units.find(u => u.id === 600).mp, gal: after.units.find(u => u.id === 700).mp };
  };
  for (const rv of [45, 46, 47]) {
    const a = land(rv, shore);
    ok(a.w === 1 && a.gal === 3, `v${rv} bryggans ruta: krigare ${a.w}, galär ${a.gal}`);
  }
  // regelversion 48: enheten förbrukar all förflyttning, galären behåller sin, och det går även med poäng förbrukade
  const a48 = land(48, shore);
  ok(a48.w === 0 && a48.gal === 3, `v48 bryggans ruta: krigare ${a48.w}, galär ${a48.gal}`);
  ok(reachableTiles({ ...st0, rulesVersion: 48 }, { ...w, mp: 1 }).get(shore) != null, "v48 bryggans ruta: även utan alla poäng");
  const b45 = land(45, other), b46 = land(46, other);
  ok(b45.w === 1 && b45.gal === 3, `v45 annan ruta: krigare ${b45.w}, galär ${b45.gal}`);
  ok(b46.w === 0 && b46.gal === 0, `v46 annan ruta: krigare ${b46.w}, galär ${b46.gal}`);
  ok(reachableTiles({ ...st0, rulesVersion: 46 }, { ...w, mp: 1 }).get(other) == null, "v46 annan ruta: bara med alla poäng");
  // ut på vattnet: en krigare (kanot) och en som går ombord, från bryggans ruta och från en annan ruta
  const out = (rv, from, withGalley) => {
    const k = { id: 601, owner: 0, type: "warrior", ...g.coord(from), mp: 4, hp: 10 };   // gott om poäng: straffet syns som 0
    const techs = ["earlytools", "woodworking", "fishing", "canoebuilding", "sailing"];
    const s = { ...st0, techs: [techs, techs], rulesVersion: rv, units: [...st0.units.filter(u => u.id !== 600 && (withGalley || u.id !== 700)), k] };
    const after = applyMove(s, 0, 601, ...Object.values(g.coord(coast))).state;
    return { w: after.units.find(u => u.id === 601).mp, gal: after.units.find(u => u.id === 700)?.mp };
  };
  for (const rv of [46, 47]) {
    const a = out(rv, shore, false);
    ok(a.w > 0, `v${rv} ut från bryggans ruta: krigare ${a.w}`);
    const b = out(rv, shore, true);
    ok(b.gal === 3, `v${rv} ombord från bryggans ruta: galär ${b.gal}`);
  }
  ok(out(46, other, false).w > 0 && out(46, other, true).gal === 3, "v46 ut från annan ruta: utan straff");
  ok(out(47, other, false).w === 0, `v47 ut från annan ruta: krigare ${out(47, other, false).w}`);
  ok(out(47, other, true).gal === 0, `v47 ombord från annan ruta: galär ${out(47, other, true).gal}`);
}
ok(cases > 0, "ingen karta med hamn hittades");
if (bad) { console.log(`hamnlandning: ${bad} fel`); process.exit(1); }
console.log(`hamnlandning: OK (${cases} kartor)`);
