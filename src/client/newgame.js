// Nytt spel: den som skapar spelet väljer världens form, storlek och antal spelare.
// Själva kartan skapas först när partiet startar och visas inte här (som i Civilization).
import { MAP_SHAPES, MAP_SIZES, PLAYER_COUNTS } from "../shared/mapgen.js";

const SHAPE_TEXT = { pangea: ["Pangea", "En enda stor kontinent"] };
const SIZE_TEXT = { small: "Liten", medium: "Mellan", large: "Stor" };

const $ = id => document.getElementById(id);

// Valen som skickas med när spelet skapas
export const settings = { shape: "pangea", size: "medium", players: 2 };

function notes() {
  $("shapeText").textContent = SHAPE_TEXT[settings.shape]?.[1] ?? "";
  const { width, height } = MAP_SIZES[settings.size];
  $("sizeText").textContent = `${width} × ${height} rutor, runt jorden öster–väster`;
  $("playersText").textContent = `${settings.players} spelare turas om`;
}

// Knappar byggs från listorna i den delade koden, så att nya val dyker upp av sig själva
function buildChoices(el, options, label, field) {
  el.innerHTML = "";
  for (const opt of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label(opt);
    const select = on => { b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); };
    select(settings[field] === opt);
    b.addEventListener("click", () => {
      settings[field] = opt;
      for (const x of el.children) x.dispatchEvent(new CustomEvent("sync"));
      notes();
    });
    b.addEventListener("sync", () => select(settings[field] === opt));
    el.appendChild(b);
  }
}

buildChoices($("shapes"), Object.keys(MAP_SHAPES), s => SHAPE_TEXT[s]?.[0] ?? s, "shape");
buildChoices($("sizes"), Object.keys(MAP_SIZES), s => SIZE_TEXT[s] ?? s, "size");
buildChoices($("players"), PLAYER_COUNTS, n => String(n), "players");
notes();
