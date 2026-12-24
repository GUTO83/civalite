// Startpunkt: växlar mellan startsidan, Nytt spel (#nytt-spel) och ett parti (#spel-KOD).
import { generateMap } from "../shared/mapgen.js";
import { toWorld, DIRS } from "../shared/hex.js";
import { gridOf } from "../shared/grid.js";
import { settings } from "./newgame.js";
import { call, hasSession, setNeedLogin } from "./api.js";
import { notifyControl, refreshSubscription } from "./notify.js";
import { startUpdateCheck, isReloading, loadMatching } from "./update.js";
import { CIVS, civName } from "../shared/civs.js";
import { openCivPicker, closeCivPicker } from "./civpicker.js";
import { terrainInfo, isSea } from "../shared/terrain.js";
import { PLAYER_COLORS } from "../shared/game.js";
import { formatTurnTime, GAME_TEMPOS, tempoFits } from "../shared/players.js";
import { watchRotation } from "./viewport.js";

const $ = id => document.getElementById(id);
const SIZE_TEXT = { small: "Liten", medium: "Mellan", large: "Stor" };

// Startsidans bild: en ö ritad från samma kartgenerator som spelet använder
function drawStartArt(svg) {
  const map = generateMap({ seed: 20261202, shape: "pangea", size: "medium" });
  const grid = gridOf(map);
  const S = 10, DEPTH = 5;
  const at = (q, r) => { const p = grid.pos(q, r); return { x: p.x * S, z: p.z * S }; };
  const hex = c => "#" + c.toString(16).padStart(6, "0");
  const lookOf = t => terrainInfo(t).look ?? {};
  const pts = (cx, cy, r) => Array.from({ length: 6 }, (_, k) => {
    const a = Math.PI / 2 + k * Math.PI / 3;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");

  let shallow = "", sides = "", tops = "", marks = "", rivers = "";
  // ritas bakifrån och fram så att sidorna hamnar rätt
  const order = grid.indices().map(i => { const h = grid.coord(i); return { i, ...at(h.q, h.r) }; }).sort((a, b) => a.z - b.z || a.x - b.x);
  const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  // bara den största ön (Gustafs önskemål 2026-12-13): inga poler, inga småöar, kustvattnet bara runt den
  const isLand = i => !isSea(map.terrain[i]) && !terrainInfo(map.terrain[i]).place?.poleRows;
  let island = new Set();
  const seen = new Set();
  for (const s0 of grid.indices()) {
    if (seen.has(s0) || !isLand(s0)) continue;
    const part = new Set([s0]), stack = [s0];
    seen.add(s0);
    while (stack.length) for (const { j } of grid.neighbors(stack.pop()))
      if (j !== undefined && !seen.has(j) && isLand(j)) { seen.add(j); part.add(j); stack.push(j); }
    if (part.size > island.size) island = part;
  }
  for (const { i, x, z } of order) {
    const t = map.terrain[i];
    if (terrainInfo(t).place?.poleRows) continue;   // polernas is hör inte till bilden av landet
    if (isSea(t)) {
      // kustvatten bara bredvid ön och inte över kartans kant (rutan bredvid ska ligga intill i bilden)
      const coast = grid.neighbors(i).some(({ j }) => {
        if (j === undefined || !island.has(j)) return false;
        const h = grid.coord(j), p = at(h.q, h.r);
        return Math.hypot(p.x - x, p.z - z) < S * 2.5;
      });
      if (coast) shallow += `<polygon points="${pts(x, z + 3, S)}"/>`;
      continue;
    }
    if (!island.has(i)) continue;
    box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.z0 = Math.min(box.z0, z); box.z1 = Math.max(box.z1, z);
    const look = lookOf(t);
    sides += `<polygon points="${pts(x, z + DEPTH, S)}" fill="${hex(look.side ?? 0x6a6a60)}"/>`;
    tops += `<polygon points="${pts(x, z, S * 0.985)}" fill="${hex(look.colors?.[0] ?? 0x9a9a8e)}"/>`;
    for (const d of map.rivers?.[i] ?? []) {
      const e = toWorld(DIRS[d][0], DIRS[d][1], S);
      rivers += `<path d="M${x.toFixed(1)} ${z.toFixed(1)}l${(e.x / 2).toFixed(1)} ${(e.z / 2).toFixed(1)}"/>`;
    }
    if (look.decor === "trees") for (const [dx, dz] of [[-3.5, 1], [3, -2], [1, 4]])
      marks += `<path d="M${x + dx} ${z + dz - 5.5}l3.2 6.5h-6.4z" fill="#2f6b3a"/>`;
    if (look.decor === "hills") marks += `<path d="M${x - 6} ${z + 3}q6 -9 12 0z" fill="#7a9443"/>`;
    if (look.decor === "peaks") marks += `<path d="M${x - 7} ${z + 4}l7 -13l7 13z" fill="#77736b"/><path d="M${x - 2.2} ${z - 4.6}l2.2 -4.4l2.2 4.4z" fill="#f3f3ef"/>`;
  }
  // bilden visar landet med lite hav runt om
  const pad = S * 2.2;
  svg.setAttribute("viewBox", `${box.x0 - pad} ${box.z0 - pad} ${box.x1 - box.x0 + pad * 2} ${box.z1 - box.z0 + pad * 2}`);
  svg.innerHTML = `<g fill="#5fb0c8" opacity=".55">${shallow}</g><g>${sides}</g><g stroke="rgba(29,42,20,.18)" stroke-width=".5">${tops}</g><g stroke="#4fa3c7" stroke-width="2.4" stroke-linecap="round">${rivers}</g><g>${marks}</g>`;
}

// Dina spel på startsidan. Listan hämtas bara om man redan är inloggad (har spelat förut).
let gamesFetchedAt = 0;   // när startsidans lista senast hämtades
async function loadMyGames() {
  const box = $("myGames"), list = $("myGamesList");
  gamesFetchedAt = Date.now();   // (refreshStartList: inte två hämtningar i rad när flera händelser kommer samtidigt)
  if (!account || !(await hasSession())) { box.hidden = true; return; }   // utan spelarkonto: inga spel att visa
  checkAccount().then(showAccountLine);   // snittiden per drag (speltempot) kan ha ändrats sedan sist
  try {
    const { games, kickedFrom } = await call("my_games");
    if (kickedFrom?.length) showNotice(kickedText(kickedFrom));
    list.replaceChildren(...games.map(g => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gamerow";
      const title = document.createElement("b");
      title.textContent = "Spel " + g.code;
      const meta = document.createElement("span");
      const state = g.status === "lobby" ? ` · Lobby, ${g.joined} av ${g.settings.players}`
        : g.status === "active" && g.currentSeat === g.seat ? " · Din tur" : g.status === "finished" ? " · Avslutat" : "";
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

// Civilisationens flagga och namn, som i listan man väljer ur (Gustafs önskemål 2026-12-24)
const civLabel = id => {
  const flag = el("i", { className: "civflag" });
  flag.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${CIVS[id]?.flag ?? ""}</svg>`;
  return [flag, el("span", { textContent: civName(id) })];
};
// Platserna i ett spel, i ordning. Den som skapade spelet har plats 1.
// mySeat: min plats (där väljer jag civilisation i en lista). onJoin: knapp på första lediga plats.
// onKick(seat): värden kan kicka andra spelare med ett rött kryss längst till höger (Gustafs önskemål 2026-12-14)
function seatList(game, { mySeat = null, onCiv = null, onJoin = null, onColor = null, onKick = null } = {}) {
  const list = el("ol", { className: "seats" });
  const firstFree = [...Array(game.settings.players).keys()].find(s => !game.players.some(p => p.seat === s));
  for (let seat = 0; seat < game.settings.players; seat++) {
    const p = game.players.find(x => x.seat === seat);
    const dot = el("i");
    if (p) dot.style.background = p.color;
    const mine = p && seat === mySeat;
    // namnet från spelarkontot; ett tryck visar rutan om spelaren (Gustafs önskemål 2026-12-13)
    const label = p ? el("button", { type: "button", className: "who", textContent: p.name, onclick: () => showPlayerInfo(game.code, seat, p.name) })
      : el("b", { textContent: "Ledig plats" });
    const who = el("span", { className: "name" }, dot, label,
      ...(mine ? [el("small", { textContent: "du" })] : []));
    let civ;
    if (p && seat === mySeat && onCiv) {
      // Min plats: välj civilisation; de som andra har valt går inte att välja
      civ = el("button", { type: "button", className: "civbtn" }, ...(p.civ ? civLabel(p.civ) : ["Välj civilisation…"]));
      civ.setAttribute("aria-haspopup", "dialog");
      civ.addEventListener("click", () => openCivPicker({ chosen: p.civ, takenBy: id => game.players.find(x => x.civ === id && x.seat !== seat)?.name ?? null,
        onPick: id => { civ.disabled = true; civ.replaceChildren(...civLabel(id)); onCiv(id); } }));
    } else if (p) {
      civ = el("span", { className: p.civ ? "civ" : "civ muted" }, ...(p.civ ? civLabel(p.civ) : ["väljer civilisation…"]));
    } else if (onJoin && seat === firstFree) {
      civ = el("button", { type: "button", className: "primary", textContent: "Ta platsen" });
      civ.addEventListener("click", () => { civ.disabled = true; onJoin(); });
    } else {
      civ = el("span", { className: "civ muted", textContent: "" });
    }
    // ingen numrering och ingen värd-etikett: värden är alltid den överst (Gustafs beslut 2026-12-03)
    const row = el("li", { className: p ? "" : "open" }, who, civ);
    if (p && onKick && seat !== mySeat) {
      const kick = el("button", { type: "button", className: "kick", textContent: "✕", ariaLabel: `Kicka ${p.name}`, title: `Kicka ${p.name}` });
      kick.addEventListener("click", async () => { kick.disabled = true; await onKick(seat, p.name); kick.disabled = false; });
      row.classList.add("kickable");
      row.append(kick);
    }
    // min plats: välj färg bland spelarfärgerna; de som andra har valt går inte att välja (Gustafs önskemål 2026-12-12)
    if (mine && onColor) {
      const colors = el("div", { className: "colors", role: "radiogroup", ariaLabel: "Välj färg" });
      for (const c of PLAYER_COLORS) {
        const taker = game.players.find(x => x.color === c && x.seat !== seat);
        const b = el("button", { type: "button", className: p.color === c ? "on" : "", disabled: !!taker,
          ariaLabel: taker ? `Färgen har ${taker.name}` : "Välj färgen", title: taker ? taker.name : "" });
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(p.color === c));
        b.style.background = c;
        if (p.color !== c && !taker) b.addEventListener("click", () => { colors.querySelectorAll("button").forEach(x => { x.disabled = true; }); onColor(c); });
        colors.append(b);
      }
      row.append(colors);
    }
    list.append(row);
  }
  return list;
}


function showPanel(...kids) {
  const panel = $("gamePanel");
  panel.replaceChildren(...kids);
  panel.hidden = kids.length === 0;
  if (!kids.length || !panel.querySelector(".civbtn")) closeCivPicker();   // spelet började eller lobbyn stängdes
}

// Rutan om en spelare: när kontot skapades, antal spel och snittid per drag (Gustafs önskemål 2026-12-13)
// (code null: det egna kontot, när man trycker på sitt namn på startsidan)
async function showPlayerInfo(code, seat, name) {
  $("playerName").textContent = name;
  $("playerFacts").textContent = "Hämtar…";
  $("playerStats").hidden = true;
  $("playerView").hidden = false;
  try {
    const info = await call("player_info", code == null ? {} : { code, seat });
    const created = new Date(info.createdAt).toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });
    $("playerFacts").textContent = `Konto skapat ${created}`;
    // antal spel och snitt per drag, totalt och per speltempo (Gustafs önskemål 2026-12-18)
    const row = (tag, ...cells) => { const tr = el("tr"); tr.append(...cells.map(c => el(tag, { textContent: c }))); return tr; };
    const line = (label, x) => row("td", label, String(x.games), x.turnTime ? formatTurnTime(x.turnTime.seconds) : "–");
    $("playerStats").replaceChildren(row("th", "Förväntat turtempo", "Spel", "Snitt per drag"), line("Totalt", info),
      ...(info.tempos ?? []).filter(t => t.tempo).map(t => line(GAME_TEMPOS[t.tempo]?.name ?? t.tempo, t)));
    $("playerStats").hidden = false;
  } catch (err) {
    $("playerFacts").textContent = err.message;
  }
}
$("accountShown").addEventListener("click", () => showPlayerInfo(null, null, account));
// Enkelt besked med en OK-knapp
// Kickad ur ett pågående spel genom omröstning (Gustafs önskemål 2026-12-18)
const kickedText = codes => `Du har blivit kickad från spel ${codes.join(" och ")} på grund av inaktivitet`;
function showNotice(text) {
  $("noticeText").textContent = text;
  $("noticeView").hidden = false;
}
watchRotation();   // iPhone: räkna om skärmen när telefonen vridits
$("noticeOk").addEventListener("click", () => { $("noticeView").hidden = true; });
$("playerClose").addEventListener("click", () => { $("playerView").hidden = true; });

// Speltempo (Gustafs önskemål 2026-12-13): raden som visas när man går med och i lobbyn (äldre spel har inget tempo)
function tempoLine(game) {
  const t = GAME_TEMPOS[game.settings?.tempo];
  return t ? el("p", { className: "tempo", textContent: `Förväntat turtempo: ${t.name} (${t.text})` }) : null;
}
// Varningsruta när ens snitt per drag är långsammare än spelets tempo; true = gå med
// Utan snitt per drag (Gustafs önskemål 2026-12-14): en ruta om vad tempot innebär (tempots newcomer-text).
function confirmTempo(game) {
  const tempo = game.settings?.tempo, t = GAME_TEMPOS[tempo];
  const turnTime = turnTimes[tempo] ?? null;   // snittet i spel med samma turtempo (Gustafs önskemål 2026-12-18)
  if (!t || (!t.always && turnTime && tempoFits(tempo, turnTime))) return Promise.resolve(true);
  // långsammare snitt än spelets tempo (Gustafs önskemål 2026-12-14); den som är snabbare får ingen ruta (2026-12-18)
  const text = t.always ? t.always : !turnTime ? t.newcomer
    : "Din genomsnittstid i spel med det här turtempot är långsammare än vad som förväntas. Värden kan kicka dig ur spelarlobbyn, och under spelet kan de andra spelarna rösta om att kicka dig om du inte gör dina drag i förväntad hastighet.";
  return ask(t.always ? t.name : "Passar turtempot dig?", text, turnTime && !t.always ? "Gå med ändå" : "Gå med");
}
// Fråga med en ja-knapp och Avbryt; true = ja
function ask(title, text, yes) {
  $("tempoTitle").textContent = title;
  $("tempoWarning").textContent = text;
  $("tempoJoin").textContent = yes;
  $("tempoView").hidden = false;
  return new Promise(resolve => {
    const done = ok => () => { $("tempoView").hidden = true; resolve(ok); };
    $("tempoJoin").onclick = done(true);
    $("tempoCancel").onclick = done(false);
  });
}

// Den som öppnar en länk till ett spel hen inte är med i
function showJoinOffer(game, banned = false) {
  const open = !banned && game.status === "lobby" && game.players.length < game.settings.players;
  const kids = [el("h3", { textContent: `Spel ${game.code}` })];
  const join = async () => {
    if (!(await confirmTempo(game))) return;
    try { await call("join_game", { code: game.code }); openGame(game.code); }
    catch (err) { showJoinOffer(game); $("gamePanel").append(el("div", { className: "error", textContent: err.message })); }
  };
  kids.push(seatList(game, { onJoin: open ? join : null }));
  const tl = tempoLine(game);
  if (tl) kids.push(tl);
  kids.push(el("p", { textContent: banned ? "Värden har kickat dig, så du kan inte gå med i det här spelet igen." : open ? "Ta en ledig plats för att gå med. Sedan väljer du civilisation."
    : game.status === "lobby" ? "Spelet är fullt." : "Spelet har redan börjat, så det går inte att gå med." }));
  showPanel(...kids);
}

function showLobby(game, seat, { force = false } = {}) {
  if (game.status !== "lobby") { showLobby.last = null; showPanel(); return; }
  // Rita bara om när något ändrats, så att en öppen lista inte stängs när sidan uppdateras;
  // inte heller medan man skriver sitt namn
  const stamp = JSON.stringify([game.code, seat, game.players]);
  if (!force && stamp === showLobby.last && !$("gamePanel").hidden) return;
  showLobby.last = stamp;
  const isHost = seat === game.hostSeat;
  const joined = game.players.length;
  const host = game.players.find(p => p.seat === game.hostSeat);
  const link = location.origin + location.pathname + "#spel-" + game.code;

  const copy = el("button", { type: "button", textContent: "Kopiera länk" });
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(link); copy.textContent = "Länken är kopierad"; }
    catch { copy.textContent = link; }
  });
  const allChosen = game.players.every(p => p.civ);
  const chooseCiv = async civ => {
    try { await call("choose_civ", { code: game.code, civ }); }
    catch (err) { flash(err.message); }
    showLobby.last = null;   // rita om även om inget ändrades, så att listan går att använda igen
    openGame(game.code, { quiet: true });
  };

  const chooseColor = async color => {
    try { await call("choose_color", { code: game.code, color }); }
    catch (err) { flash(err.message); }
    showLobby.last = null;
    openGame(game.code, { quiet: true });
  };

  // frågan först (Gustafs beslut 2026-12-19): den kickade kan inte gå med igen
  const kickPlayer = async (kickSeat, name) => {
    if (!(await ask(`Kicka ${name}?`, `${name} förlorar sin plats och kan inte gå med i det här spelet igen.`, "Kicka"))) return;
    try { await call("kick_player", { code: game.code, seat: kickSeat, name }); }
    catch (err) { flash(err.message); }
    showLobby.last = null;
    openGame(game.code, { quiet: true });
  };

  const kids = [
    el("h3", { textContent: "Lobby" }),
    el("div", { className: "coderow" }, el("div", { className: "code", textContent: game.code }), copy),
    seatList(game, { mySeat: seat, onCiv: chooseCiv, onColor: chooseColor, onKick: isHost ? kickPlayer : null }),
    ...[tempoLine(game)].filter(Boolean),
    (showLobby.notify ??= notifyControl()),   // notis när det blir ens tur (Gustafs önskemål 2026-12-08)
  ];
  if (isHost) {
    const start = el("button", { type: "button", className: "primary", textContent: "Börja spela", disabled: joined < 2 || !allChosen });
    start.addEventListener("click", async () => {
      start.disabled = true;
      start.textContent = "Världen skapas…";
      try { await call("start_game", { code: game.code }); openGame(game.code, { quiet: true }); }
      catch (err) { showPanel(...kids, el("div", { className: "error", textContent: err.message })); }
    });
    // ingen förklaring under knappen (Gustafs beslut 2026-12-03); bara varför den är grå
    kids.push(start);
    if (joined < 2 || !allChosen) kids.push(el("p", { textContent: joined < 2 ? "Minst två spelare behövs." : "Alla måste välja civilisation." }));
  } else {
    kids.push(el("p", { textContent: `Väntar på att ${host?.name ?? "värden"} startar spelet.` }));
  }
  showPanel(...kids);
}

// Det som avgör om kartan ritas om när sidan frågat servern igen (även en omröstning om att kicka någon)
const stampOf = d => `${d.game.status}|${d.view.turn}|${d.game.currentSeat}|${d.game.players.length}|${JSON.stringify(d.view.kick ?? null)}`;

async function openGame(code, { quiet = false } = {}) {
  clearTimeout(pollTimer);
  if (!quiet) { $("gameLoading").hidden = false; $("gameLoading").textContent = "Hämtar spelet…"; showPanel(); }
  try {
    const data = await call("get_game", { code });
    if (location.hash.toUpperCase() !== "#SPEL-" + code) return;   // man har hunnit gå därifrån
    // Lobbyn (och den som inte är med) visas utan karta; världen finns först när spelet startat
    const lobby = data.notPlayer || data.game.status === "lobby";
    $("gameView").classList.toggle("lobbymode", lobby);
    $("gameLoading").hidden = true;
    // kickad av värden: tillbaka till startmenyn med beskedet (Gustafs önskemål 2026-12-14)
    if (data.kicked) { clearTimeout(pollTimer); current = null; location.hash = ""; showNotice(data.inactive ? kickedText([code]) : "Du har blivit kickad av värden och kan inte gå med i spelet igen"); return; }
    if (data.notPlayer) { showJoinOffer(data.game, data.banned); return; }
    if (lobby) {
      current = data;
      showLobby(data.game, data.seat);
      schedulePoll(data);
      return;
    }
    if (!gameView) {
      $("gameLoading").textContent = "Hämtar spelet…"; $("gameLoading").hidden = false;
      gameView = await loadGameView();
      $("gameLoading").hidden = true;
    }
    if (isReloading() || location.hash.toUpperCase() !== "#SPEL-" + code) return;   // man kan ha gått därifrån under tiden
    // Kartan ritas om bara när något har hänt i partiet
    const stamp = stampOf(data);
    if (!quiet || stamp !== openGame.stamp) gameView.showGame(data, { keepCamera: quiet });
    openGame.stamp = stamp;
    current = data;
    showPanel();
    schedulePoll(data);
  } catch (err) {
    console.error(err);
    // syns spelet inte än (t.ex. när lobbyn just blivit ett spel) skulle ett tyst fel ge en vit sida: visa felet
    // en lobby som redan syns räknas också: ett tillfälligt nätfel när lobbyn frågar igen ska inte visas (2026-12-09)
    const shown = String(openGame.stamp ?? "").startsWith("active") || current?.game?.code === code;
    if (!quiet || !shown) { $("gameLoading").hidden = false; $("gameLoading").textContent = `Spelet kunde inte laddas: ${err.message || err}`;
      if (err.stack && !err.plain) showError(String(err.stack).split("\n").slice(0, 4).join("\n")); }
    if (!quiet) return;
    pollTimer = setTimeout(() => openGame(code, { quiet: true }), document.hidden ? POLL_HIDDEN : 10000);
  }
}

// ---- Drag ----
let current = null, busy = false;

// Medan man väntar (på spelare i lobbyn, eller på att de andra gör sin tur) frågar sidan
// servern om något har hänt: var femte sekund när fliken syns, var femte minut när den inte
// syns (varje fråga är ett anrop till servern, och gratisplanen har en månadskvot). När man
// kommer tillbaka till fliken frågar den direkt.
const POLL_VISIBLE = 5000, POLL_HIDDEN = 5 * 60 * 1000;
const isWaiting = data => data.game.status === "lobby" || (data.game.status === "active" && data.game.currentSeat !== data.seat);
function schedulePoll(data) {
  clearTimeout(pollTimer);
  if (isWaiting(data)) pollTimer = setTimeout(() => openGame(data.game.code, { quiet: true }), document.hidden ? POLL_HIDDEN : POLL_VISIBLE);
}
// startsidans lista hämtas på nytt när appen kommer fram igen (Gustafs önskemål 2026-12-11: efter en notis stod
// "Din tur" inte på spelkortet, eftersom appen på mobilen öppnas där den lämnades utan att laddas om)
function refreshStartList() {
  if (document.hidden || $("start").hidden || Date.now() - gamesFetchedAt < 2000) return;
  loadMyGames();
}
window.addEventListener("pageshow", refreshStartList);
window.addEventListener("focus", refreshStartList);
document.addEventListener("visibilitychange", () => {
  refreshStartList();
  if (document.hidden || !current || busy || $("gameView").hidden) return;
  if (location.hash.toUpperCase() !== "#SPEL-" + current.game.code) return;
  if (isWaiting(current)) openGame(current.game.code, { quiet: true });
});

// info: ett besked (mörk ruta) i stället för ett fel (röd)
function flash(message, info = false, ms = 4000) {
  const box = $("gameMsg");
  box.textContent = message;
  box.classList.toggle("info", info);
  box.hidden = false;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => { box.hidden = true; }, ms);
}

// Skickar ett drag till servern och visar resultatet
async function play(action, data) {
  if (busy || !current) return;
  busy = true;
  try {
    const result = await call(action, { code: current.game.code, ...data });
    // drag ger ingen ny uppspelning; behåll den från början av turen så att den går att se igen
    if (result.game.currentSeat === current.game.currentSeat && result.view.turn === current.view.turn) result.replay ??= current.replay;
    current = result;
    openGame.stamp = stampOf(result);
    gameView.showGame(result, { keepCamera: true });
    schedulePoll(result);
    return true;
  } catch (err) {
    flash(err.message);
    openGame.stamp = null;   // rita om även om inget ändrats, så att en enhet som gått tillbaka står rätt
    openGame(current.game.code, { quiet: true });   // hämta läget från servern igen
  } finally {
    busy = false;
  }
}

async function loadGameView() {
  const m = await loadMatching(() => import("./gameview.js"));   // laddar om sidan om en ny version just lagts upp
  await m.prepareView();
  m.setActions({
    onMove: (unitId, q, r, choice = null) => play("move", { unitId, q, r, ...(choice ? { choice } : {}) }),
    onFoundCity: unitId => play("found_city", { unitId }),
    onRenameCity: (cityId, name) => play("rename_city", { cityId, name }),
    onSetBuild: (cityId, build) => play("set_build", { cityId, build }),
    onSetCapital: cityId => play("set_capital", { cityId }),
    onCancelWork: unitId => play("cancel_work", { unitId }),
    onDisband: unitId => play("disband", { unitId }),
    onImprove: (unitId, resource) => play("improve", { unitId, resource }),
    onSetResearch: tech => play("set_research", { tech }),
    onAttack: (unitId, q, r, shoot = false) => play("attack", { unitId, q, r, ...(shoot ? { shoot } : {}) }),   // shoot: bågskytten på galärens däck
    onChooseCapture: choice => play("choose_capture", { choice }),
    onFortify: unitId => play("fortify", { unitId }),
    onSkip: unitId => play("skip", { unitId }),
    onPillage: unitId => play("pillage", { unitId }),
    onEquip: (unitId, item) => play("equip", { unitId, item }),
    onTrade: (cityId, toId, resource, end = false, count = 1) => play("trade", { cityId, toId, resource, ...(end ? { end } : count > 1 ? { count } : {}) }),
    onTransfer: (unitId, cityId) => play("transfer", { unitId, cityId }),
    onDiplomacy: (other, choice) => play("diplomacy", { other, choice }),
    onRespond: (proposalId, accept) => play("respond", { proposalId, accept }),
    onAnswerCall: (callId, accept) => play("answer_call", { callId, accept }),
    onBuildRoad: (unitId, kind = "wood") => play("build_road", { unitId, ...(kind === "stone" ? { kind } : {}) }),
    onBuildFort: (unitId, kind = "wood") => play("build_fort", { unitId, ...(kind === "stone" ? { kind } : {}) }),
    onBuildHarbor: unitId => play("build_harbor", { unitId }),
    onRevoke: (cityId, claim) => play("revoke", { cityId, claim }),
    onDestroyBridge: unitId => play("destroy_bridge", { unitId }),
    onDestroyFort: unitId => play("destroy_fort", { unitId }),
    onDestroyHarbor: unitId => play("destroy_harbor", { unitId }),
    onHarborShore: (tile, q, r) => play("harbor_shore", { tile, q, r }),
    onExpandBorder: (cityId, q, r) => play("expand_border", { cityId, q, r }),
    // ge upp (Gustafs beslut 2026-12-05): spelaren är ute, sedan startsidan
    // som ett vanligt drag (fel visas); till startsidan först när servern bekräftat att spelaren är ute
    onResign: async () => {
      if (!current?.game?.code) { flash("Spelet är inte laddat – ladda om sidan och försök igen."); return; }
      if (busy) { flash("Vänta tills förra draget är klart och försök igen."); return; }
      await play("resign", {});
      if (current?.view?.eliminated?.includes(current.seat)) location.hash = "";
    },
    // vad spelaren fått visat, till servern (Gustafs önskemål 2026-12-19); misslyckas det visas rutan bara igen på nästa enhet
    onSeen: (code, seen) => call("mark_seen", { code, seen }).catch(err => console.error("mark_seen:", err)),
    // röst om att kicka en spelare (Gustafs önskemål 2026-12-18)
    onVoteKick: (seat, yes) => play("vote_kick", { seat, yes }),
    // vinnaren stänger det avslutade spelet: det raderas, sedan startsidan (Gustafs beslut 2026-12-05)
    onCloseGame: async () => {
      const code = current?.game?.code;
      try { if (code) await call("close_game", { code }); } catch (err) { flash(err.message); }
      location.hash = "";
    },
  });
  return m;
}

// ---- Spelarkonto (Gustafs önskemål 2026-12-09): krävs för att spela ----
// Startsidan visas alltid; inloggningen dyker upp som en ruta först när man skapar eller går med i ett spel, öppnar
// ett spel eller servern säger att ett konto behövs (Gustafs önskemål 2026-12-09). Efter inloggningen görs det man ville.
let account;   // spelarnamnet; null = inte inloggad
let turnTimes = {};   // snittid per drag för varje turtempo: { tempo: { seconds, count } } (turloggen)
let afterLogin = null;
async function checkAccount() {
  try { ({ name: account = null, turnTimes = {} } = await call("account_status")); } catch { account = null; turnTimes = {}; }
}
// Kontorutans läge: "login" (Logga in + Skapa nytt konto) eller "create" (bara Skapa konto; man blir inloggad direkt)
let accountMode = "login";
function setAccountMode(mode) {
  accountMode = mode;
  const create = mode === "create";
  $("accountTitle").textContent = create ? "Skapa konto" : "Spelarkonto";
  $("accountLead").textContent = create
    ? "Välj ett spelarnamn och en kod med fyra siffror. Du loggas in direkt."
    : "Logga in, eller skapa ett konto. Med kontot når du dina spel från alla enheter.";
  $("accountLogin").textContent = create ? "Skapa konto" : "Logga in";
  $("accountCreate").textContent = create ? "Jag har redan ett konto" : "Skapa nytt konto";
  $("accountCreate").className = create ? "link" : "secondary";
  $("accountPin").autocomplete = create ? "new-password" : "current-password";
  $("accountError").hidden = true;
}
function showLogin(then) {
  afterLogin = then;
  setAccountMode("login");
  $("accountError").hidden = true;
  $("accountView").hidden = false;
  requestAnimationFrame(() => $("accountName").focus());
}
function requireAccount(fn) {
  if (account) fn(); else showLogin(fn);
}
$("accountCancel").addEventListener("click", () => {
  $("accountView").hidden = true;
  afterLogin = null;
  if (location.hash.slice(1) !== "") location.hash = "";   // ett spel som krävde inloggning: tillbaka till startsidan
});
setNeedLogin(() => { account = null; showAccountLine(); showLogin(() => route()); });
function showAccountLine() {
  $("accountShown").textContent = account ?? "";
  $("accountIn").hidden = !account;
  $("accountOut").hidden = !!account;
}
$("accountLoginLink").addEventListener("click", () => showLogin(() => loadMyGames()));
async function accountSubmit(action) {
  const name = $("accountName").value.trim(), pin = $("accountPin").value.trim();
  $("accountError").hidden = true;
  if (!name || !/^\d{4}$/.test(pin)) {
    $("accountError").textContent = "Skriv ditt spelarnamn och en kod med fyra siffror.";
    $("accountError").hidden = false;
    return;
  }
  $("accountLogin").disabled = $("accountCreate").disabled = true;
  try {
    account = (await call(action, { name, pin })).name;
    $("accountPin").value = "";
    $("accountView").hidden = true;
    turnTimes = {};
    showAccountLine();
    checkAccount().then(showAccountLine);   // hämtar kontots snittid per drag (för varningen om speltempo)
    const then = afterLogin ?? (() => route());
    afterLogin = null;
    then();
    if (!$("start").hidden) loadMyGames();
  } catch (err) {
    $("accountError").textContent = err.message;
    $("accountError").hidden = false;
  } finally {
    $("accountLogin").disabled = $("accountCreate").disabled = false;
  }
}
$("accountForm").addEventListener("submit", e => { e.preventDefault(); accountSubmit(accountMode === "create" ? "account_create" : "account_login"); });
$("accountCreate").addEventListener("click", () => {
  setAccountMode(accountMode === "create" ? "login" : "create");
  $("accountName").focus();
});
$("accountLogout").addEventListener("click", async () => {
  try { await call("account_logout"); } catch (err) { flash(err.message); return; }
  account = null;
  showAccountLine();
  location.hash = "";
  route();
});

function route() {
  const page = location.hash.slice(1);
  // ett spel eller nytt spel utan spelarkonto: startsidan med inloggningen ovanpå; därefter dit man skulle
  if (!account && page !== "") {
    for (const id of ["newGameView", "gameView"]) $(id).hidden = true;
    $("start").hidden = false;
    clearTimeout(pollTimer);
    showLogin(() => route());
    return;
  }
  const code = page.startsWith("spel-") ? page.slice(5).toUpperCase() : null;
  $("start").hidden = page !== "";
  $("newGameView").hidden = page !== "nytt-spel";
  $("gameView").hidden = !code;
  if (!$("start").hidden) loadMyGames();
  if (code) openGame(code); else clearTimeout(pollTimer);
}

// kugghjulet i spelvyn öppnar inställningarna (Gustafs önskemål 2026-12-09)
document.querySelector("#gameView .back")?.addEventListener("click", e => {
  if (gameView?.openSettings()) e.preventDefault();
});
$("newGame").addEventListener("click", () => requireAccount(() => { location.hash = "nytt-spel"; }));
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
$("endTurn").addEventListener("click", () => {
  if (busy) return;
  if (gameView?.mustExpand()) return;   // en boning måste först välja en gränsruta
  if (gameView?.endTurnTodo()) return;   // inställningen "när allt som kan göras har gåtts igenom"
  $("endTurn").classList.add("busy");   // timglaset vänder sig tills servern svarat
  play("end_turn", {});
});
$("joinForm").addEventListener("submit", e => { e.preventDefault(); requireAccount(joinWithCode); });
async function joinWithCode() {
  const code = $("joinCode").value.trim().toUpperCase();
  if (!code) return;
  $("joinBtn").disabled = true;
  $("joinError").hidden = true;
  try {
    // först spelet, så att man kan varnas om ens snitt inte passar speltempot
    const data = await call("get_game", { code });
    if (data.notPlayer) {
      if (!(await confirmTempo(data.game))) return;
      await call("join_game", { code });
    }
    location.hash = "spel-" + code;
  } catch (err) {
    $("joinError").textContent = err.message;
    $("joinError").hidden = false;
  } finally {
    $("joinBtn").disabled = false;
  }
}
addEventListener("hashchange", route);
drawStartArt($("startArt"));

// Safari på iPhone zoomar in hela sidan vid dubbeltryck och nypning, trots user-scalable=no.
// Spelet har sin egen kamera, så sidan ska aldrig zoomas.
for (const type of ["gesturestart", "gesturechange", "dblclick"]) document.addEventListener(type, e => e.preventDefault(), { passive: false });
checkAccount().then(() => { showAccountLine(); route(); if (account) refreshSubscription(); });

// notiser slås på och av under kugghjulet i ett spel och gäller alla spel (Gustafs önskemål 2026-12-09; inte på startsidan)
// service workern ser till att spelets filer alltid är senaste versionen (sw.js); den behövs inte bara för notiser
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {});   // notis när det blir ens tur, syns alltid (Gustafs önskemål 2026-12-08)

// ny version när man växlar tillbaka till spelet (update.js); inte medan något skrivs, sparas, spelas upp eller väntar på svar
startUpdateCheck(() => !busy && location.hash !== "#nytt-spel" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
  && (gameView?.canReload?.() ?? true) && ![...document.querySelectorAll("[role=dialog], [role=alertdialog]")].some(x => x.offsetParent !== null || x.getClientRects().length));

// Fel som ingen fångat visas i en liten ruta nertill (på telefonen syns ingen konsol; felsökning, Gustafs önskemål 2026-12-08)
function showError(text) {
  let box = $("errorBox");
  if (!box) {
    box = Object.assign(document.createElement("div"), { id: "errorBox", role: "alert" });
    box.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;padding:8px 10px;border-radius:8px;"
      + "background:#7a1f1f;color:#fff;font:12px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;max-height:40vh;overflow:auto";
    box.addEventListener("click", () => box.remove());
    document.body.append(box);
  }
  box.textContent = (box.textContent ? box.textContent + "\n" : "") + text;
}
addEventListener("error", e => showError(`Fel: ${e.message} (${String(e.filename).split("/").pop()}:${e.lineno})`));
addEventListener("unhandledrejection", e => showError(`Fel: ${e.reason?.message ?? e.reason}${e.reason?.stack ? "\n" + String(e.reason.stack).split("\n").slice(0, 3).join("\n") : ""}`));
