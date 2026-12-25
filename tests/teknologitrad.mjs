// Teknologiträdets placering (Gustafs önskemål 2026-12-19, src/client/techlayout.js): inga korsande linjer, inget som krockar
import assert from "node:assert/strict";
import { TECHS, ERAS, treeRequires } from "../src/shared/techs.js";
import { placeRows, crossings } from "../src/client/techlayout.js";
{
  const list = Object.keys(TECHS).filter(t => TECHS[t].available !== false), depth = {};
  const same = (a, b) => TECHS[a].era === TECHS[b].era;
  const d = t => depth[t] ??= Math.max(0, ...treeRequires(t).filter(r => same(r, t)).map(r => d(r) + 1));
  list.forEach(d);
  const cols = [];
  for (const e of Object.keys(ERAS)) {
    const own = list.filter(t => TECHS[t].era === e);
    for (let c = 0; own.some(t => depth[t] >= c); c++) cols.push(own.filter(t => depth[t] === c));
  }
  const edges = list.flatMap(t => treeRequires(t).map(r => ({ a: r, b: t, w: same(r, t) ? 1 : 0.15 })));
  const { y, rows } = placeRows(cols, edges);
  assert.equal(crossings(cols, edges.filter(e => e.w === 1), y), 0, "korsande linjer");
  for (const c of cols) { const s = c.map(t => y[t]).sort((a, b) => a - b); s.forEach((v, k) => assert.ok(v >= 0 && v + 1 <= rows && (!k || v - s[k - 1] >= 1), "krock")); }
  assert.ok(rows <= Math.max(...cols.map(c => c.length)) + 1, "trädet blev för högt");
}
for (const t of ["horsearchery", "siege", "pacts"]) assert.ok(!treeRequires(t).includes("bronzeworking"), `ingen linje från Bronssmide till ${t}`);
assert.ok(treeRequires("writing").includes("bronzeworking"), "linjen kvar utan annat krav");
console.log("teknologitrad: OK");
