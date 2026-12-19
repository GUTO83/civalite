// Forskningsfönstret (knappen uppe till vänster): vad spelaren forskar på och hur långt det
// kommit, och valen (teknologier spelaren kan forska på nu).
// Ritas om från grunden varje gång; gameview.js håller reda på om det är öppet.
import { TECHS, ERAS, availableTechs, techName, eraProgress, techRequires, techCost, eraAllowed, playerEra, ERA_GATE, ERA_GATE_RULES } from "../shared/techs.js";
import { RESOURCES } from "../shared/resources.js";
import { researchTurnsLeft, UNIT_TYPES, BUILDABLE, BUILDINGS, BUILDING_LIST, buildRequires } from "../shared/game.js";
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
export function unlocksText(tech, rules = 1) {   // rules: spelets regelversion (byggnadernas krav från version 25)
  const effect = TECHS[tech]?.effect ?? "";
  const names = [...Object.keys(RESOURCES).filter(r => RESOURCES[r].revealedBy === tech).map(r => RESOURCES[r].name),
    ...(effect ? [effect] : []),
    ...BUILDABLE.filter(u => buildRequires(u, { rulesVersion: rules }) === tech).map(u => UNIT_TYPES[u].name.toLowerCase()).filter(n => !effect.includes(n)),
    // byggnader (regelversion 25)
    ...BUILDING_LIST.filter(b => buildRequires(b, { rulesVersion: rules }) === tech).map(b => BUILDINGS[b].name.toLowerCase())];
  return names.length ? names.map((n, i) => (i ? n.toLowerCase() : n[0].toUpperCase() + n.slice(1))).join(" och ") : "";
}
const watch = n => watchIcon(n, "ingen forskning");

