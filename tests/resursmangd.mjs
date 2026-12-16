// Regelversion 38: en utvunnen resurs ger 1 eller 2 (ungefär hälften var), fast för rutan och resursen: samma mängd
// om utvinningen görs om eller rutan hör till en annan boning/spelare. Mat-resurser ger alltid 1 (och 1 mat).
// Mängden syns i spelarens vy bara för utvunna rutor, och salten skickas aldrig. Version 37: alltid 1.
import { createGame } from "./hjalp-tra.mjs";
import { foundCity, playerView, cityResources, cityTerritory, resourceAmount, cityYields } from "../src/shared/game.js";
import { tileResources, resourceInfo } from "../src/shared/resources.js";
import { START_TECHS } from "../src/shared/techs.js";

let bad = 0, checked = 0, twos = 0, nonFood = 0;
const ok = (c, why) => { checked++; if (!c) { bad++; console.log("FEL:", why); } };
for (let g = 0; g < 30; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9900 + g });
  ok(state.amountSalt != null && state.rulesVersion >= 38, "nytt spel har amountSalt och version 38");
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = state.cities[0];
  const tiles = cityTerritory(state.map, city).filter(i => tileResources(state.map, i, START_TECHS).length);
  const improvements = {}, want = {};
  let food = 0;
  for (const i of tiles) {
    const r = tileResources(state.map, i, START_TECHS)[0];
    const n = resourceAmount(state, i, r);
    ok(n === 1 || n === 2, "mängden är 1 eller 2");
    ok(resourceAmount(state, i, r) === n, "samma mängd varje gång");
    if (resourceInfo(r)?.cityFood) { ok(n === 1, "mat-resurs ger 1"); food++; } else { nonFood++; if (n === 2) twos++; }
    improvements[i] = r; want[r] = (want[r] ?? 0) + n;
  }
  state = { ...state, improvements, improvedFor: Object.fromEntries(tiles.map(i => [i, city.id])) };
  ok(JSON.stringify(cityResources(state, city, START_TECHS)) === JSON.stringify(want), "boningen får mängderna");
  // vyn: mängderna för utvunna rutor, ingen salt; klienten räknar samma sak ur vyn
  const pv = playerView(state, 0);
  ok(!("amountSalt" in pv) && !JSON.stringify(pv).includes(String(state.amountSalt)), "salten skickas inte");
  ok(Object.keys(pv.map.amounts ?? {}).every(i => improvements[i]), "bara utvunna rutor har mängd i vyn");
  ok(JSON.stringify(cityResources({ map: pv.map, cities: pv.cities }, city, START_TECHS)) === JSON.stringify(want), "vyn ger samma mängder");
  // görs om utvinningen (bort och tillbaka) eller byter ägare: samma mängd
  for (const i of tiles) {
    const r = improvements[i];
    const again = { ...state, improvements: {}, cities: state.cities.map(c => ({ ...c, owner: 1 })) };
    ok(resourceAmount({ ...again, improvements: { [i]: r } }, i, r) === resourceAmount(state, i, r), "samma mängd efter ny utvinning/ny ägare");
  }
  // maten räknas fortfarande 1 per ruta
  const y = cityYields(state.map, city, 1, cityResources(state, city, START_TECHS), null, state.rulesVersion);
  const y0 = cityYields(state.map, city, 1, {}, null, state.rulesVersion);
  ok(y.food - y0.food === food, "1 mat per mat-resurs");
  // version 37: alltid 1
  const old = { ...state, rulesVersion: 37 };
  ok(tiles.every(i => resourceAmount(old, i, improvements[i]) === 1), "version 37 ger 1");
  ok(!playerView(old, 0).map.amounts, "version 37 skickar inga mängder");
}
// fördelningen över många rutor och spel (trä och sten)
let all = 0, all2 = 0;
for (let g = 0; g < 20; g++) {
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 12000 + g });
  for (let i = 0; i < 200; i++) for (const r of ["wood", "stone"]) { all++; if (resourceAmount(st, i, r) === 2) all2++; }
}
ok(all2 / all > 0.45 && all2 / all < 0.55, `ungefär hälften ger 2 (${all2}/${all})`);
console.log(`resursmängd: ${checked} kontroller, ${twos}/${nonFood} gav 2, bad ${bad}`);
if (bad) process.exit(1);
