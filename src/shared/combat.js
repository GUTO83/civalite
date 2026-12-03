// Strid (Civ-lik, Gustafs beslut). En figur som kan strida (strength och maxHp i UNIT_TYPES)
// anfaller en fiende på en granne-ruta. Båda tar skada; vid lika styrka ungefär BASE_DAMAGE var,
// och den starkare delar ut mer och tar mindre. En liten slump (±1) gör att det inte alltid blir
// likadant. Den som försvarar sig får rutans försvarsbonus (terrängens och flodens `defense`).
// En skadad figur slåss sämre. Når hälsan 0 dör figuren; dör försvararen går anfallaren in på
// rutan. Civila figurer (nybyggare, arbetare) kan inte strida: går en fiende in på deras ruta
// förstörs de. Ett anfall tar resten av rundans förflyttning.
import { UNIT_TYPES, movesLeft, maxHp, unitHp, visibleTiles, isFortified, FORTIFY_BONUS } from "./game.js";
import { gridOf } from "./grid.js";
import { terrainInfo, FEATURES } from "./terrain.js";
import { makeRng } from "./rng.js";

export const BASE_DAMAGE = 3;     // skada vid lika styrka
export const DAMAGE_SPREAD = 1;   // slump: ± så mycket

const isMilitary = u => !!UNIT_TYPES[u.type]?.strength;

// Försvarsbonus på en ruta: terrängens plus flodens (0.25 = +25 %)
export function tileDefense(map, i) {
  const t = map.terrain[i];
  return (terrainInfo(t)?.defense ?? 0) + (map.rivers?.[i]?.length ? FEATURES.river?.defense ?? 0 : 0);
}

// Försvarsbonus för en figur som försvarar sig: rutans plus förskansningens (FORTIFY_BONUS)
export function defenseBonus(unit, map) {
  return tileDefense(map, gridOf(map).index(unit.q, unit.r)) + (isFortified(unit) ? FORTIFY_BONUS : 0);
}

// Styrkan i en strid: grundstyrka, lägre när figuren är skadad (halv styrka vid nästan 0), och
// för den som försvarar sig rutans och förskansningens försvarsbonus
export function combatStrength(unit, map, defending) {
  const base = UNIT_TYPES[unit.type]?.strength ?? 0;
  const health = 0.5 + 0.5 * (unitHp(unit) / maxHp(unit));
  return base * health * (defending ? 1 + defenseBonus(unit, map) : 1);
}

// Väntad skada (utan slump): { toDefender, toAttacker }
export function expectedDamage(attStrength, defStrength) {
  const r = attStrength / Math.max(0.01, defStrength);
  return { toDefender: BASE_DAMAGE * Math.sqrt(r), toAttacker: BASE_DAMAGE / Math.sqrt(r) };
}

// Förhandsbesked om ett anfall, med samma regler som applyAttack: båda sidornas styrka och vad den
// består av, väntad skada, och utfallets sannolikheter (slumpen ±DAMAGE_SPREAD är lika sannolik åt
// båda hållen och oberoende för de två sidorna). Fiendens hälsa skickas inte till anfallaren
// (playerView); saknas den räknas med full hälsa (hpKnown: false).
// Ger { military: null, civilians } om det bara står civila på rutan.
export function predictAttack(world, unit, q, r) {
  const grid = gridOf(world.map), at = grid.index(q, r);
  const { military, civilians } = enemiesAt(world, unit.owner, at);
  if (!military) return { military: null, civilians };
  const side = (u, defending) => {
    const tile = grid.index(u.q, u.r), t = world.map.terrain[tile];
    const bonuses = !defending ? [] : [
      { name: terrainInfo(t)?.name ?? "Terrängen", value: terrainInfo(t)?.defense ?? 0 },
      { name: "Flod", value: world.map.rivers?.[tile]?.length ? FEATURES.river?.defense ?? 0 : 0 },
      { name: "Förskansad", value: isFortified(u) ? FORTIFY_BONUS : 0 },
    ].filter(b => b.value);
    // anfallaren är ens egen figur (hälsan känd); fiendens hälsa saknas i vyn
    return { unit: u, base: UNIT_TYPES[u.type].strength, hp: unitHp(u), maxHp: maxHp(u), hpKnown: !defending || u.hp != null,
      health: 0.5 + 0.5 * (unitHp(u) / maxHp(u)), bonuses, strength: combatStrength(u, world.map, defending) };
  };
  const attacker = side(unit, false), defender = side(military, true);
  const expected = expectedDamage(attacker.strength, defender.strength);
  const rolls = Array.from({ length: 2 * DAMAGE_SPREAD + 1 }, (_, k) => k - DAMAGE_SPREAD);
  const outcomes = [];
  for (const a of rolls) for (const b of rolls) {
    const toDefender = Math.max(0, Math.round(expected.toDefender) + a), toAttacker = Math.max(0, Math.round(expected.toAttacker) + b);
    let defHp = defender.hp - toDefender, attHp = attacker.hp - toAttacker;
    if (defHp <= 0 && attHp <= 0) attHp = 1;   // som i applyAttack: båda kan inte falla
    outcomes.push({ toDefender, toAttacker, defenderFalls: defHp <= 0, attackerFalls: attHp <= 0, p: 1 / rolls.length ** 2 });
  }
  const range = k => [Math.min(...outcomes.map(o => o[k])), Math.max(...outcomes.map(o => o[k]))];
  const chance = k => outcomes.filter(o => o[k]).reduce((s, o) => s + o.p, 0);
  return { military, civilians, attacker, defender, expected, outcomes,
    toDefender: range("toDefender"), toAttacker: range("toAttacker"),
    defenderFalls: chance("defenderFalls"), attackerFalls: chance("attackerFalls") };
}

