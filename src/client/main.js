// Startpunkt: växlar mellan startsidan, Nytt spel (#nytt-spel) och spelet (#spel).
import { generateMap } from "../shared/mapgen.js";
import { hexesInRadius, neighborCoords, key, toWorld } from "../shared/hex.js";
import { createGame } from "../shared/game.js";
import { settings } from "./newgame.js";

const $ = id => document.getElementById(id);

// Startsidans bild: en ö ritad från samma kartgenerator som spelet använder
function drawStartArt(svg) {
  const map = generateMap({ seed: 20261202, shape: "pangea", size: "medium" });
  const hexes = hexesInRadius(map.radius);
  const terrainAt = new Map(hexes.map((h, i) => [key(h.q, h.r), map.terrain[i]]));
  const S = 10, DEPTH = 5;
  const TOP = { field: "#8fb85b", forest: "#5f8c44", hill: "#88a24e", mountain: "#8b877d" };
  const SIDE = { field: "#5d7d37", forest: "#3f6230", hill: "#5b7235", mountain: "#5e5a52" };
  const pts = (cx, cy, r) => Array.from({ length: 6 }, (_, k) => {
    const a = Math.PI / 2 + k * Math.PI / 3;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");

  let shallow = "", sides = "", tops = "", marks = "";
  // ritas bakifrån och fram så att sidorna hamnar rätt
  const order = hexes.map((h, i) => ({ h, i, ...toWorld(h.q, h.r, S) })).sort((a, b) => a.z - b.z || a.x - b.x);
  for (const { h, i, x, z } of order) {
    const t = map.terrain[i];
    if (t === "water") {
      const coast = neighborCoords(h.q, h.r).some(n => (terrainAt.get(key(n.q, n.r)) ?? "water") !== "water");
      if (coast) shallow += `<polygon points="${pts(x, z + 3, S)}"/>`;
      continue;
    }
    sides += `<polygon points="${pts(x, z + DEPTH, S)}" fill="${SIDE[t]}"/>`;
    tops += `<polygon points="${pts(x, z, S * 0.985)}" fill="${TOP[t]}"/>`;
    if (t === "forest") for (const [dx, dz] of [[-3.5, 1], [3, -2], [1, 4]])
      marks += `<path d="M${x + dx} ${z + dz - 5.5}l3.2 6.5h-6.4z" fill="#2f6b3a"/>`;
    if (t === "hill") marks += `<path d="M${x - 6} ${z + 3}q6 -9 12 0z" fill="#7a9443"/>`;
    if (t === "mountain") marks += `<path d="M${x - 7} ${z + 4}l7 -13l7 13z" fill="#77736b"/><path d="M${x - 2.2} ${z - 4.6}l2.2 -4.4l2.2 4.4z" fill="#f3f3ef"/>`;
  }
  const ext = Math.sqrt(3) * S * (map.radius + 0.6);
  svg.setAttribute("viewBox", `${-ext} ${-ext * 0.92} ${ext * 2} ${ext * 1.9}`);
  svg.innerHTML = `<g fill="#5fb0c8" opacity=".55">${shallow}</g><g>${sides}</g><g stroke="rgba(29,42,20,.18)" stroke-width=".5">${tops}</g><g>${marks}</g>`;
}

// Partiet finns bara i minnet tills servern är på plats; laddas sidan om är det borta
let game = null;

function route() {
  let page = location.hash.slice(1);
  if (page === "spel" && !game) { history.replaceState(null, "", location.pathname); page = ""; }
  $("start").hidden = page !== "";
  $("newGameView").hidden = page !== "nytt-spel";
  $("gameView").hidden = page !== "spel";
  if (page === "spel") {
    $("gameLoading").hidden = false;
    import("./gameview.js")
      .then(m => { m.showGame(game, 0); $("gameLoading").hidden = true; })
      .catch(err => { $("gameLoading").textContent = "Spelet kunde inte laddas. Ladda om sidan."; console.error(err); });
  }
}

$("newGame").addEventListener("click", () => { location.hash = "nytt-spel"; });
$("startGame").addEventListener("click", () => {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  game = createGame({ settings: { ...settings }, seed });
  location.hash = "spel";
});
addEventListener("hashchange", route);
drawStartArt($("startArt"));
route();
