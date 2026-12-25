// Att förstöra: utvinningar, broar, fästningar och hamnar. Det gemensamma: en stridande enhet som står på rutan bränner (unit.raze) en hel
// runda (Gustafs önskemål 2026-12-07). Det som bränns försvinner när ägarens nästa tur börjar (razeDone), om enheten står kvar och inte har
// anfallits innan dess. Relationen till den andra ägaren blir sämre redan när förstörelsen börjar (Claudes val: det är då handlingen syns).
import { gridOf } from "./grid.js";
import { fights } from "./units.js";
import { theUnitCap, unitKind } from "./unitnames.js";
import { hasRiver, tilesAround } from "./tiles.js";
import { CITY_WORK_RADIUS, borderOwners } from "./territory.js";
import { visibleTiles } from "./sight.js";
import { hasRoad, harborOwner, fortsOf, bridgesOf, harborsOf, harborShore, addWreck } from "./structures.js";
import { canAct } from "./unitstate.js";
import { improvementCity } from "./cityresources.js";
import { worsenRelation, relationRisks } from "./relations.js";

// ---- Gemensamt ----
// Varför enheten inte kan börja bränna just nu, eller null
const busyProblem = (world, unit) => (unit.raze ? `${theUnitCap(unit, world)} håller redan på att förstöra något`
  : !canAct(world, unit) ? `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar` : null);
// Spelarens enhet på den egna turen, prövad mot problem(enhet)
function ownUnit(state, seat, unitId, problem) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const why = problem(unit);
  if (why) throw new Error(why);
  return unit;
}
// Enheten börjar bränna: turen går åt, och en förskansning eller ett arbete bryts
const startRaze = (state, unitId, kind, tile) => ({ ...state, units: state.units.map(u => {
  if (u.id !== unitId) return u;
  const { fortify, work, ...rest } = u;
  return { ...rest, mp: 0, riverStep: true, acted: true, raze: { kind, tile } };
}) });

// ---- Broar, fästningar och hamnar ----
// En rad per slag. Allas får förstöras, även de egna. Resursen som en bro eller fästning höll blir ledig, och en lämning ligger kvar (wrecks).
// Broar: Gustafs beslut 2026-12-05 (rutan blir en flodruta utan väg igen; arbetare river inte). Fästningar: Gustafs önskemål 2026-12-13.
// Hamnar: Gustafs önskemål 2026-12-16 (enheten står på hamnens ruta, i båten).
//   many: i felet för civila · missing: när rutan är tom · stands: finns den på rutan? · owner: ägaren (broar från före v0.224 har ingen)
//   remove: tar bort den ur parts ({ roads, bridges, forts, harbors, wrecks }, kopior) och lägger lämningen
const RAZABLE = {
  bridge: { many: "broar", missing: "Här finns ingen bro",
    stands: (world, i) => hasRiver(world.map, i) && hasRoad(world, i),
    owner: (world, i) => bridgesOf(world)[i]?.owner,
    remove: (parts, i) => { addWreck(parts.wrecks, i, "bridge", parts.bridges[i]?.kind); delete parts.roads[i]; delete parts.bridges[i]; } },
  fort: { many: "träfästningar", missing: "Här finns ingen träfästning",
    stands: (world, i) => fortsOf(world)[i] != null,
    owner: (world, i) => fortsOf(world)[i]?.owner,
    remove: (parts, i) => { addWreck(parts.wrecks, i, "fort", parts.forts[i].kind); delete parts.forts[i]; } },
  harbor: { many: "hamnar", missing: "Här finns ingen hamn",
    stands: (world, i) => harborsOf(world)[i] != null,
    owner: (world, i) => harborOwner(world, i),
    remove: (parts, i, state) => { parts.wrecks[i] = { ...(parts.wrecks[i] ?? {}), harbor: harborShore(state, i) }; delete parts.harbors[i]; } },
};
// Den andra spelaren som äger det enheten står på, eller null (egen eller utan ägare)
const razeOwner = (world, unit, kind) => {
  const owner = RAZABLE[kind].owner(world, gridOf(world.map).index(unit.q, unit.r));
  return owner == null || owner === unit.owner ? null : owner;
};
// Att bränna någon annans gör relationen fientlig, om den inte redan är det eller krig (Gustafs önskemål 2026-12-13)
export function razeRelationRisks(world, unit, kind, current) {
  const owner = razeOwner(world, unit, kind);
  return owner == null ? [] : relationRisks([{ other: owner, to: "hostile" }], current);
}
// Varför enheten inte kan förstöra det den står på, eller null. kind: "bridge" | "fort" | "harbor"
export function destroyProblem(world, unit, kind) {
  const { many, missing, stands } = RAZABLE[kind];
  if (!fights(unit)) return `Bara stridande enheter kan förstöra ${many}`;
  if (!stands(world, gridOf(world.map).index(unit.q, unit.r))) return missing;
  return busyProblem(world, unit);
}
export function destroyStructure(state, seat, unitId, kind) {
  const unit = ownUnit(state, seat, unitId, u => destroyProblem(state, u, kind));
  const i = gridOf(state.map).index(unit.q, unit.r), owner = razeOwner(state, unit, kind), burning = startRaze(state, unitId, kind, i);
  return { state: owner == null ? burning : worsenRelation(burning, seat, owner, "hostile"),
    event: { type: "raze", seat, payload: { unitId, unitType: unitKind(unit, state), kind, tile: i, at: [unit.q, unit.r], ...(owner != null ? { owner } : {}) } } };
}

