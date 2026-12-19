// Förhandsbeskedet om ett anfall (predictAttack) stämmer med vad applyAttack faktiskt gör:
// skadan ligger inom det angivna spannet, och sannolikheterna att någon faller stämmer med
// utfallen över alla slumptal.
import { TECHS } from "../src/shared/techs.js";
import { createGame } from "../src/shared/game.js";
import { applyAttack, predictAttack, combatStrength } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";

let fights = 0, bad = 0;
for (let g = 0; g < 40; g++) {
  let state = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 700 + g });
  const grid = gridOf(state.map);
  const land = i => ["field", "forest", "hill", "tundra"].includes(state.map.terrain[i]);
  const i = [...Array(grid.count).keys()].find(i => land(i) && grid.neighbors(i).some(({ j }) => j !== undefined && land(j)));
  const j = grid.neighbors(i).find(({ j }) => j !== undefined && land(j)).j;
  const a = grid.coord(i), d = grid.coord(j);
  // olika hälsa och förskansning, så att många fall prövas
  const attHp = 3 + (g % 8), defHp = 2 + ((g * 3) % 9);
  state = { ...state, cities: [], currentSeat: 0, units: [
    { id: 1, owner: 0, type: "warrior", q: a.q, r: a.r, mp: 2, hp: attHp },
    { id: 2, owner: 1, type: "warrior", q: d.q, r: d.r, mp: 2, hp: defHp, ...(g % 3 === 0 ? { fortify: "done" } : {}) },
  ] };
  const pred = predictAttack(state, state.units[0], d.q, d.r);
  if (Math.abs(pred.defender.strength - combatStrength(state.units[1], state.map, true)) > 1e-9) { bad++; console.log("fel styrka"); }
  if (Math.abs(pred.defender.base * pred.defender.health * (1 + pred.defender.bonuses.reduce((s, b) => s + b.value, 0)) - pred.defender.strength) > 1e-9) { bad++; console.log("delarna stämmer inte med styrkan"); }
  if (Math.abs(pred.outcomes.reduce((s, o) => s + o.p, 0) - 1) > 1e-9) bad++;
  // över många slumptal: andelen där fienden faller ≈ sannolikheten, och skadan inom spannet
  let defFell = 0, attFell = 0; const N = 900;
  for (let c = 0; c < N; c++) {
    const res = applyAttack({ ...state, combats: c }, 0, 1, d.q, d.r).state;
    const att = res.units.find(u => u.id === 1), def = res.units.find(u => u.id === 2);
    const dmgDef = defHp - (def?.hp ?? Math.min(0, defHp - pred.toDefender[1])), dmgAtt = attHp - (att?.hp ?? 0);
    if (!def) defFell++; if (!att) attFell++;
    if (def && (dmgDef < pred.toDefender[0] || dmgDef > pred.toDefender[1])) { bad++; console.log("skada på fienden utanför spannet", dmgDef, pred.toDefender); }
    if (att && !(att.hp === 1 && !def) && (dmgAtt < pred.toAttacker[0] || dmgAtt > pred.toAttacker[1])) { bad++; console.log("skada på anfallaren utanför spannet", dmgAtt, pred.toAttacker); }
    fights++;
  }
  if (Math.abs(defFell / N - pred.defenderFalls) > 0.07) { bad++; console.log("fel chans att fienden faller", defFell / N, pred.defenderFalls); }
  if (Math.abs(attFell / N - pred.attackerFalls) > 0.07) { bad++; console.log("fel risk att anfallaren faller", attFell / N, pred.attackerFalls); }
}
// fiendens hälsa syns; saknas den är figuren oskadd
{
  const st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 9 });
  const grid = gridOf(st.map);
  const i = [...Array(grid.count).keys()].find(i => st.map.terrain[i] === "field" && grid.neighbors(i).some(({ j }) => j !== undefined && st.map.terrain[j] === "field"));
  const j = grid.neighbors(i).find(({ j }) => j !== undefined && st.map.terrain[j] === "field").j;
  const world = { map: st.map, cities: [], units: [{ id: 1, owner: 0, type: "warrior", ...grid.coord(i), hp: 10 }, { id: 2, owner: 1, type: "warrior", ...grid.coord(j) }] };
  const p = predictAttack(world, world.units[0], grid.coord(j).q, grid.coord(j).r);
  if (p.defender.hp !== 10) { bad++; console.log("saknad hälsa ska räknas som full"); }
  const hurt = predictAttack({ ...world, units: [world.units[0], { ...world.units[1], hp: 4 }] }, world.units[0], grid.coord(j).q, grid.coord(j).r);
  if (hurt.defender.hp !== 4 || hurt.defender.strength >= p.defender.strength) { bad++; console.log("fiendens hälsa ska räknas"); }
  // +1 styrka från tidiga antiken: med vyns eras (som anfallsrutan skickar) blir det som i spelets eget tillstånd (2026-12-19)
  const at = extra => { const x = predictAttack({ ...world, rulesVersion: 54, ...extra }, world.units[0], grid.coord(j).q, grid.coord(j).r); return [x.attacker.strength, x.defender.strength]; };
  const view = at({ eras: ["ancient", "stone"] }), game = at({ techs: [Object.keys(TECHS), ["earlytools"]] });
  if (view[0] !== view[1] + 1 || String(view) !== String(game)) { bad++; console.log("antikens styrka saknas", view, game); }
  const civ = predictAttack({ ...world, units: [world.units[0], { id: 3, owner: 1, type: "worker", ...grid.coord(j) }] }, world.units[0], grid.coord(j).q, grid.coord(j).r);
  if (civ.military !== null || civ.civilians.length !== 1) { bad++; console.log("civila"); }
}
console.log({ fights, bad });
process.exitCode = bad ? 1 : 0;
