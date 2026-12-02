// Startpunkt: växlar mellan startsidan, Nytt spel (#nytt-spel) och ett parti (#spel-KOD).
import { generateMap } from "../shared/mapgen.js";
import { hexesInRadius, neighborCoords, key, toWorld } from "../shared/hex.js";
import { settings } from "./newgame.js";
import { call, hasSession } from "./api.js";
import { CIVS, civName } from "../shared/civs.js";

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
      const state = g.status === "lobby" ? ` · Lobby, ${g.joined} av ${g.settings.players}`
        : g.status === "active" && g.currentSeat === g.seat ? " · Din tur" : "";
      meta.textContent = `${SIZE_TEXT[g.settings.size] ?? g.settings.size} · ${g.settings.players} spelare · Runda ${g.turn}${state}`;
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

// ---- Ett parti: hämta, visa, vänta på spelare, gå med ----
let pollTimer = null, gameView = null;

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

function whoList(game) {
  const box = el("div", { className: "who" });
  for (let seat = 0; seat < game.settings.players; seat++) {
    const p = game.players.find(x => x.seat === seat);
    const dot = el("i");
    dot.style.background = p ? p.color : "transparent";
    dot.style.border = "1px solid rgba(255,255,255,.6)";
    const label = !p ? "Ledig plats" : p.civ ? `${p.name} · ${civName(p.civ)}` : `${p.name} · väljer civilisation…`;
    box.append(el("span", { className: p ? "" : "open" }, dot, label));
  }
  return box;
}

function showPanel(...kids) {
  const panel = $("gamePanel");
  panel.replaceChildren(...kids);
  panel.hidden = kids.length === 0;
}

// Den som öppnar en länk till ett spel hen inte är med i
function showJoinOffer(game) {
  $("gameLoading").hidden = false;
  $("gameLoading").textContent = "";
  $("turnChip").replaceChildren(`Spel ${game.code}`);
  const free = game.players.length < game.settings.players;
  const kids = [el("h3", { textContent: `Spel ${game.code}` }), whoList(game)];
  if (game.status === "lobby" && free) {
    const btn = el("button", { type: "button", className: "primary", textContent: "Gå med i spelet" });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try { await call("join_game", { code: game.code }); openGame(game.code); }
      catch (err) { btn.disabled = false; showPanel(...kids, el("div", { className: "error", textContent: err.message })); }
    });
    kids.push(btn);
  } else {
    kids.push(el("p", { textContent: game.status === "lobby" ? "Spelet är fullt." : "Spelet har redan börjat, så det går inte att gå med." }));
  }
  showPanel(...kids);
}

function showLobby(game, seat) {
  if (game.status !== "lobby") { showPanel(); return; }
  const isHost = seat === game.hostSeat;
  const joined = game.players.length, total = game.settings.players;
  const host = game.players.find(p => p.seat === game.hostSeat);
  const link = location.origin + location.pathname + "#spel-" + game.code;

  const copy = el("button", { type: "button", textContent: "Kopiera länk" });
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(link); copy.textContent = "Länken är kopierad"; }
    catch { copy.textContent = link; }
  });
  // Välj civilisation: tagna av andra går inte att välja
  const me = game.players.find(p => p.seat === seat);
  const civs = el("div", { className: "civs", role: "group", ariaLabel: "Välj civilisation" });
  for (const [id, civ] of Object.entries(CIVS)) {
    const taker = game.players.find(p => p.civ === id && p.seat !== seat);
    const b = el("button", { type: "button", className: me?.civ === id ? "on" : "", disabled: !!taker,
      textContent: civ.name, title: taker ? `Vald av ${taker.name}` : "" });
    b.setAttribute("aria-pressed", String(me?.civ === id));
    b.addEventListener("click", async () => {
      if (me?.civ === id) return;
      for (const x of civs.children) x.disabled = true;
      try { await call("choose_civ", { code: game.code, civ: id }); }
      catch (err) { flash(err.message); }
      openGame(game.code, { quiet: true });
    });
    civs.append(b);
  }
  const allChosen = game.players.every(p => p.civ);

  const kids = [
    el("h3", { textContent: "Lobby" }),
    el("p", { textContent: `${joined} av ${total} platser fyllda. Ge koden eller länken till de andra spelarna.` }),
    el("div", { className: "code", textContent: game.code }),
    whoList(game),
    copy,
    el("div", { className: "label", textContent: me?.civ ? `Din civilisation: ${civName(me.civ)}` : "Välj din civilisation" }),
    civs,
  ];
  if (isHost) {
    const start = el("button", { type: "button", className: "primary", textContent: "Börja spela", disabled: joined < 2 || !allChosen });
    start.addEventListener("click", async () => {
      start.disabled = true;
      start.textContent = "Startar…";
      try { await call("start_game", { code: game.code }); openGame(game.code, { quiet: true }); }
      catch (err) { showPanel(...kids, el("div", { className: "error", textContent: err.message })); }
    });
    kids.push(start, el("p", { textContent: joined < 2 ? "Minst två spelare behövs. När du börjar kan ingen fler gå med."
      : !allChosen ? "Alla spelare måste välja civilisation innan du kan börja."
      : "När du börjar kan ingen fler gå med, och lediga platser tas bort." }));
  } else {
    kids.push(el("p", { textContent: `Väntar på att ${host?.name ?? "värden"} startar spelet.` }));
  }
  showPanel(...kids);
}

