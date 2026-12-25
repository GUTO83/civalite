// Att utrusta enheter, och anspråken på boningens resurser.
import { gridOf } from "./grid.js";
import { resourceInfo } from "./resources.js";
import { TECHS, playerTechs } from "./techs.js";
import { theUnitCap } from "./unitnames.js";
import { BUILDINGS, WALLS } from "./buildings.js";
import { cityTerritory } from "./territory.js";
import { fortsOf, fortResource, bridgesOf, bridgeResource } from "./structures.js";
import { EQUIPMENT, equipTech, GEAR_LOSS_ROUNDS } from "./equipment.js";
import { canAct, unitHomeCity } from "./unitstate.js";
import { cityResourceBalance } from "./cityresources.js";

// Varför figuren inte kan få utrustningen, eller null. world = tillståndet eller ägarens vy.
export function equipProblem(world, unit, item, techs = []) {
  const e = EQUIPMENT[item];
  if (!e || !e.units.includes(unit.type)) return `${theUnitCap(unit, world)} kan inte få den utrustningen`;
  const tech = equipTech(item, unit.type);
  if (!techs.includes(tech)) return `Kräver ${TECHS[tech]?.name ?? tech}`;
  if (unit.gear?.[item]) return `${theUnitCap(unit, world)} har redan ${e.name.toLowerCase()}`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  const home = unitHomeCity(world, unit);
  if (!home) return `${theUnitCap(unit, world)} hör inte till någon boning`;
  if (!cityTerritory(world.map, home).includes(gridOf(world.map).index(unit.q, unit.r))) return `${theUnitCap(unit, world)} måste stå inom ${home.name}s gräns`;
  if ((cityResourceBalance(world, home, techs)[e.resource]?.free ?? 0) < 1)
    return `Kräver 1 ${(resourceInfo(e.resource)?.name ?? e.resource).toLowerCase()} i ${home.name} (ingen ledig)`;
  return null;
}
export function equipUnit(state, seat, unitId, item) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = equipProblem(state, unit, item, playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const home = unitHomeCity(state, unit);
  const { fortify, work, ...rest } = unit;   // en förskansning bryts
  const units = state.units.map(u => (u.id !== unitId ? u
    : { ...rest, home: home.id, mp: 0, riverStep: true, acted: true, gear: { ...(unit.gear ?? {}), [item]: { city: home.id, ready: false } } }));
  return { state: { ...state, units }, event: { type: "equip", seat, payload: { unitId, item } } };
}
// ---- Resursanspråk (Gustafs beslut 2026-12-05) ----
// Det som tagit en av boningens resurser i anspråk: utrustning på figurer, byggnader (pallisad) och träfästningar.
// Spelaren kan återkalla ett anspråk (`revokeClaim`): det räknar ned GEAR_LOSS_ROUNDS av ägarens turer och håller
// resursen så länge; sedan försvinner utrustningen (figuren blir som förut), byggnaden rivs eller fästningen
// försvinner, och resursen är ledig. Bara återkallade
// anspråk räknar ned; de andra behålls även när boningens resurser inte räcker (rutan förlorad m.m.; Gustafs beslut 2026-12-18).
// Nedräkningen: lost (rundor kvar) och revoked på utrustningen, city.buildingLoss { byggnad: { lost, revoked } }
// och forts[ruta].lost/revoked.
// Anspråken i en boning: [{ kind: "gear", unitId, item, resource, lost, revoked } | { kind: "building", building, … }
// | { kind: "fort", tile, … }]. world = tillståndet eller ägarens vy.
export function cityClaims(world, city) {
  const out = [];
  for (const u of world.units ?? []) for (const [g, v] of Object.entries(u.gear ?? {}))
    if (v?.city === city.id && EQUIPMENT[g] && u.owner === city.owner) out.push({ kind: "gear", unitId: u.id, unitType: u.type, item: g, resource: EQUIPMENT[g].resource, lost: v.lost ?? null, revoked: !!v.revoked });
  // enheter som kräver en resurs (galären: trä) – räknar ned som utrustning och försvinner (Gustafs beslut 2026-12-16)
  for (const u of world.units ?? []) if (u.uses?.city === city.id && u.owner === city.owner)
    out.push({ kind: "unit", unitId: u.id, unitType: u.type, resource: u.uses.resource, lost: u.uses.lost ?? null, revoked: !!u.uses.revoked });
  for (const b of city.buildings ?? []) if (BUILDINGS[b]?.needs) {
    const l = city.buildingLoss?.[b];
    out.push({ kind: "building", building: b, resource: BUILDINGS[b].needs, lost: l?.lost ?? null, revoked: !!l?.revoked });
  }
  for (const [k, f] of Object.entries(fortsOf(world))) if (f?.city === city.id && (f.owner == null || f.owner === city.owner))
    out.push({ kind: "fort", tile: Number(k), resource: fortResource(f), lost: f.lost ?? null, revoked: !!f.revoked });
  for (const [k, b] of Object.entries(bridgesOf(world))) if (b?.city === city.id && (b.owner == null || b.owner === city.owner))
    out.push({ kind: "bridge", tile: Number(k), resource: bridgeResource(b), lost: b.lost ?? null, revoked: !!b.revoked });
  return out;
}
export function revokeClaim(state, seat, cityId, claim) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  const c = cityClaims(state, city).find(x => x.kind === claim?.kind && (x.kind === "gear" ? x.unitId === claim.unitId && x.item === claim.item
    : x.kind === "unit" ? x.unitId === claim.unitId
    : x.kind === "building" ? x.building === claim.building : x.kind === claim.kind && x.tile === claim.tile));
  if (!c) throw new Error("Det finns inget sådant anspråk");
  if (c.revoked) throw new Error("Det är redan återkallat");
  const mark = { lost: GEAR_LOSS_ROUNDS, revoked: true };
  let next = state;
  if (c.kind === "gear") next = { ...state, units: state.units.map(u => (u.id !== c.unitId ? u : { ...u, gear: { ...u.gear, [c.item]: { ...u.gear[c.item], ...mark } } })) };
  if (c.kind === "unit") next = { ...state, units: state.units.map(u => (u.id !== c.unitId ? u : { ...u, uses: { ...u.uses, ...mark } })) };
  if (c.kind === "building") next = { ...state, cities: state.cities.map(x => (x.id !== cityId ? x : { ...x, buildingLoss: { ...(x.buildingLoss ?? {}), [c.building]: mark } })) };
  if (c.kind === "fort") next = { ...state, forts: { ...state.forts, [c.tile]: { ...state.forts[c.tile], ...mark } } };
  if (c.kind === "bridge") next = { ...state, bridges: { ...state.bridges, [c.tile]: { ...state.bridges[c.tile], ...mark } } };
  return { state: next, event: { type: "revoke", seat, payload: { cityId, claim: { kind: c.kind, unitId: c.unitId, item: c.item, building: c.building, tile: c.tile } } } };
}
// Anspråk följer med resursen (Gustafs önskemål 2026-12-12): tar en annan egen boning över resursrutan (t.ex. när en ny boning
// anläggs) har den förra boningen fler anspråk än resurser. Då flyttas flyttbara anspråk – träfästningar, broar, arbeten med dem,
// byggda enheters och utrustningens anspråk – till en egen boning som har resursen ledig, i första hand till prefer.
// Byggnader och återkallade anspråk flyttas inte. Görs när en boning anläggs, när gränsen utökas och när turen börjar.
export function moveClaims(state, seat, prefer = null) {
  const own = () => next.cities.filter(c => c.owner === seat);
  const bal = c => cityResourceBalance(next, c, playerTechs(next, seat));
  let next = state;
  for (const city of own()) {
    for (const [res, b] of Object.entries(bal(city))) {
      let over = b.used - b.total;
      while (over > 0) {
        const target = own().filter(c => c.id !== city.id && (bal(c)[res]?.free ?? 0) > 0)
          .sort((a, b2) => (b2.id === prefer) - (a.id === prefer))[0];
        if (!target) break;
        // ett flyttbart anspråk i city på res
        const fortKey = Object.keys(next.forts ?? {}).find(k => next.forts[k]?.city === city.id && !next.forts[k].revoked && fortResource(next.forts[k]) === res) ?? null;
        const bridgeKey = !fortKey ? Object.keys(next.bridges ?? {}).find(k => next.bridges[k]?.city === city.id && !next.bridges[k].revoked && bridgeResource(next.bridges[k]) === res) ?? null : null;
        const clear = v => { const { lost: _l, ...rest } = v; return { ...rest, city: target.id }; };
        if (fortKey) { next = { ...next, forts: { ...next.forts, [fortKey]: clear(next.forts[fortKey]) } }; over--; continue; }
        if (bridgeKey) { next = { ...next, bridges: { ...next.bridges, [bridgeKey]: clear(next.bridges[bridgeKey]) } }; over--; continue; }
        const u = next.units.find(u => u.owner === seat && ((u.work?.city === city.id && ((u.work.fort && res === fortResource(u.work)) || (u.work.bridge && res === bridgeResource(u.work))))
          || (u.uses?.city === city.id && u.uses.resource === res)
          || Object.entries(u.gear ?? {}).some(([g, v]) => v?.city === city.id && !v.revoked && EQUIPMENT[g]?.resource === res)));
        if (!u) break;
        let moved;
        if (u.work?.city === city.id && ((u.work.fort && res === fortResource(u.work)) || (u.work.bridge && res === bridgeResource(u.work)))) moved = { ...u, work: { ...u.work, city: target.id } };
        else if (u.uses?.city === city.id && u.uses.resource === res) moved = { ...u, uses: { ...u.uses, city: target.id } };
        else {
          const [g] = Object.entries(u.gear).find(([g, v]) => v?.city === city.id && !v.revoked && EQUIPMENT[g]?.resource === res);
          moved = { ...u, gear: { ...u.gear, [g]: clear(u.gear[g]) } };
        }
        next = { ...next, units: next.units.map(x => (x.id === u.id ? moved : x)) };
        over--;
      }
    }
  }
  return next;
}