// Fiender på en ruta: { military, civilians }
function enemiesAt(world, seat, i) {
  const grid = gridOf(world.map);
  const here = world.units.filter(u => u.owner !== seat && grid.index(u.q, u.r) === i);
  return { military: here.find(isMilitary) ?? null, civilians: here.filter(u => !isMilitary(u)) };
}

// Varför figuren inte kan anfalla rutan, eller null om det går
export function attackProblem(world, unit, q, r) {
  if (!isMilitary(unit)) return "Bara figurer som kan strida kan anfalla";
  if (movesLeft(unit) <= 0) return "Figuren har inga förflyttningspoäng kvar";
  const grid = gridOf(world.map);
  if (grid.dist(unit, { q, r }) !== 1) return "Man kan bara anfalla en granne-ruta";
  const i = grid.index(q, r);
  if ((world.cities ?? []).some(c => c.owner !== unit.owner && grid.index(c.q, c.r) === i)) return "Boningar kan inte anfallas än";
  const { military, civilians } = enemiesAt(world, unit.owner, i);
  if (!military && !civilians.length) return "Det finns ingen fiende där";
  return null;
}

// Rutor figuren kan anfalla just nu (index)
export function attackTargets(world, unit) {
  const grid = gridOf(world.map);
  const out = new Set();
  if (!isMilitary(unit) || movesLeft(unit) <= 0) return out;
  for (const { j } of grid.neighbors(grid.index(unit.q, unit.r))) {
    if (j === undefined) continue;
    const { q, r } = grid.coord(j);
    if (!attackProblem(world, unit, q, r)) out.add(j);
  }
  return out;
}

// Anfallet. Ger nytt tillstånd och en händelse (med vilka andra spelare som såg det).
export function applyAttack(state, seat, unitId, q, r) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = attackProblem(state, unit, q, r);
  if (problem) throw new Error(problem);

  const grid = gridOf(state.map);
  const from = grid.index(unit.q, unit.r), to = grid.index(q, r);
  const target = grid.coord(to);
  const seenBy = [];
  for (let s = 0; s < state.settings.players; s++) {
    if (s === seat) continue;
    const vis = visibleTiles(state, s);
    if (vis.has(from) || vis.has(to)) seenBy.push(s);
  }
  const { military, civilians } = enemiesAt(state, seat, to);
  const combats = state.combats ?? 0;
  const rng = makeRng(((state.map.seed ?? 1) ^ Math.imul(combats + 1, 0x9e3779b1)) >>> 0);
  const roll = () => Math.floor(rng() * (2 * DAMAGE_SPREAD + 1)) - DAMAGE_SPREAD;

  let attHp = unitHp(unit), defHp = military ? unitHp(military) : 0;
  let toAttacker = 0, toDefender = 0;
  if (military) {
    const exp = expectedDamage(combatStrength(unit, state.map, false), combatStrength(military, state.map, true));
    toDefender = Math.max(0, Math.round(exp.toDefender) + roll());
    toAttacker = Math.max(0, Math.round(exp.toAttacker) + roll());
    defHp -= toDefender;
    attHp -= toAttacker;
    if (defHp <= 0 && attHp <= 0) attHp = 1;   // båda kan inte falla: anfallaren klarar sig knappt
  }
  const defenderDied = !military || defHp <= 0;
  const attackerDied = attHp <= 0;
  const destroyed = defenderDied ? [...(military ? [military] : []), ...civilians] : [];
  const gone = new Set(destroyed.map(u => u.id));
  if (attackerDied) gone.add(unit.id);

  const moved = defenderDied && !attackerDied;
  const units = state.units.filter(u => !gone.has(u.id)).map(u => {
    if (u.id === unit.id) {   // den som anfaller är inte förskansad längre
      const { fortify, ...rest } = u;
      return { ...rest, hp: attHp, mp: 0, acted: true, ...(moved ? { q: target.q, r: target.r } : {}) };
    }
    if (military && u.id === military.id) return { ...u, hp: defHp };
    return u;
  });
  const next = { ...state, units, combats: combats + 1 };
  const explored = new Set(state.explored[seat]);
  for (const i of visibleTiles(next, seat)) explored.add(i);
  next.explored = state.explored.map((e, s) => (s === seat ? [...explored].sort((a, b) => a - b) : e));

  const info = u => ({ id: u.id, type: u.type, owner: u.owner });
  return {
    state: next,
    event: { type: "attack", seat, payload: {
      attacker: { ...info(unit), from: [unit.q, unit.r] }, at: [target.q, target.r],
      defender: military ? info(military) : null, civilians: civilians.map(info),
      toAttacker, toDefender, attackerDied, defenderDied: !!military && defenderDied, moved, seenBy,
    } },
  };
}
