// Reglernas moduler (uppdelade 2026-12-25): inga cirklar, ingen modul hämtar från game.js utom de som ligger ovanpå reglerna, och game.js
// skickar vidare allt från varje modul i sin lista, som går från grunden och uppåt.
import fs from "node:fs";
import * as game from "../src/shared/game.js";
const dir = new URL("../src/shared/", import.meta.url);
const files = fs.readdirSync(dir).filter(f => f.endsWith(".js"));
const text = Object.fromEntries(files.map(f => [f, fs.readFileSync(new URL(f, dir), "utf8")]));
const uses = Object.fromEntries(files.map(f => [f, [...text[f].matchAll(/^(?:import|export|\}|  ).*? from "\.\/([\w.]+)";/gm)].map(m => m[1])]));
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log("FEL:", msg); } };

const done = new Set();
const visit = (f, path) => {
  if (path.includes(f)) return ok(false, `cirkel: ${[...path.slice(path.indexOf(f)), f].join(" → ")}`);
  if (done.has(f)) return;
  for (const g of uses[f]) { ok(text[g] != null, `${f} hämtar från ${g} som inte finns`); if (text[g] != null) visit(g, [...path, f]); }
  done.add(f);
};
for (const f of files) visit(f, []);
for (const f of files) if (uses[f].includes("game.js")) ok(["bot.js", "combat.js"].includes(f), `${f} hämtar från game.js`);

const list = [...text["game.js"].matchAll(/^export \* from "\.\/([\w.]+)";/gm)].map(m => m[1]);
ok(list.length > 20, "listan i game.js hittades inte");
for (const [n, f] of list.entries()) {
  for (const g of uses[f]) ok(!list.includes(g) || list.indexOf(g) < n, `${f} använder ${g} som står efter den i listan`);
  for (const name of Object.keys(await import(new URL(f, dir)))) ok(game[name] !== undefined, `${name} i ${f} går inte att hämta från game.js`);
}
console.log(`moduler: ${list.length}, fails: ${fails}`);
