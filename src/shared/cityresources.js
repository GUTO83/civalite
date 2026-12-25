// Boningens resurser: vad den utvinner, tar emot genom handel och använder.
import { gridOf } from "./grid.js";
import { tileResources, resourceInfo } from "./resources.js";
import { makeRng } from "./rng.js";
import { UNIT_TYPES } from "./units.js";
import { BUILDINGS, buildExists, buildInfo } from "./buildings.js";
import { cityTerritory } from "./territory.js";
import { fortResource, bridgeResource } from "./structures.js";
import { EQUIPMENT } from "./equipment.js";

// Avsändarens handelsvägar med taken: resursen är i anspråk (inte bruten, mottagaren finns kvar och resursen räcker), och active: den
// kommer fram (en ny väg är på väg första rundan)
export function sentTrades(world, city, techs) {
  if (!city.trades?.length) return [];
  const left = localResources(world, city, techs);
  return city.trades.map(t => {
    const there = (world.cities ?? []).some(c => c.id === t.to && c.owner === city.owner);
    const taken = there && !t.cut && (left[t.resource] ?? 0) > 0;
    if (taken) left[t.resource]--;
    return { from: city.id, ...t, taken, active: taken && !t.pending };
  });
}
// Alla handelsvägar till och från boningen. world = tillståndet eller ägarens vy
export const cityTrades = (world, city, techs = []) => (world.cities ?? []).filter(c => c.owner === city.owner && c.trades?.length)
  .flatMap(c => sentTrades(world, c, techs)).filter(t => t.from === city.id || t.to === city.id);

// ---- Boningens resurser (Gustafs beslut) ----
// Varje ruta som en arbetare förädlat för en resurs ger 1 av resursen till arbetarens hemboning
// (den boning som byggde arbetaren, unit.home), så länge rutan är förädlad (inget samlas per runda;
// två förädlade skogsrutor = 2 trä). Resurser hör till en boning; kan de skickas till en annan egen
// boning (handel, trade.js). state.improvements: { rutindex: resurs }; state.improvedFor:
// { rutindex: boningens id } (map.improvements / map.improvedFor i spelarens vy). Rutor utan
// improvedFor (äldre spel, arbetare utan hemboning) räknas till boningen vars gräns de ligger inom.
// Vissa enheter (och senare byggnader) kräver 1 av en resurs (`needs` i UNIT_TYPES): de kan bara
// väljas när boningen har en ledig, och när de är klara tas 1 i anspråk (unit.uses = { city,
// resource }). Dör enheten blir resursen ledig igen (Gustafs beslut).
// Resurserna på en ruta: inga på en boningsruta (där står bara boningen, Gustafs beslut 2026-12-03)
export function resourcesOnTile(world, i, techs = []) {
  const grid = gridOf(world.map);
  if ((world.cities ?? []).some(c => grid.index(c.q, c.r) === Number(i))) return [];
  return tileResources(world.map, i, techs);
}
// Vilken boning en förädlad ruta ger sin resurs till (Gustafs beslut 2026-12-05): ligger rutan inom en boningsgräns
// går den till den boningen – även om en arbetare från en annan boning förädlat den, eller om gränsen växt över
// rutan efteråt. Utanför alla gränser: boningen som förädlade den (improvedFor).
// world = tillståndet eller ägarens vy (map, improvements, improvedFor, cities)
export function improvementCity(world, i) {
  const inside = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(Number(i)));
  if (inside) return inside.id;
  return (world.improvedFor ?? world.map.improvedFor ?? {})[i] ?? null;
}
// Boningens resurser med handeln inräknad: det den utvinner, utan det den skickar, med det den tar emot
export function cityResources(world, city, techs = []) {
  const out = localResources(world, city, techs);
  for (const t of cityTrades(world, city, techs)) if (t.taken) {
    if (t.to === city.id) { if (t.active) out[t.resource] = (out[t.resource] ?? 0) + 1; }
    else if (!--out[t.resource]) delete out[t.resource];
  }
  return out;
}
// Det boningen själv utvinner, utan handel
export function localResources(world, city, techs = []) {
  const out = {};
  const improvements = world.improvements ?? world.map.improvements ?? {};
  // boningarna för äldre rutor utan improvedFor (boningen själv är alltid med)
  const cities = (world.cities ?? []).some(c => c.id === city.id) ? world.cities : [...(world.cities ?? []), city];
  for (const [k, r] of Object.entries(improvements)) {
    const i = Number(k);
    if (improvementCity({ ...world, cities }, i) !== city.id) continue;
    if (resourcesOnTile(world, i, techs).includes(r)) out[r] = (out[r] ?? 0) + resourceAmount(world, i, r);
  }
  return out;
}
// Hur mycket en utvunnen resurs ger: 1 eller 2, fast för rutan och resursen. Räknas ur tillståndets hemliga
// amountSalt; i spelarens vy står mängden för de utvunna rutorna i map.amounts. Mat-resurser och äldre spel: alltid 1.
export function resourceAmount(world, i, r) {
  if (resourceInfo(r)?.cityFood) return 1;
  const shown = (world.amounts ?? world.map?.amounts)?.[i];   // vyn (finns)
  if (shown != null) return shown;
  if (world.amountSalt == null) return 1;
  let h = (world.amountSalt ^ Math.imul(Number(i) + 1, 0x9e3779b1)) >>> 0;
  for (const ch of r) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return makeRng(h)() < 0.5 ? 2 : 1;
}