// ---- Utvinningar (Gustafs beslut 2026-12-05) ----
// En stridande figur som står på en annan spelares förädlade ruta kan förstöra förädlingen (resursen försvinner
// från ägarens boning). Relationen till ägaren blir Krig om rutan ligger inom ägarens
// gräns, annars Fientlig (blir aldrig bättre). Ägaren får veta det (replayFor: "pillaged").
// Vems förädlingen är: i spelarens vy map.improvementOwners, annars boningen den ger sin resurs till
export function improvementOwner(world, i) {
  const known = world.map?.improvementOwners?.[i];
  if (known != null) return known;
  const id = improvementCity(world, i);
  return id == null ? null : (world.cities ?? []).find(c => c.id === id)?.owner ?? null;
}
// Ägarna (andra spelare) till förädlingar på rutorna tiles: att ta in dem inom sin gräns – anlägga en boning
// eller utöka gränsen – är en fientlig handling (Gustafs beslut 2026-12-06). world = tillståndet eller vyn.
export function claimedImprovementOwners(world, seat, tiles) {
  const improvements = world.improvements ?? world.map.improvements ?? {}, out = new Set();
  for (const i of tiles) if (improvements[i]) { const o = improvementOwner(world, i); if (o != null && o !== seat) out.add(o); }
  return [...out];
}
export const foundRelationRisks = (world, unit, current) =>
  relationRisks(claimedImprovementOwners(world, unit.owner, tilesAround(world.map, unit, CITY_WORK_RADIUS)).map(other => ({ other, to: "hostile" })), current);
export const expandRelationRisks = (world, seat, i, current) =>
  relationRisks(claimedImprovementOwners(world, seat, [i]).map(other => ({ other, to: "hostile" })), current);
export function pillageProblem(world, unit) {
  if (!fights(unit)) return "Bara stridande enheter kan förstöra utvinningar";
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (!(world.improvements ?? world.map.improvements ?? {})[i]) return "Här finns ingen utvinning";
  const owner = improvementOwner(world, i);
  if (owner == null || owner === unit.owner) return "Bara andra spelares utvinningar kan förstöras";
  return busyProblem(world, unit);
}
// Hur relationen till ägaren skulle ändras (för varningen; current(other) = relationen nu)
export function pillageRelationRisks(world, unit, current) {
  const i = gridOf(world.map).index(unit.q, unit.r), owner = improvementOwner(world, i);
  if (owner == null || owner === unit.owner) return [];
  return relationRisks([{ other: owner, to: borderOwners(world).get(i) === owner ? "war" : "hostile" }], current);
}
export function pillage(state, seat, unitId) {
  const unit = ownUnit(state, seat, unitId, u => pillageProblem(state, u));
  const i = gridOf(state.map).index(unit.q, unit.r);
  const owner = improvementOwner(state, i), resource = state.improvements[i];
  const inside = borderOwners(state).get(i) === owner;
  return { state: worsenRelation(startRaze(state, unitId, "improvement", i), seat, owner, inside ? "war" : "hostile"),
    event: { type: "raze", seat, payload: { unitId, unitType: unitKind(unit, state), kind: "improvement", tile: i, at: [unit.q, unit.r], resource, owner, inside } } };
}

// ---- Klart ----
// När ägarens nästa tur börjar: figurer som bränner (unit.raze) och står kvar på rutan förstör det de bränner.
// En utvinning lämnar ruiner (utbrända stockar och rök) tills rutan utvinns igen; resursen finns kvar på rutan
// som om den aldrig utvunnits (Gustafs beslut 2026-12-05). Returnerar de ändrade delarna av tillståndet och vad som förstördes.
export function razeDone(state, p) {
  const grid = gridOf(state.map), copy = key => ({ ...(state[key] ?? {}) });
  const parts = { roads: copy("roads"), bridges: copy("bridges"), forts: copy("forts"), harbors: copy("harbors"), wrecks: copy("wrecks") };
  const improvements = copy("improvements"), improvedFor = copy("improvedFor"), pillaged = copy("pillaged");
  const razed = [];
  const units = state.units.map(u => {
    if (u.owner !== p || !u.raze) return u;
    const { raze, ...rest } = u, i = raze.tile, kind = RAZABLE[raze.kind];
    if (grid.index(u.q, u.r) !== i) return rest;
    if (kind) {
      if (kind.stands({ map: state.map, ...parts }, i)) { kind.remove(parts, i, state); razed.push({ kind: raze.kind, tile: i, at: [u.q, u.r], unitId: u.id }); }
    } else if (improvements[i] != null) {
      const owner = improvementOwner(state, i), resource = improvements[i];
      if (owner != null && owner !== p) {
        delete improvements[i]; delete improvedFor[i];
        pillaged[i] = 1;
        const seenBy = [];
        for (let s = 0; s < state.settings.players; s++) if (s !== p && visibleTiles(state, s).has(i)) seenBy.push(s);
        razed.push({ kind: "improvement", tile: i, at: [u.q, u.r], unitId: u.id, resource, owner, seenBy });
      }
    }
    return rest;
  });
  return { units, improvements, improvedFor, pillaged, ...parts, razed };
}