// När spelarens tur börjar (endTurn): påbörjad utrustning blir klar; återkallade anspråk räknar
// ned och försvinner. Ger { units, cities, forts, bridges, roads }.
export function settleClaims(state, seat) {
  let units = state.units.map(u => (u.owner === seat && u.gear
    ? { ...u, gear: Object.fromEntries(Object.entries(u.gear).map(([g, v]) => [g, { ...v, ready: true }])) } : u));
  let cities = state.cities, forts = { ...(state.forts ?? {}) }, bridges = { ...(state.bridges ?? {}) }, roads = { ...(state.roads ?? {}) };
  const world = { ...state, units, forts, bridges };
  // ny nedräkning: null = försvinner, annars { lost?, revoked? }; bara återkallade räknar ned
  const step = v => (!v.revoked ? {} : v.lost > 1 ? { lost: v.lost - 1, revoked: true } : null);
  for (const city of state.cities.filter(c => c.owner === seat)) {
    const claims = cityClaims(world, city);
    let cityNext = { ...city, buildings: [...(city.buildings ?? [])], buildingLoss: { ...(city.buildingLoss ?? {}) } };
    for (const c of claims) {
      const n = step(c);
      if (c.kind === "gear") units = units.map(u => {
        if (u.id !== c.unitId) return u;
        const gear = { ...u.gear }, { lost, revoked, ...base } = gear[c.item];
        if (n) gear[c.item] = { ...base, ...n }; else delete gear[c.item];
        return { ...u, gear };
      });
      if (c.kind === "unit") {   // enheten försvinner, med det den bär
        if (!n) units = units.filter(u => u.id !== c.unitId && u.aboard !== c.unitId);
        else units = units.map(u => (u.id !== c.unitId ? u : { ...u, uses: (({ lost, revoked, ...b }) => ({ ...b, ...n }))(u.uses) }));
      }
      if (c.kind === "building") {
        if (!n) {
          cityNext.buildings = cityNext.buildings.filter(b => b !== c.building); delete cityNext.buildingLoss[c.building];
          if (WALLS.includes(c.building)) { delete cityNext.wallHp; delete cityNext.wallHit; }
        }
        else if (n.lost != null) cityNext.buildingLoss[c.building] = n; else delete cityNext.buildingLoss[c.building];
      }
      if (c.kind === "fort") {
        if (!n) delete forts[c.tile];
        else { const { lost, revoked, ...base } = forts[c.tile]; forts[c.tile] = { ...base, ...n }; }
      }
      if (c.kind === "bridge") {   // bron försvinner: flodrutan blir utan väg igen
        if (!n) { delete bridges[c.tile]; delete roads[c.tile]; }
        else { const { lost, revoked, ...base } = bridges[c.tile]; bridges[c.tile] = { ...base, ...n }; }
      }
    }
    if (!Object.keys(cityNext.buildingLoss).length) delete cityNext.buildingLoss;
    cities = cities.map(x => (x.id === city.id ? cityNext : x));
  }
  // återkallade anspråk vars boning inte längre är spelarens (övertagen eller raserad): räknar ned som
  // andra återkallade och försvinner sedan
  const own = new Set(cities.filter(c => c.owner === seat).map(c => c.id));
  const orphan = v => v?.revoked && !own.has(v.city);
  const goneUnits = new Set(units.filter(u => u.owner === seat && orphan(u.uses) && !step(u.uses)).map(u => u.id));
  units = units.filter(u => !goneUnits.has(u.id) && !goneUnits.has(u.aboard))
    .map(u => (u.owner === seat && orphan(u.uses) ? { ...u, uses: (({ lost, revoked, ...b }) => ({ ...b, ...step(u.uses) }))(u.uses) } : u));
  units = units.map(u => {
    if (u.owner !== seat || !Object.values(u.gear ?? {}).some(orphan)) return u;
    const gear = { ...u.gear };
    for (const [g, v] of Object.entries(gear)) if (orphan(v)) { const n = step(v), { lost, revoked, ...base } = v; if (n) gear[g] = { ...base, ...n }; else delete gear[g]; }
    return { ...u, gear };
  });
  for (const [k, f] of Object.entries(forts)) if (f?.owner === seat && orphan(f)) {
    const n = step(f), { lost, revoked, ...base } = f;
    if (n) forts[k] = { ...base, ...n }; else delete forts[k];
  }
  for (const [k, b] of Object.entries(bridges)) if (b?.owner === seat && orphan(b)) {
    const n = step(b), { lost, revoked, ...base } = b;
    if (n) bridges[k] = { ...base, ...n }; else { delete bridges[k]; delete roads[k]; }
  }
  units = units.map(u => (u.gear && !Object.keys(u.gear).length ? (({ gear, ...r }) => r)(u) : u));
  return { units, cities, forts, bridges, roads };
}
