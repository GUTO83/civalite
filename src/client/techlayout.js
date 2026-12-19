// Teknologiträdets placering (Gustafs önskemål 2026-12-19): kolumnen följer av hur många steg in i eran teknologin ligger, och
// höjden räknas ut så att linjerna korsar varandra så lite som möjligt och teknologier som hör ihop hamnar i höjd med varandra.
// Ingen grafik här; researchwindow.js ritar.

// cols: kolumnerna med teknologier; edges: [{ a, b, w }] linjer från krav a till b (w: vikt, låg för krav från en tidigare era,
// som inte har någon synlig linje). Ger { y: { teknologi: rad }, rows } där raderna är minst 1 isär i varje kolumn.
export function placeRows(cols, edges) {
  const col = {}, y = {};
  cols.forEach((list, c) => list.forEach(t => { col[t] = c; }));
  const lines = edges.filter(e => e.a in col && e.b in col), drawn = lines.filter(e => e.w >= 1);
  const order = cols.map(list => [...list]);
  const center = list => list.forEach((t, k) => { y[t] = k - (list.length - 1) / 2; });
  order.forEach(center);
  // en ordnings kostnad: korsningar mest, linjer genom andra teknologier näst mest, sedan linjernas höjdskillnad
  const at = (e, x) => y[e.a] + (y[e.b] - y[e.a]) * (x - col[e.a]) / (col[e.b] - col[e.a]);
  const cost = () => {
    let sum = 0;
    for (const e of lines) sum += e.w * Math.abs(y[e.a] - y[e.b]);
    drawn.forEach((e, i) => {
      for (let c = col[e.a] + 1; c < col[e.b]; c++) for (const t of order[c]) if (Math.abs(y[t] - at(e, c)) < 0.5) sum += 50;
      for (const f of drawn.slice(i + 1)) {
        const l = Math.max(col[e.a], col[f.a]), r = Math.min(col[e.b], col[f.b]);
        if (l < r && (at(e, l) - at(f, l)) * (at(e, r) - at(f, r)) < -1e-9) sum += 100;
      }
    });
    return sum;
  };
  // byt plats på två i taget i samma kolumn så länge det blir bättre; från flera utgångslägen, det bästa vinner
  let best = Infinity, bestOrder = order.map(l => [...l]);
  for (let start = 0; start < 6; start++) {
    cols.forEach((list, c) => {
      const k = list.length ? (start * (c + 1)) % list.length : 0;
      order[c] = [...list.slice(k), ...list.slice(0, k)];
      if (start % 2) order[c].reverse();
      center(order[c]);
    });
    let now = cost();
    for (let better = true; better;) {
      better = false;
      for (const list of order) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const swap = () => { [list[i], list[j]] = [list[j], list[i]]; center(list); };
        swap();
        const next = cost();
        if (next < now - 1e-9) { now = next; better = true; } else swap();
      }
    }
    if (now < best - 1e-9) { best = now; bestOrder = order.map(l => [...l]); }
  }
  bestOrder.forEach((l, c) => { order[c] = l; center(l); });
  // höjderna: varje teknologi dras mot medelhöjden av dem den hör ihop med, utan att byta ordning eller komma närmare än 1 rad
  const near = {};
  for (const { a, b, w } of drawn) { (near[a] ??= []).push([b, w]); (near[b] ??= []).push([a, w]); }
  for (let n = 0; n < 60; n++) {
    for (const list of n % 2 ? [...order].reverse() : order) {
      const groups = [];   // intilliggande som stöter i varandra flyttas tillsammans
      list.forEach((t, k) => {
        const ns = near[t] ?? [], w = ns.reduce((s, [, v]) => s + v, 0);
        const want = w ? ns.reduce((s, [o, v]) => s + y[o] * v, 0) / w : y[t];
        groups.push({ sum: want - k, n: 1 });
        while (groups.length > 1 && groups.at(-2).sum / groups.at(-2).n > groups.at(-1).sum / groups.at(-1).n) {
          const g = groups.pop(); groups.at(-1).sum += g.sum; groups.at(-1).n += g.n;
        }
      });
      let k = 0;
      for (const g of groups) for (let i = 0; i < g.n; i++, k++) y[list[k]] = g.sum / g.n + k;
    }
  }
  // kolumner som hänger ihop med synliga linjer (en era) flyttas i höjdled tillsammans, så att erorna står mitt för varandra
  const part = cols.map((_, c) => c);
  for (const e of drawn) { const from = part[col[e.b]], to = part[col[e.a]]; part.forEach((p, c) => { if (p === from) part[c] = to; }); }
  for (const p of new Set(part)) {
    const own = order.filter((_, c) => part[c] === p).flat(), ys = own.map(t => y[t]), mid = Math.round((Math.min(...ys) + Math.max(...ys)) * 2) / 4;
    for (const t of own) y[t] -= mid;
  }
  const top = Math.min(...Object.values(y));
  for (const t in y) y[t] = Math.round((y[t] - top) * 4) / 4;   // kvarts rader: raka linjer, och avståndet på minst 1 består
  return { y, rows: Math.max(...Object.values(y)) + 1 };
}

// Antal linjer som korsar varandra (för testet)
export function crossings(cols, edges, y) {
  const col = {};
  cols.forEach((list, c) => list.forEach(t => { col[t] = c; }));
  const at = (e, x) => y[e.a] + (y[e.b] - y[e.a]) * (x - col[e.a]) / (col[e.b] - col[e.a]);
  let n = 0;
  edges.forEach((e, i) => edges.slice(i + 1).forEach(f => {
    const l = Math.max(col[e.a], col[f.a]), r = Math.min(col[e.b], col[f.b]);
    if (l < r && (at(e, l) - at(f, l)) * (at(e, r) - at(f, r)) < -1e-9) n++;
  }));
  return n;
}