// Resurser som boningens enheter, byggnader och träfästningar har tagit i anspråk: { resurs: antal }
export function resourcesInUse(units, city, forts = {}, bridges = {}) {
  const out = {};
  for (const b of city.buildings ?? []) { const r = BUILDINGS[b]?.needs; if (r) out[r] = (out[r] ?? 0) + 1; }
  // pågående bygge som kräver en resurs: resursen är i anspråk från att bygget börjar
  if (city.buildClaim) out[city.buildClaim] = (out[city.buildClaim] ?? 0) + 1;
  // träfästningar: klara och under bygge tar 1 trä i arbetarens hemboning (Gustafs beslut 2026-12-05)
  // bara ägarens egna anspråk (en övertagen boning ärver inte den förra ägarens)
  const mine = x => x?.owner == null || x.owner === city.owner;
  for (const f of Object.values(forts ?? {})) if (f?.city === city.id && mine(f)) out[fortResource(f)] = (out[fortResource(f)] ?? 0) + 1;
  for (const u of units) if (u.work?.fort && u.work.city === city.id && mine(u)) out[fortResource(u.work)] = (out[fortResource(u.work)] ?? 0) + 1;
  // broar: samma sak, 1 trä (Gustafs beslut 2026-12-06)
  for (const b of Object.values(bridges ?? {})) if (b?.city === city.id && mine(b)) out[bridgeResource(b)] = (out[bridgeResource(b)] ?? 0) + 1;
  for (const u of units) if (u.work?.bridge && u.work.city === city.id && mine(u)) out[bridgeResource(u.work)] = (out[bridgeResource(u.work)] ?? 0) + 1;
  for (const u of units) {
    if (!mine(u)) continue;
    if (u.uses?.city === city.id) out[u.uses.resource] = (out[u.uses.resource] ?? 0) + 1;
    for (const [g, v] of Object.entries(u.gear ?? {}))   // utrustning (flintyxa, häst) tar 1 var
      if (v?.city === city.id && EQUIPMENT[g]) out[EQUIPMENT[g].resource] = (out[EQUIPMENT[g].resource] ?? 0) + 1;
  }
  return out;
}
// Boningens resurser: { resurs: { total, used, free } }. world = tillståndet eller ägarens vy.
export function cityResourceBalance(world, city, techs = []) {
  const total = cityResources(world, city, techs);
  const used = resourcesInUse(world.units ?? [], city, world.forts ?? world.map?.forts, world.bridges ?? world.map?.bridges);
  // det som skickas till en annan boning är boningens egna, i anspråk (Gustafs beslut 2026-12-23)
  for (const t of cityTrades(world, city, techs)) if (t.taken && t.from === city.id) {
    total[t.resource] = (total[t.resource] ?? 0) + 1;
    used[t.resource] = (used[t.resource] ?? 0) + 1;
  }
  const out = {};
  for (const r of new Set([...Object.keys(total), ...Object.keys(used)]))
    out[r] = { total: total[r] ?? 0, used: used[r] ?? 0, free: Math.max(0, (total[r] ?? 0) - (used[r] ?? 0)) };
  return out;
}
// Resurserna som ger boningen mat och produktion (till cityYields): som cityResources, men en resurs med
// produktionsbonus inget när alla är i anspråk. world måste ha units.
export function bonusResources(world, city, techs = []) {
  const out = cityResources(world, city, techs);
  const balance = cityResourceBalance(world, city, techs);
  for (const r of Object.keys(out)) if (resourceInfo(r)?.cityProduction && !balance[r]?.free) delete out[r];
  return out;
}
// Vad en resurs ger boningen, som korta rader (Gustafs beslut 2026-12-05: klick på resursen i boningsfönstret).
// Byggs ur regeldata: mat (cityFood), utrustning (EQUIPMENT), enheter och byggnader som kräver den (needs).
// world: spelet eller vyn (för regelversionen; byggnader som inte finns i spelet nämns inte)
export function resourceEffects(r, world = null) {
  const out = [];
  const food = resourceInfo(r)?.cityFood;
  if (food) out.push(`+${food} mat per runda`);
  const prod = resourceInfo(r)?.cityProduction;
  if (prod) out.push(`+${prod} produktion per runda om boningen har minst en ledig (fler ger inte mer)`);
  for (const e of Object.values(EQUIPMENT).filter(e => e.resource === r)) {
    const who = e.units.map(t => UNIT_TYPES[t]?.name.toLowerCase()).join(" och ");
    const bonus = [e.strength ? `+${e.strength} styrka` : "", e.moves ? `+${e.moves} förflyttning` : ""].filter(Boolean).join(", ");
    out.push(`${e.name} till ${who} (${bonus})`);
  }
  for (const [, info] of [...Object.entries(UNIT_TYPES), ...Object.entries(BUILDINGS)].filter(([t, i]) => i.needs === r && (!world || buildExists(t, world))))
    out.push(`Behövs för att bygga ${info.name.toLowerCase()}`);
  return out.length ? out : ["Ger inget än"];
}
// Varför boningen inte kan bygga typen för att en resurs saknas, eller null
export function buildResourceProblem(type, balance) {
  const r = buildInfo(type)?.needs;
  if (!r || (balance[r]?.free ?? 0) >= 1) return null;
  return `Kräver 1 ${(resourceInfo(r)?.name ?? r).toLowerCase()} (boningen har ingen ledig)`;
}

// Resursen ett pågående bygge väntar på, eller null: boningen har ingen ledig kvar (t.ex. när rutan har hamnat i en annan
// bonings gräns), så bygget blir inte klart förrän den får en igen (endTurn). world = tillståndet eller ägarens vy
export function buildWaitsFor(world, city, techs = []) {
  if (!city.build || !buildResourceProblem(city.build, cityResourceBalance(world, withoutBuildClaim(city), techs))) return null;
  return buildInfo(city.build).needs;
}

// Boningen utan anspråket som bygget gjort på sin resurs
export const withoutBuildClaim = c => { if (!c?.buildClaim) return c; const { buildClaim: _b, ...rest } = c; return rest; };
