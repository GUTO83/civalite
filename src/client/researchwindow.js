// Forskningsfönstret (knappen uppe till vänster): vad spelaren forskar på och hur långt det
// kommit, och valen (teknologier spelaren kan forska på nu).
// Ritas om från grunden varje gång; gameview.js håller reda på om det är öppet.
import { TECHS, availableTechs, techName } from "../shared/techs.js";
import { RESOURCES } from "../shared/resources.js";
import { researchTurnsLeft, UNIT_TYPES, BUILDABLE } from "../shared/game.js";

const num = n => String(n).replace(".", ",");
function el(tag, cls = "", text = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
// Vad en teknologi låser upp: "Vilt", "Sten och flinta" eller vad den låter spelaren göra
// ("Arbetare kan bygga vägar", effect i techs.js)
function unlocksText(tech) {
  const names = [...Object.keys(RESOURCES).filter(r => RESOURCES[r].revealedBy === tech).map(r => RESOURCES[r].name),
    ...(TECHS[tech]?.effect ? [TECHS[tech].effect] : []),
    ...BUILDABLE.filter(u => UNIT_TYPES[u].requires === tech).map(u => UNIT_TYPES[u].name.toLowerCase())];
  return names.length ? names.map((n, i) => (i ? n.toLowerCase() : n[0].toUpperCase() + n.slice(1))).join(" och ") : "";
}
const whenText = n => (n == null ? "ingen forskning" : n === 1 ? "klar när du avslutar turen" : `klar om ${n} rundor`);

/**
 * @param {HTMLElement} root
 * @param {object} o  { research: { tech, points }, techs, perRound, myTurn, onChoose(tech), onClose }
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
  body.append(rate, el("div", "cw-hint", perRound > 0 ? "Summan av dina boningars storlek. Större och fler boningar forskar snabbare."
    : "Anlägg en boning för att börja forska. Varje boning forskar lika mycket som sin storlek."));

  // Pågående forskning
  const now = el("div", "cw-now");
  if (research.tech && TECHS[research.tech]) {
    const cost = TECHS[research.tech].cost;
    const top = el("div", "cw-row");
    top.append(el("b", "", `Forskar på ${techName(research.tech).toLowerCase()}`), el("span", "cw-muted", whenText(researchTurnsLeft(research, research.tech, perRound))));
    const bar = el("div", "cw-bar research");
    const fill = el("i");
    fill.style.width = `${Math.min(100, (research.points / cost) * 100)}%`;
    bar.append(fill);
    const nums = el("div", "cw-row cw-muted");
    nums.append(el("span", "", `${num(Math.min(research.points, cost))} av ${cost}`), el("span", "", unlocksText(research.tech) ? `Låser upp: ${unlocksText(research.tech)}` : ""));
    now.append(top, bar, nums);
  } else {
    now.append(el("b", "", "Forskar inte på något"), el("div", "cw-muted", `${num(research.points ?? 0)} forskning sparad till nästa teknologi`));
  }
  body.append(now);

  // Valen
  const options = availableTechs(techs);
  if (options.length) {
    body.append(el("div", "cw-sub", "Välj vad du ska forska på"));
    const list = el("div", "cw-choices");
    for (const t of options) {
      const row = el("button", "cw-choice" + (research.tech === t ? " on" : ""));
      row.type = "button";
      row.disabled = !myTurn;
      const name = el("span", "cw-name");
      name.append(el("span", "", techName(t)));
      if (unlocksText(t)) name.append(el("small", "", `Låser upp: ${unlocksText(t)}`));
      const meta = el("span", "cw-meta");
      meta.append(el("span", "", `${TECHS[t].cost}`), el("span", "cw-muted", research.tech === t ? "forskar nu" : whenText(researchTurnsLeft({ points: research.points ?? 0 }, t, perRound))));
      row.append(name, meta);
      row.addEventListener("click", () => { if (research.tech !== t) o.onChoose(t); });
      list.append(row);
    }
    body.append(list);
    if (!myTurn) body.append(el("div", "cw-hint", "Du kan välja vad du ska forska på när det är din tur."));
  } else {
    body.append(el("div", "cw-hint", "Det finns inget mer att forska på just nu."));
  }

  box.append(head, body);
  root.replaceChildren(box);
  root.hidden = false;
}