async function openGame(code, { quiet = false } = {}) {
  clearTimeout(pollTimer);
  if (!quiet) { $("gameLoading").hidden = false; $("gameLoading").textContent = "Hämtar spelet…"; showPanel(); }
  try {
    const data = await call("get_game", { code });
    if (location.hash.toUpperCase() !== "#SPEL-" + code) return;   // man har hunnit gå därifrån
    if (data.notPlayer) { showJoinOffer(data.game); return; }
    gameView ??= await loadGameView();
    // Kartan ritas om bara när något har hänt i partiet
    const stamp = `${data.game.status}|${data.view.turn}|${data.game.currentSeat}|${data.game.players.length}`;
    if (!quiet || stamp !== openGame.stamp) gameView.showGame(data, { keepCamera: quiet });
    openGame.stamp = stamp;
    current = data;
    $("gameLoading").hidden = true;
    showLobby(data.game, data.seat);
    schedulePoll(data);
  } catch (err) {
    console.error(err);
    if (!quiet) $("gameLoading").textContent = err.message || "Spelet kunde inte laddas.";
    else pollTimer = setTimeout(() => openGame(code, { quiet: true }), 10000);
  }
}

// ---- Drag ----
let current = null, busy = false;

// Medan man väntar (på spelare i lobbyn, eller på att de andra gör sin tur) frågar sidan
// servern var femte sekund om något har hänt.
function schedulePoll(data) {
  clearTimeout(pollTimer);
  const waiting = data.game.status === "lobby" || (data.game.status === "active" && data.game.currentSeat !== data.seat);
  if (waiting) pollTimer = setTimeout(() => openGame(data.game.code, { quiet: true }), 5000);
}

function flash(message) {
  const box = $("gameMsg");
  box.textContent = message;
  box.hidden = false;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => { box.hidden = true; }, 4000);
}

// Skickar ett drag till servern och visar resultatet
async function play(action, data) {
  if (busy || !current) return;
  busy = true;
  try {
    const result = await call(action, { code: current.game.code, ...data });
    current = result;
    openGame.stamp = `${result.game.status}|${result.view.turn}|${result.game.currentSeat}|${result.game.players.length}`;
    gameView.showGame(result, { keepCamera: true });
    schedulePoll(result);
  } catch (err) {
    flash(err.message);
    openGame(current.game.code, { quiet: true });   // hämta läget från servern igen
  } finally {
    busy = false;
  }
}

async function loadGameView() {
  const m = await import("./gameview.js");
  m.setActions({ onMove: (unitId, q, r) => play("move", { unitId, q, r }) });
  return m;
}

function route() {
  const page = location.hash.slice(1);
  const code = page.startsWith("spel-") ? page.slice(5).toUpperCase() : null;
  $("start").hidden = page !== "";
  $("newGameView").hidden = page !== "nytt-spel";
  $("gameView").hidden = !code;
  if (!$("start").hidden) loadMyGames();
  if (code) openGame(code); else clearTimeout(pollTimer);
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
$("endTurn").addEventListener("click", () => play("end_turn", {}));
$("joinForm").addEventListener("submit", async e => {
  e.preventDefault();
  const code = $("joinCode").value.trim().toUpperCase();
  if (!code) return;
  $("joinBtn").disabled = true;
  $("joinError").hidden = true;
  try {
    await call("join_game", { code });
    location.hash = "spel-" + code;
  } catch (err) {
    $("joinError").textContent = err.message;
    $("joinError").hidden = false;
  } finally {
    $("joinBtn").disabled = false;
  }
});
addEventListener("hashchange", route);
drawStartArt($("startArt"));
route();
