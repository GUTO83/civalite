// Startpunkt: växlar mellan startsidan, Nytt spel (#nytt-spel) och ett parti (#spel-KOD).
import { generateMap } from "../shared/mapgen.js";
import { hexesInRadius, neighborCoords, key, toWorld } from "../shared/hex.js";
import { settings } from "./newgame.js";
import { call, hasSession } from "./api.js";

const $ = id => document.getElementById(id);
const SIZE_TEXT = { small: "Liten", medium: "Mellan", large: "Stor" };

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

// Dina spel på startsidan. Listan hämtas bara om man redan är inloggad (har spelat förut).
async function loadMyGames() {
  const box = $("myGames"), list = $("myGamesList");
  if (!(await hasSession())) { box.hidden = true; return; }
  try {
    const { games } = await call("my_games");
    list.replaceChildren(...games.map(g => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gamerow";
      const title = document.createElement("b");
      title.textContent = "Spel " + g.code;
      const meta = document.createElement("span");
      const waiting = g.joined < g.settings.players ? ` · ${g.joined} av ${g.settings.players} har gått med` : "";
      meta.textContent = `${SIZE_TEXT[g.settings.size] ?? g.settings.size} · ${g.settings.players} spelare · Tur ${g.turn}${waiting}`;
      b.append(title, meta);
      b.addEventListener("click", () => { location.hash = "spel-" + g.code; });
      li.append(b);
      return li;
    }));
    box.hidden = games.length === 0;
  } catch (err) {
    console.error(err);
    box.hidden = true;
  }
}

async function openGame(code) {
  $("gameLoading").hidden = false;
  $("gameLoading").textContent = "Hämtar spelet…";
  try {
    const [data, view] = await Promise.all([call("get_game", { code }), import("./gameview.js")]);
    view.showGame(data);
    $("gameLoading").hidden = true;
  } catch (err) {
    console.error(err);
    $("gameLoading").textContent = err.message || "Spelet kunde inte laddas.";
  }
}

function route() {
  const page = location.hash.slice(1);
  const code = page.startsWith("spel-") ? page.slice(5).toUpperCase() : null;
  $("start").hidden = page !== "";
  $("newGameView").hidden = page !== "nytt-spel";
  $("gameView").hidden = !code;
  if (!$("start").hidden) loadMyGames();
  if (code) openGame(code);
}

$("newGame").addEventListener("click", () => { location.hash = "nytt-spel"; });
$("startGame").addEventListener("click", async () => {
  const btn = $("startGame");
  btn.disabled = true;
  btn.textContent = "Skapar världen…";
  $("newGameError").hidden = true;
  try {
    const { code } = await call("create_game", { settings: { ...settings } });
    location.hash = "spel-" + code;
  } catch (err) {
    $("newGameError").textContent = err.message;
    $("newGameError").hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = "Starta spelet";
  }
});
addEventListener("hashchange", route);
drawStartArt($("startArt"));
route();
