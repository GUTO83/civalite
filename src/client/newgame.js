// Nytt spel: den som skapar spelet väljer världens form, storlek, antal spelare, hastighet och speltempo.
// Själva kartan skapas först när partiet startar och visas inte här (som i Civilization).
import { MAP_SHAPES, MAP_SIZES, PLAYER_COUNTS, shapeFits } from "../shared/mapgen.js";
import { GAME_SPEEDS, DEFAULT_SPEED } from "../shared/game.js";
import { GAME_TEMPOS, DEFAULT_TEMPO } from "../shared/players.js";

const SHAPE_TEXT = {
  pangea: ["Pangea", "En enda stor kontinent"],
  continents: ["Kontinenter", "Två kontinenter, på stor karta ibland tre, med spelarna jämnt fördelade · ibland går det att ta sig över längs kusten, ibland krävs galär"],
};
const SIZE_TEXT = { small: "Liten", medium: "Mellan", large: "Stor" };

const $ = id => document.getElementById(id);

// Valen som skickas med när spelet skapas
export const settings = { shape: "pangea", size: "medium", players: 2, speed: DEFAULT_SPEED, tempo: DEFAULT_TEMPO };

function notes() {
  $("shapeText").textContent = SHAPE_TEXT[settings.shape]?.[1] ?? "";
  const { width, height } = MAP_SIZES[settings.size];
  $("sizeText").textContent = `${width} × ${height} rutor, runt jorden öster–väster`;
  $("playersText").textContent = `${settings.players} spelare turas om · kartan rymmer högst ${MAP_SIZES[settings.size].maxPlayers}`;
  const later = Object.values(GAME_SPEEDS).filter(s => !s.available).map(s => s.name.toLowerCase());
  $("speedText").textContent = `Produktion och forskning går i takt ×${String(GAME_SPEEDS[settings.speed].factor).replace(".", ",")}`
    + (later.length ? ` · ${later.join(" och ")} kommer senare` : "");
  $("tempoText").textContent = GAME_TEMPOS[settings.tempo].desc;
}

// Knappar byggs från listorna i den delade koden, så att nya val dyker upp av sig själva
// available: om ett val går att välja än (annars visas det, men går inte att trycka på)
function buildChoices(el, options, label, field, available = () => true) {
  el.innerHTML = "";
  for (const opt of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label(opt);
    if (!available(opt)) { b.disabled = true; b.title = field === "players" || field === "shape" ? "Välj en större karta" : "Kommer senare"; }
    const select = on => { b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); };
    select(settings[field] === opt);
    b.addEventListener("click", () => {
      settings[field] = opt;
      if (field === "size") { syncShapes(); syncPlayers(); }
      for (const x of el.children) x.dispatchEvent(new CustomEvent("sync"));
      notes();
    });
    b.addEventListener("sync", () => select(settings[field] === opt));
    el.appendChild(b);
  }
}

// Världens form: Kontinenter finns inte på liten karta (Gustafs beslut 2026-12-20); väljs liten blir det Pangea
function syncShapes() {
  if (!shapeFits(settings.shape, settings.size)) settings.shape = "pangea";
  buildChoices($("shapes"), Object.keys(MAP_SHAPES), s => SHAPE_TEXT[s]?.[0] ?? s, "shape", s => shapeFits(s, settings.size));
}
syncShapes();
buildChoices($("sizes"), Object.keys(MAP_SIZES), s => SIZE_TEXT[s] ?? s, "size");
// Antal spelare: bara så många som kartstorleken rymmer går att välja (liten 2, mellan 4, stor 6)
const maxPlayers = () => MAP_SIZES[settings.size].maxPlayers;
function syncPlayers() {
  settings.players = Math.min(settings.players, maxPlayers());
  buildChoices($("players"), PLAYER_COUNTS, n => String(n), "players", n => n <= maxPlayers());
}
syncPlayers();
buildChoices($("speeds"), Object.keys(GAME_SPEEDS), s => GAME_SPEEDS[s].name, "speed", s => GAME_SPEEDS[s].available);
buildChoices($("tempos"), Object.keys(GAME_TEMPOS), t => GAME_TEMPOS[t].name, "tempo");
notes();
