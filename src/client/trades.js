// Handeln på jordgloben (Gustafs val 2026-12-24; ersatte handelsöversikten): linjerna, och boningarnas resurser på etiketterna.
// Bara i spel med handel (regelversion 94). Ritas i globewindow.js
import { cityTrades, cityResourceBalance } from "../shared/game.js";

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
/** Till jordgloben: { lines, stock(boningens id): [[resurs, { free, total }]] } */
export function tradeOverview(world, seat, techs) {
  const own = world.cities.filter(c => c.owner === seat);
  return { lines: tradeLines(world, own, techs), stock: id => Object.entries(cityResourceBalance(world, own.find(c => c.id === id), techs)).filter(([, b]) => b.total > 0) };
}