// Teknologiträdet (Gustafs önskemål 2026-12-13): kolumner efter hur många steg in i trädet teknologin ligger, en linje
// från varje krav. Klar (grön), forskar (guld), går att välja nu (ljus) eller låst (dov). Bara teknologier som finns i spelet.
// Erorna (Gustafs plan 2026-12-14) står bredvid varandra, var och en med namn och hur många av dess teknologier man har
// (och hur många som krävs för nästa era, 80 %); kolumnerna räknas inom eran.
let treeOpen = false;
const NODE_W = 150, NODE_H = 56, GAP_X = 42, GAP_Y = 12, ERA_GAP = 70, HEAD_H = 46;
function techTree(o) {
  const rules = o.rulesVersion ?? 1;
  const all = Object.keys(TECHS).filter(t => TECHS[t].available !== false && (TECHS[t].fromRules ?? 1) <= rules);
  // teknologier i en senare era än ens egen syns inte (regelversion 30; Gustafs önskemål 2026-12-15), utom nästa era, som
  // syns låst så att man ser vad som väntar (Gustafs önskemål 2026-12-16: synliggör antiken)
  const ix = e => Object.keys(ERAS).indexOf(e);
  const nextEra = ix(playerEra(o.techs, rules)) + 1;
  const list = all.filter(t => o.techs.includes(t) || eraAllowed(t, o.techs, rules) || ix(TECHS[t].era) <= nextEra);
  const eras = Object.keys(ERAS).filter(e => list.some(t => TECHS[t].era === e));
  const laterEra = e => all.some(t => Object.keys(ERAS).indexOf(TECHS[t].era) > Object.keys(ERAS).indexOf(e));
  // låst av eran: inträdesteknologin kräver en andel av eran före (regelversion 36), de andra själva eran
  const eraLockText = t => {
    const prev = Object.keys(ERAS)[ix(TECHS[t].era) - 1];
    if (rules >= ERA_GATE_RULES && ERA_GATE[TECHS[t].era] === t && prev) {
      const p = eraProgress(o.techs, rules)[prev];
      return `Kräver ${p.needed} av ${ERAS[prev].name.toLowerCase()}`;
    }
    return `Kräver ${ERAS[TECHS[t].era].name.toLowerCase()}`;
  };
  // djup inom eran: krav från tidigare eror räknas inte
  const depth = {};
  const d = t => depth[t] ?? (depth[t] = Math.max(0, ...techRequires(t, rules).filter(r => list.includes(r) && TECHS[r].era === TECHS[t].era).map(r => d(r) + 1)));
  list.forEach(d);
  const cols = [];   // alla kolumner i ordning, era för era
  const eraStart = {};   // eran -> första kolumnen
  for (const e of eras) {
    eraStart[e] = cols.length;
    const own = list.filter(t => TECHS[t].era === e);
    const n = Math.max(...own.map(t => depth[t])) + 1;
    for (let c = 0; c < n; c++) cols.push(own.filter(t => depth[t] === c));
  }
  const colOf = t => eraStart[TECHS[t].era] + depth[t];
  // i varje kolumn i samma ordning som kraven, så att linjerna korsar varandra så lite som möjligt
  const row = {};
  cols.forEach(col => {
    col.sort((a, b) => Math.min(...techRequires(a, rules).map(r => row[r] ?? 0)) - Math.min(...techRequires(b, rules).map(r => row[r] ?? 0)));
    col.forEach((t, k) => { row[t] = k; });
  });
  const rowsMax = Math.max(...cols.map(c => c.length));
  const eraIndex = c => eras.filter(e => eraStart[e] <= c).length - 1;   // hur många eragränser före kolumnen
  const colX = c => c * (NODE_W + GAP_X) + eraIndex(c) * ERA_GAP;
  const W = colX(cols.length - 1) + NODE_W, H = HEAD_H + rowsMax * NODE_H + (rowsMax - 1) * GAP_Y;
  const pos = t => ({ x: colX(colOf(t)), y: HEAD_H + row[t] * (NODE_H + GAP_Y) + (rowsMax - cols[colOf(t)].length) * (NODE_H + GAP_Y) / 2 });
  const wrap = el("div", "tt-wrap");
  const area = el("div", "tt-area");
  area.style.width = `${W}px`; area.style.height = `${H}px`;
  // erornas rubriker och bakgrund
  const progress = eraProgress(o.techs, rules);
  eras.forEach((e, k) => {
    const x0 = colX(eraStart[e]) - 12, last = k + 1 < eras.length ? eraStart[eras[k + 1]] - 1 : cols.length - 1;
    const band = el("div", "tt-era");
    band.style.left = `${x0}px`; band.style.width = `${colX(last) + NODE_W + 12 - x0}px`; band.style.height = `${H + 8}px`;
    const p = progress[e];
    // regelversion 36: "· 11 för Bronssmide" – nästa era börjar med sin inträdesteknologi
    const gate = rules >= ERA_GATE_RULES ? ERA_GATE[Object.keys(ERAS)[Object.keys(ERAS).indexOf(e) + 1]] : null;
    band.append(el("b", "", ERAS[e].name), el("small", "", `${p.have} av ${p.total}` + (laterEra(e) ? ` · ${p.needed} för ${gate ? techName(gate) : "nästa era"}` : "")));
    area.append(band);
  });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "tt-lines"); svg.setAttribute("width", W); svg.setAttribute("height", H);
  const options = new Set(availableTechs(o.techs, o.rulesVersion ?? 1));   // kraven uppfyllda
  const offered = new Set(o.options ?? availableTechs(o.techs, o.rulesVersion ?? 1));   // de som går att välja just nu
  for (const t of list) for (const r of techRequires(t, rules)) {
    if (!list.includes(r) || TECHS[r].era !== TECHS[t].era) continue;   // krav från en tidigare era: ingen linje genom trädet
    const a = pos(r), b = pos(t), x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2, mx = (x1 + x2) / 2;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`);
    path.setAttribute("class", o.techs.includes(r) ? "done" : "");
    svg.append(path);
  }
  area.append(svg);
  for (const t of list) {
    const known = o.techs.includes(t), now = o.research.tech === t, open = !known && options.has(t);
    // regelversion 30: i en senare era än ens egen (kraven kan vara uppfyllda) – säg vilken era som krävs
    const eraLocked = !known && !now && !eraAllowed(t, o.techs, rules);
    // klick = börja forska på den (Gustafs önskemål 2026-12-13), bara bland valen just nu och på ens tur
    const pick = open && !now && offered.has(t) && o.myTurn;
    const node = el(pick ? "button" : "div", "tt-node" + (known ? " known" : now ? " now" : open ? " open" : " locked") + (pick ? " pick" : "") + (open && !now && !offered.has(t) ? " later" : ""));
    if (pick) { node.type = "button"; node.addEventListener("click", () => { treeOpen = false; o.onChoose(t); }); }
    const p = pos(t);
    node.style.left = `${p.x}px`; node.style.top = `${p.y}px`; node.style.width = `${NODE_W}px`; node.style.height = `${NODE_H}px`;
    const ic = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ic.setAttribute("viewBox", "0 0 24 24"); ic.setAttribute("class", "tt-icon"); ic.innerHTML = TECHS[t].icon ?? "";
    const txt = el("div", "tt-text");
    txt.append(el("b", "", techName(t)), el("small", "", known ? "Klar" : now ? "Forskar nu"
      : open && !offered.has(t) ? "Inte bland valen nu" : eraLocked ? eraLockText(t) : `${techCost(t, rules)} forskning`));   // äldre server: 3 slumpade
    node.append(ic, txt);
    node.title = unlocksText(t, rules) || techName(t);
    area.append(node);
  }
  wrap.append(area);
  return wrap;
}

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
  close.addEventListener("click", () => { treeOpen = false; o.onClose(); });
  head.append(title, close);

  const body = el("div", "cw-body");
  // knapp mellan valen och trädet
  const toggle = el("button", treeOpen ? "cw-link tt-toggle" : "tt-open", treeOpen ? "← Tillbaka till valen" : "Visa teknologiträdet");
  toggle.type = "button";
  toggle.addEventListener("click", () => { treeOpen = !treeOpen; renderResearchWindow(root, o); });
  if (treeOpen) {
    box.classList.add("tt-box");
    body.append(toggle, techTree(o), el("div", "cw-hint", o.myTurn ? "Tryck på en ljus teknologi för att forska på den. Grön: klar. Guld: forskar nu. Dov: kräver något först."
      : "Grön: klar. Guld: forskar nu. Ljus: kan väljas. Dov: kräver något först. Du väljer när det är din tur."));
    box.append(head, body);
    root.replaceChildren(box);
    root.hidden = false;
    return;
  }
  const rate = el("div", "cw-row");
  rate.append(el("span", "", "Forskning per runda"), el("b", "", `+${num(perRound)}${o.bureaucracy ? ` (byråkrati −${num(o.bureaucracy)})` : ""}`));
  body.append(rate);

  // Pågående forskning
  const now = el("div", "cw-now");
  if (research.tech && TECHS[research.tech]) {
    const cost = techCost(research.tech, o.rulesVersion ?? 1);
    const top = el("div", "cw-row");
    top.append(el("b", "", `Forskar på ${techName(research.tech).toLowerCase()}`), watch(researchTurnsLeft(research, research.tech, perRound, o.rulesVersion ?? 1)));
    const bar = el("div", "cw-bar research");
    const fill = el("i");
    fill.style.width = `${Math.min(100, (research.points / cost) * 100)}%`;
    bar.append(fill);
    const nums = el("div", "cw-row cw-muted");
    nums.append(el("span", "", `${num(Math.min(research.points, cost))} av ${cost}`), el("span", "", unlocksText(research.tech, o.rulesVersion ?? 1)));
    now.append(top, bar, nums);
  } else {
    now.append(el("b", "", "Forskar inte på något"));
    if (research.points > 0) now.append(el("div", "cw-muted", `${num(research.points)} sparad`));
  }
  body.append(now);

  // Valen
  // de slumpade valen från servern (Gustafs beslut 2026-12-04); äldre vy: alla man kan forska på
  const options = o.options ?? availableTechs(techs, o.rulesVersion ?? 1);
  if (options.length) {
    body.append(toggle, el("div", "cw-sub", "Välj forskning"));   // knappen direkt över valen (Gustafs önskemål 2026-12-13)
    const list = el("div", "cw-choices");
    for (const t of options) {
      const row = el("button", "cw-choice" + (research.tech === t ? " on" : ""));
      row.type = "button";
      row.disabled = !myTurn;
      const name = el("span", "cw-name");
      name.append(el("span", "", techName(t)));
      if (unlocksText(t, o.rulesVersion ?? 1)) name.append(el("small", "", unlocksText(t, o.rulesVersion ?? 1)));
      const left = research.tech === t ? researchTurnsLeft(research, t, perRound, o.rulesVersion ?? 1) : researchTurnsLeft({ points: research.points ?? 0 }, t, perRound, o.rulesVersion ?? 1);
      row.append(name, watch(left));
      row.addEventListener("click", () => { if (research.tech !== t) o.onChoose(t); });
      list.append(row);
    }
    body.append(list);
    if (!myTurn) body.append(el("div", "cw-hint", "Du väljer när det är din tur."));
    // regelversion 10: som produktionen (Gustafs önskemål 2026-12-11)
    if ((o.rulesVersion ?? 1) >= 10) body.append(el("div", "cw-hint", "Byter du forskning går poängen förlorade, och när något är klart börjar forskningen om från 0."));
  } else {
    body.append(toggle, el("div", "cw-hint", "Det finns inget mer att forska på just nu."));
  }

  box.append(head, body);
  root.replaceChildren(box);
  root.hidden = false;
}
