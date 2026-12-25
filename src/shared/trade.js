// Handel: att starta och avsluta handelsvägar (resurserna räknas i cityresources.js).
import { resourceInfo } from "./resources.js";
import { playerTechs } from "./techs.js";
import { linksOf, cityLinks } from "./connections.js";
import { localResources, cityResourceBalance, sentTrades } from "./cityresources.js";

// ---- Handel (Gustafs beslut 2026-12-23) ----
// En handelsväg skickar 1 av en resurs från en egen boning till en annan som den har förbindelse med (som till sätet: väg, flod
// eller hamn). Den sparas hos avsändaren: city.trades = [{ to, resource, cut?, pending? }], och gäller tills den avslutas. Det
// tar en runda att sätta igång (pending). Claudes val: den kostar inget och antalet begränsas bara av lediga resurser; bara resurser boningen själv utvinner kan skickas.
// Bryts förbindelsen står den still (cut) från ägarens nästa tur och resursen är tillbaka hos avsändaren tills den finns igen.
// Resurserna boningen kan skicka: { resurs: antal } – lediga, och utvunna av boningen själv (inte det som andra skickat hit)
export function tradableResources(world, city, techs = []) {
  const local = localResources(world, city, techs), out = {};
  for (const t of city.trades ?? []) local[t.resource] = (local[t.resource] ?? 0) - 1;   // även brutna vägar: de kommer i gång igen
  for (const [r, b] of Object.entries(cityResourceBalance(world, city, techs))) {
    const n = Math.min(b.free, local[r] ?? 0);
    if (n > 0) out[r] = n;
  }
  return out;
}
// Varför boningen from inte kan skicka resursen till boningen to, eller null (resource null: bara om de kan handla)
export function tradeProblem(world, from, to, resource = null, techs = []) {
  if (!from || !to || from.owner !== to.owner) return "Det är inte din boning";
  if (from.id === to.id) return "En boning kan inte handla med sig själv";
  const links = linksOf(world, from.owner);
  if (links[from.id] == null || links[from.id] !== links[to.id]) return `${from.name} och ${to.name} saknar förbindelse`;
  if (resource != null && !tradableResources(world, from, techs)[resource]) return `${from.name} har ingen ledig ${(resourceInfo(resource)?.name ?? resource).toLowerCase()} att skicka`;
  return null;
}
// count: hur många av resursen (en handelsväg var)
export function startTrade(state, seat, cityId, toId, resource, count = 1) {
  if (!Number.isInteger(count) || count < 1 || count > 50) throw new Error("Välj hur många som ska skickas");
  let next = state;
  for (let k = 0; k < count; k++) next = startOneTrade(next, seat, cityId, toId, resource);
  return { state: next, event: { type: "trade_start", seat, payload: { cityId, toId, resource, ...(count > 1 ? { count } : {}) } } };
}
function startOneTrade(state, seat, cityId, toId, resource) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const from = state.cities.find(c => c.id === cityId && c.owner === seat), to = state.cities.find(c => c.id === toId && c.owner === seat);
  const problem = tradeProblem(state, from, to, resource ?? "", playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const cities = state.cities.map(c => (c.id === cityId ? { ...c, trades: [...(c.trades ?? []), { to: toId, resource, pending: true }] } : c));
  return { ...state, cities };
}
// Varför handelsvägen inte kan avslutas, eller null: mottagaren använder resursen. (Utrustning och byggnader står kvar fast resursen
// försvinner, så annars kunde samma resurs användas i flera boningar.) En väg som står still går alltid att avsluta.
export function endTradeProblem(world, trade, techs = []) {
  if (!trade.active) return null;
  const to = world.cities.find(c => c.id === trade.to);
  return (cityResourceBalance(world, to, techs)[trade.resource]?.free ?? 0) < 1 ? `${to.name} har tagit resursen i anspråk` : null;
}
export function endTrade(state, seat, cityId, toId, resource) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const from = state.cities.find(c => c.id === cityId && c.owner === seat), techs = playerTechs(state, seat);
  const list = from ? sentTrades(state, from, techs) : [], same = list.filter(t => t.to === toId && t.resource === resource);
  if (!same.length) throw new Error("Handelsvägen finns inte");
  const trade = same.find(t => !t.active) ?? same.at(-1);
  const problem = endTradeProblem(state, trade, techs);
  if (problem) throw new Error(problem);
  const at = list.indexOf(trade);
  const cities = state.cities.map(c => (c.id === cityId ? withTrades(c, c.trades.filter((_, k) => k !== at)) : c));
  return { state: { ...state, cities }, event: { type: "trade_end", seat, payload: { cityId, toId, resource } } };
}
const withTrades = ({ trades: _t, ...c }, trades) => (trades.length ? { ...c, trades } : c);
// När spelarens tur börjar: vägar till boningar hen inte har kvar försvinner, och de utan förbindelse står still (cut)
export function checkTrades(state, seat) {
  if (!state.cities.some(c => c.owner === seat && c.trades?.length)) return state;
  const links = cityLinks(state, seat);
  return { ...state, cities: state.cities.map(c => (c.owner !== seat || !c.trades?.length ? c
    : withTrades(c, c.trades.filter(t => links[t.to] != null).map(({ cut: _c, ...t }) => ({ ...t, ...(links[t.to] !== links[c.id] ? { cut: true } : {}) }))))) };
}
