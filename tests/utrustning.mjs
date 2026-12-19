// Utrustning (Gustafs beslut 2026-12-04): flintyxa (+1 styrka, krigare) och häst (+1 förflyttning,
// krigare och bågskytt). Kräver teknologin, att figuren står inom hembonings gräns och en ledig resurs
// där; tar figurens tur och blir klar när ägarens nästa tur börjar. Försvinner resursen räknar
// utrustningen ned GEAR_LOSS_ROUNDS turer och försvinner sedan.
import { createGame, foundCity, equipUnit, equipProblem, cityResourceBalance, cityTerritory, playerView, endTurn,
  unitStrength, maxMoves, GEAR_LOSS_ROUNDS, UNIT_TYPES } from "../src/shared/game.js";
import { combatStrength } from "../src/shared/combat.js";
import { START_TECHS } from "../src/shared/techs.js";
import { gridOf } from "../src/shared/grid.js";

let games = 0, checks = 0, bad = 0;
const ok = (c, why) => { checks++; if (!c) { bad++; console.log("FEL:", why); } };
const expectError = (fn, why) => { checks++; try { fn(); bad++; console.log("borde ha nekats:", why); } catch { /* rätt */ } };
const TECHS = [...START_TECHS, "flintknapping", "hunting", "horsetaming", "horseriding", "horsearchery"];
const round = st => endTurn(endTurn(st, 0).state, 1).state;   // spelare 0:s tur börjar igen
for (let g = 0; g < 30; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7000 + g });
  delete state.amountSalt;   // en per utvunnen ruta här (mängderna 1–2 provas i resursmangd.mjs)
  const grid = gridOf(state.map);
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  state.cities[0].store = 10;   // en mager startplats (regelversion 57) får inte svälta krigaren under testet
  const city = state.cities[0];
  const wid = state.units.find(u => u.owner === 0 && u.type === "warrior").id;
  const warrior = () => state.units.find(u => u.id === wid);
  ok(warrior().home === city.id, "startkrigaren får första boningen som hemboning");
  games++;
  const terr = cityTerritory(state.map, city), center = grid.index(city.q, city.r);
  const inside = terr.find(i => i !== center && state.map.terrain[i] != null);
  state = { ...state, units: state.units.map(u => (u.id === wid ? { ...u, ...grid.coord(inside), mp: 2, hp: 7 } : u)) };
  ok(equipProblem(state, warrior(), "flintaxe", START_TECHS)?.startsWith("Kräver Flintarbete"), "kräver Flintarbete");
  ok(equipProblem(state, warrior(), "horse", START_TECHS)?.startsWith("Kräver Hästridning"), "kräver Hästridning");
  ok(equipProblem(state, warrior(), "horse", [...START_TECHS, "hunting", "horsetaming"])?.startsWith("Kräver Hästridning"), "hästtämjning räcker inte för krigaren");
  state = { ...state, techs: [TECHS, START_TECHS] };
  ok(/flinta/.test(equipProblem(state, warrior(), "flintaxe", TECHS) ?? ""), "kräver en ledig flinta");
  expectError(() => equipUnit(state, 0, wid, "flintaxe"), "utan flinta");
  // förädlade rutor åt boningen: flinta och hästar
  const [tf, th] = terr.filter(i => i !== inside && i !== center);
  const addRes = (st, tile, r) => ({ ...st, map: { ...st.map, resources: { ...(st.map.resources ?? {}), [tile]: r } },
    improvements: { ...(st.improvements ?? {}), [tile]: r }, improvedFor: { ...(st.improvedFor ?? {}), [tile]: city.id } });
  state = addRes(addRes(state, tf, "flint"), th, "horse");
  ok(cityResourceBalance(state, city, TECHS).flint?.free === 1 && cityResourceBalance(state, city, TECHS).horse?.free === 1, "ledig flinta och häst");
  // utanför hembonings gräns går det inte
  const outside = [...Array(grid.count).keys()].find(i => state.map.terrain[i] != null && !terr.includes(i));
  ok(/gräns/.test(equipProblem(state, { ...warrior(), ...grid.coord(outside) }, "flintaxe", TECHS) ?? ""), "bara inom hembonings gräns");
  ok(equipProblem(state, { ...warrior(), mp: 0, riverStep: true }, "flintaxe", TECHS) != null, "kräver förflyttning kvar");
  ok(equipProblem(state, { ...warrior(), type: "archer" }, "flintaxe", TECHS) != null, "bågskytten får ingen flintyxa");
  ok(equipProblem(state, { ...warrior(), type: "archer" }, "horse", TECHS) == null, "bågskytten kan få häst");
  ok(equipProblem(state, { ...warrior(), type: "archer" }, "horse", TECHS.filter(t => t !== "horsearchery"))?.startsWith("Kräver Beridet bågskytte"), "bågskytten kräver Beridet bågskytte");
  ok(equipProblem(state, { ...warrior(), type: "worker" }, "horse", TECHS) != null, "arbetaren får ingen häst");
  expectError(() => equipUnit(state, 1, wid, "flintaxe"), "inte ens egen figur");
  const base = UNIT_TYPES.warrior.strength, baseMoves = UNIT_TYPES.warrior.moves;
  const res = equipUnit(state, 0, wid, "flintaxe");
  state = res.state;
  ok(warrior().mp === 0 && warrior().hp === 7 && warrior().gear?.flintaxe && !warrior().gear.flintaxe.ready, "tar turen, påbörjad");
  ok(unitStrength(warrior()) === base, "ingen bonus förrän nästa tur");
  ok(cityResourceBalance(state, city, TECHS).flint?.free === 0, "flintan i anspråk direkt");
  ok(res.event.type === "equip", "händelse");
  expectError(() => equipUnit(state, 0, wid, "horse"), "ingen förflyttning kvar samma tur");
  const before = endTurn(state, 0).state;
  ok(unitStrength(before.units.find(u => u.id === wid)) === base, "inte klar när turen avslutas");
  state = round(state);
  ok(warrior().gear.flintaxe.ready && unitStrength(warrior()) === base + 1, "klar när turen börjar: +1 styrka");
  ok(combatStrength(warrior(), state.map, false) > combatStrength({ ...warrior(), gear: {} }, state.map, false), "styrkan räknas i strid");
  ok(playerView(state, 1).units.filter(u => u.id === wid).every(u => u.gear?.flintaxe?.ready && !("city" in u.gear.flintaxe)), "andra ser yxan men inte resursens boning");
  // häst också
  state = equipUnit(state, 0, wid, "horse").state;
  state = round(state);
  ok(maxMoves(warrior()) === baseMoves + 1 && warrior().mp === baseMoves + 1, "häst: +1 förflyttning");
  ok(unitStrength(warrior()) === base + 1, "både yxa och häst");
  // en annan krigare kan inte få flinta: den är slut
  const other = { id: 999, owner: 0, type: "warrior", ...grid.coord(inside), mp: 2, home: city.id };
  ok(/flinta/.test(equipProblem({ ...state, units: [...state.units, other] }, other, "flintaxe", TECHS) ?? ""), "bara en per flinta");
  // regelversion 52 (Gustafs beslut 2026-12-18): utan flinta behålls yxan, och ingen ny kan göras
  {
    const { [tf]: _b, ...left } = state.improvements;
    let s = { ...state, rulesVersion: 52, improvements: left };
    for (let k = 0; k < GEAR_LOSS_ROUNDS + 2; k++) s = round(s);
    const w = s.units.find(u => u.id === wid);
    ok(w.gear?.flintaxe && w.gear.flintaxe.lost == null && unitStrength(w) === base + 1, "v52: yxan behålls utan flinta");
  }
  state = { ...state, rulesVersion: 51 };
  // före version 52: flintan försvinner: nedräkning GEAR_LOSS_ROUNDS turer, sedan borta; hästen kvar
  const { [tf]: _a, ...imp } = state.improvements;
  state = { ...state, improvements: imp };
  state = round(state);
  ok(warrior().gear.flintaxe?.lost === GEAR_LOSS_ROUNDS && unitStrength(warrior()) === base + 1, "nedräkning börjar, yxan kvar");
  for (let k = 1; k < GEAR_LOSS_ROUNDS; k++) state = round(state);
  ok(warrior().gear.flintaxe?.lost === 1, "sista rundan");
  // flintan tillbaka avbryter
  const saved = { ...state, improvements: { ...state.improvements, [tf]: "flint" } };
  const back = round(saved).units.find(u => u.id === wid);
  ok(back.gear.flintaxe && back.gear.flintaxe.lost == null, "resursen tillbaka: nedräkningen avbryts");
  state = round(state);
  ok(!warrior().gear?.flintaxe && warrior().gear?.horse && unitStrength(warrior()) === base, "yxan borta efter nedräkningen, hästen kvar");
}
// Kopparvapen (Gustafs beslut 2026-12-17): krigare och spjutmän, inte bågskyttar; Bronssmide och en ledig koppar; +1 styrka
for (let g = 0; g < 10; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 + g });
  delete state.amountSalt;
  const grid = gridOf(state.map);
  state = foundCity(state, 0, state.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const city = state.cities[0], terr = cityTerritory(state.map, city), center = grid.index(city.q, city.r);
  const [inside, tc] = terr.filter(i => i !== center && state.map.terrain[i] != null);
  const BT = [...TECHS, "bronzeworking"];
  const wid = state.units.find(u => u.owner === 0 && u.type === "warrior").id;
  state = { ...state, techs: [BT, START_TECHS], units: [...state.units.map(u => (u.id === wid ? { ...u, ...grid.coord(inside), mp: 2 } : u)),
    { id: 990, owner: 0, type: "spearman", home: city.id, ...grid.coord(inside), mp: 2, hp: 10 },
    { id: 991, owner: 0, type: "archer", home: city.id, ...grid.coord(inside), mp: 2, hp: 10 }] };
  const u = id => state.units.find(x => x.id === id);
  ok(equipProblem(state, u(wid), "copper", TECHS)?.startsWith("Kräver Bronssmide"), "kopparvapen kräver Bronssmide");
  ok(/koppar/.test(equipProblem(state, u(wid), "copper", BT) ?? ""), "kopparvapen kräver ledig koppar");
  state = { ...state, map: { ...state.map, resources: { ...state.map.resources, [tc]: "copper" } }, improvements: { [tc]: "copper" }, improvedFor: { [tc]: city.id } };
  ok(equipProblem(state, u(991), "copper", BT) != null, "bågskytten får inga kopparvapen");
  ok(equipProblem(state, u(wid), "copper", BT) === null && equipProblem(state, u(990), "copper", BT) === null, "krigare och spjutman kan få kopparvapen");
  const before = unitStrength(u(990));
  state = equipUnit(state, 0, 990, "copper").state;
  ok(/koppar/.test(equipProblem(state, u(wid), "copper", BT) ?? ""), "kopparn är i anspråk");
  state = round(state);
  ok(u(990).gear?.copper?.ready && unitStrength(u(990)) === before + 1, "spjutmannen +1 styrka med kopparvapen");
  // en annan spelare utan Bronssmide (och utan Flintarbete) ser utrustningen och styrkan (Gustafs önskemål 2026-12-17)
  const seen = { ...state, units: [...state.units.map(x => (x.id === 990 ? { ...x, gear: { ...x.gear, flintaxe: { city: city.id, ready: true } } } : x)),
    { id: 992, owner: 1, type: "warrior", ...grid.coord(inside), mp: 2, hp: 10 }] };   // spelare 1 står bredvid och ser
  const other = playerView(seen, 1).units.find(x => x.id === 990);
  ok(!!other && (other.gear?.copper?.ready && other.gear?.flintaxe?.ready && unitStrength(other) === unitStrength(u(990)) + 1), "andra ser kopparvapen och flintyxa utan teknologierna");
  games++;
}
console.log(`utrustning: ${games} spel, ${checks} kontroller, bad ${bad}`);
if (games < 10) { console.log("för få fall"); bad++; }
process.exitCode = bad ? 1 : 0;
