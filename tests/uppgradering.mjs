// Uppgradering (Gustafs beslut 2026-12-03): en krigare kan bli yxkrigare med Flintarbete och 1 ledig
// flinta i hemboningen, bara inom en egen gräns; den kan sedan inte göra något mer den rundan och
// behåller hälsan. Startkrigaren får spelarens första boning som hemboning.
import { createGame, foundCity, upgradeUnit, upgradeProblem, cityResourceBalance, cityTerritory, playerView, endTurn } from "../src/shared/game.js";
import { START_TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";

let games = 0, checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const FLINT = [...START_TECHS, "flintknapping"];
for (let g = 0; g < 30; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7000 + g });
  const grid = gridOf(state.map);
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = state.cities[0];
  const warrior = () => state.units.find(u => u.owner === 0 && u.type !== "settler" && u.type !== "worker" && u.id === wid);
  const wid = state.units.find(u => u.owner === 0 && u.type === "warrior").id;
  ok(warrior().home === city.id, "startkrigaren får första boningen som hemboning");
  games++;
  const terr = cityTerritory(state.map, city);
  // ställ krigaren inom gränsen (inte på boningens ruta) med full förflyttning och lite skada
  const inside = terr.find(i => i !== grid.index(city.q, city.r) && state.map.terrain[i] != null);
  state = { ...state, units: state.units.map(u => (u.id === wid ? { ...u, ...grid.coord(inside), mp: 2, hp: 7 } : u)) };
  ok(upgradeProblem(state, warrior(), START_TECHS)?.startsWith("Kräver Flintarbete"), "kräver Flintarbete");
  state = { ...state, techs: [FLINT, START_TECHS] };
  ok(/flinta/.test(upgradeProblem(state, warrior(), FLINT) ?? ""), "kräver en ledig flinta");
  expectError(() => upgradeUnit(state, 0, wid), "utan flinta");
  // en förädlad flintruta åt boningen
  const tile = terr.find(i => i !== inside && i !== grid.index(city.q, city.r));   // inte boningsrutan (där finns inga resurser)
  state = { ...state, map: { ...state.map, resources: { ...(state.map.resources ?? {}), [tile]: "flint" } },
    improvements: { ...(state.improvements ?? {}), [tile]: "flint" }, improvedFor: { ...(state.improvedFor ?? {}), [tile]: city.id } };
  ok(cityResourceBalance(state, city, FLINT).flint?.free === 1, "boningen har en ledig flinta");
  // utanför gränsen går det inte
  const outside = [...Array(grid.count).keys()].find(i => state.map.terrain[i] != null && !state.cities.some(c => cityTerritory(state.map, c).includes(i)));
  ok(upgradeProblem(state, { ...warrior(), ...grid.coord(outside) }, FLINT) === "Figuren måste stå inom en egen gräns", "bara inom egen gräns");
  ok(upgradeProblem(state, { ...warrior(), mp: 0 }, FLINT) != null, "kräver förflyttning kvar");
  expectError(() => upgradeUnit(state, 1, wid), "inte ens egen figur");
  const res = upgradeUnit(state, 0, wid);
  state = res.state;
  const axe = warrior();
  ok(axe.type === "axeman" && axe.mp === 0 && axe.hp === 7, "yxkrigare, ingen förflyttning kvar, hälsan kvar");
  ok(axe.uses?.city === city.id && axe.uses?.resource === "flint", "flintan tas i anspråk");
  ok(cityResourceBalance(state, city, FLINT).flint?.free === 0, "flintan är inte längre ledig");
  ok(res.event.type === "upgrade", "händelse");
  ok(playerView(state, 1).units.every(u => u.owner !== 0 || !("uses" in u)), "andra ser inte vad som är i anspråk");
  // en till krigare (byggd i boningen) kan inte uppgraderas: flintan är slut
  const other = { id: 999, owner: 0, type: "warrior", ...grid.coord(inside), mp: 2, home: city.id };
  ok(/flinta/.test(upgradeProblem({ ...state, units: [...state.units, other] }, other, FLINT) ?? ""), "bara en per flinta");
  // nästa runda kan yxkrigaren röra sig igen
  state = endTurn(endTurn(state, 0).state, 1).state;
  ok(warrior().mp > 0, "kan röra sig nästa runda");
}
console.log(`uppgradering: ${games} spel, ${checks} kontroller, bad ${bad}`);
if (games < 10) { console.log("för få fall"); bad++; }
process.exitCode = bad ? 1 : 0;
