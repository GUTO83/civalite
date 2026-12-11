// Forskningsfönstret (knappen uppe till vänster): vad spelaren forskar på och hur långt det
// kommit, och valen (teknologier spelaren kan forska på nu).
// Ritas om från grunden varje gång; gameview.js håller reda på om det är öppet.
import { TECHS, availableTechs, techName } from "../shared/techs.js";
import { RESOURCES } from "../shared/resources.js";
import { researchTurnsLeft, UNIT_TYPES, BUILDABLE } from "../shared/game.js";
import { watch as watchIcon } from "./watch.js";

const num = n => String(n).replace(".", ",");
function el(tag, cls = "", text = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
// Vad en teknologi låser upp, kort: "Vilt och bågskytt", "Flinta och flintyxa till krigare"
// (resurser, effect i techs.js och enheter som inte redan nämns i effect)
export function unlocksText(tech) {
  const effect = TECHS[tech]?.effect ?? "";
  const names = [...Object.keys(RESOURCES).filter(r => RESOURCES[r].revealedBy === tech).map(r => RESOURCES[r].name),
    ...(effect ? [effect] : []),
    ...BUILDABLE.filter(u => UNIT_TYPES[u].requires === tech).map(u => UNIT_TYPES[u].name.toLowerCase()).filter(n => !effect.includes(n))];
  return names.length ? names.map((n, i) => (i ? n.toLowerCase() : n[0].toUpperCase() + n.slice(1))).join(" och ") : "";
}
const watch = n => watchIcon(n, "ingen forskning");

/**
 * @param {HTMLElement} root
 * @param {object} o  { research: { tech, points }, techs, options (de slumpade valen), perRound, myTurn, onChoose(tech), onClose }
 */
export function renderResearchWindow(root, o) {
  const { research, techs, perRound, myTurn } = o;
  const box = el("div", "cw-box");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Forskning");

  const head = el("div", "cw-head");
  const title = el("div", "cw-title");
  title.append(el("h2", "", "Forskning"));
  const close = el("button", "cw-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Stäng");
  close.addEventListener("click", o.onClose);
  head.append(title, close);

  const body = el("div", "cw-body");
  const rate = el("div", "cw-row");
  rate.append(el("span", "", "Forskning per runda"), el("b", "", `+${num(perRound)}`));
  body.append(rate);

  // Pågående forskning
  const now = el("div", "cw-now");
  if (research.tech && TECHS[research.tech]) {
    const cost = TECHS[research.tech].cost;
    const top = el("div", "cw-row");
    top.append(el("b", "", `Forskar på ${techName(research.tech).toLowerCase()}`), watch(researchTurnsLeft(research, research.tech, perRound)));
    const bar = el("div", "cw-bar research");
    const fill = el("i");
    fill.style.width = `${Math.min(100, (research.points / cost) * 100)}%`;
    bar.append(fill);
    const nums = el("div", "cw-row cw-muted");
    nums.append(el("span", "", `${num(Math.min(research.points, cost))} av ${cost}`), el("span", "", unlocksText(research.tech)));
    now.append(top, bar, nums);
  } else {
    now.append(el("b", "", "Forskar inte på något"));
    if (research.points > 0) now.append(el("div", "cw-muted", `${num(research.points)} sparad`));
  }
  body.append(now);

  // Valen
  // de slumpade valen från servern (Gustafs beslut 2026-12-04); äldre vy: alla man kan forska på
  const options = o.options ?? availableTechs(techs);
  if (options.length) {
    body.append(el("div", "cw-sub", "Välj forskning"));
    const list = el("div", "cw-choices");
    for (const t of options) {
      const row = el("button", "cw-choice" + (research.tech === t ? " on" : ""));
      row.type = "button";
      row.disabled = !myTurn;
      const name = el("span", "cw-name");
      name.append(el("span", "", techName(t)));
      if (unlocksText(t)) name.append(el("small", "", unlocksText(t)));
      const left = research.tech === t ? researchTurnsLeft(research, t, perRound) : researchTurnsLeft({ points: research.points ?? 0 }, t, perRound);
      row.append(name, watch(left));
      row.addEventListener("click", () => { if (research.tech !== t) o.onChoose(t); });
      list.append(row);
    }
    body.append(list);
    if (!myTurn) body.append(el("div", "cw-hint", "Du väljer när det är din tur."));
    // regelversion 10: som produktionen (Gustafs önskemål 2026-12-11)
    if ((o.rulesVersion ?? 1) >= 10) body.append(el("div", "cw-hint", "Byter du forskning går poängen förlorade, och när något är klart börjar forskningen om från 0."));
  } else {
    body.append(el("div", "cw-hint", "Det finns inget mer att forska på just nu."));
  }

  box.append(head, body);
  root.replaceChildren(box);
  root.hidden = false;
}
