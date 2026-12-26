// Handeln på jordgloben (Gustafs val 2026-12-24; ersatte handelsöversikten): linjerna, och boningarnas resurser på etiketterna.
// Bara i spel med handel. Ritas i globewindow.js
import { cityTrades, cityResourceBalance, localResources, linksOf, isCapital } from "../shared/game.js";

// Handeln samlad per avsändare och mottagare: { from, to, goods: [{ resource, n, state }], state }; state "on" | "new" | "stuck"
function tradeLines(world, own, techs) {
  const out = new Map();
  for (const c of own) for (const t of cityTrades(world, c, techs)) {
    if (t.from !== c.id || !own.some(d => d.id === t.to)) continue;
    const state = !t.taken ? "stuck" : t.pending ? "new" : "on", k = `${t.from}>${t.to}`, line = out.get(k) ?? { from: t.from, to: t.to, goods: [] };
    const same = line.goods.find(g => g.resource === t.resource && g.state === state);
    if (same) same.n++; else line.goods.push({ resource: t.resource, n: 1, state });
    out.set(k, line);
  }
  return [...out.values()].map(l => ({ ...l, state: ["on", "new", "stuck"].find(x => l.goods.some(g => g.state === x)) }));
}
// Hela rikets resurser: { resurs: { free, total } }, det boningarna utvinner och hur mycket som är ledigt någonstans. Det som skickas räknas en gång
function realmStock(world, own, techs) {
  const out = {}, add = (r, key, n) => { (out[r] ??= { free: 0, total: 0 })[key] += n; };
  for (const c of own) {
    for (const [r, n] of Object.entries(localResources(world, c, techs))) add(r, "total", n);
    for (const [r, b] of Object.entries(cityResourceBalance(world, c, techs))) add(r, "free", b.free);
  }
  return out;
}
// Förbindelserna som handel kan gå längs: från varje boning till sätet, eller till den första boningen i en grupp utan sätet: [{ from, to }]
function openRoutes(world, seat, own) {
  const links = linksOf(world, seat), hub = {};
  for (const c of own) if (hub[links[c.id]] == null || isCapital(world.cities, c)) hub[links[c.id]] = c.id;
  return own.filter(c => hub[links[c.id]] !== c.id).map(c => ({ from: c.id, to: hub[links[c.id]] }));
}
/** Till jordgloben: { all: [[resurs, { free, total }]] (hela riket), open (förbindelserna), lines, stock(boningens id): som all } */
export function tradeOverview(world, seat, techs) {
  const own = world.cities.filter(c => c.owner === seat);
  return { all: Object.entries(realmStock(world, own, techs)).filter(([, b]) => b.total > 0), open: openRoutes(world, seat, own), lines: tradeLines(world, own, techs), stock: id => Object.entries(cityResourceBalance(world, own.find(c => c.id === id), techs)).filter(([, b]) => b.total > 0) };
}
