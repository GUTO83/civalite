// En boning heter "stad" när dess ägare är i tidiga antiken eller senare, för alla som läser (Gustafs beslut 2026-12-19). Koden,
// reglerna och alla texter skriver boning. Texter om spelarens egna boningar (och boningar i allmänhet) byts av sig själva när de
// hamnar på sidan, efter spelarens egen era (useCityWords). Texter om en annan spelares boning går genom placeText(text, ägare).
const FORMS = { "": "stad", s: "stads", en: "staden", ens: "stadens", ar: "städer", ars: "städers", arna: "städerna", arnas: "städernas" };
const WORD = /(?<![a-zåäö])(hem|moder)?boning(arnas|arna|ars|ar|ens|en|s)?(?![a-zåäö])/gi;
// Projekten får nya namn från samma era (Gustafs önskemål 2026-12-22). Koden och reglerna skriver de gamla.
const PROJECT_WORDS = { "samla mat": "odla mat", "byäldste tänker": "de vise filosoferar" };
const PROJECT = new RegExp(Object.keys(PROJECT_WORDS).join("|"), "gi");
const SWAPPABLE = /boning|samla mat|byäldste tänker/i;
const capital = (from, to) => (from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to);

// names: namn som spelarna själva valt och som ska stå orörda
export function cityWords(text, names = []) {
  const swap = s => s.replace(WORD, (all, pre = "", end = "") => {
    const word = pre.toLowerCase() + FORMS[end.toLowerCase()];
    return capital(all, word);
  }).replace(PROJECT, all => capital(all, PROJECT_WORDS[all.toLowerCase()]));
  const keep = names.filter(n => n && /boning/i.test(n) && text.includes(n)).sort((a, b) => b.length - a.length);
  if (!keep.length) return swap(text);
  const parts = new RegExp(`(${keep.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`);
  return text.split(parts).map((p, i) => (i % 2 ? p : swap(p))).join("");
}

const ATTRS = ["title", "aria-label", "placeholder"];
let on = false, names = [], eras = [], observer = null;
const isTown = seat => !!eras[seat] && eras[seat] !== "stone";
function fixText(n) {
  if (!SWAPPABLE.test(n.data) || /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode?.nodeName ?? "")) return;
  const s = cityWords(n.data, names);
  if (s !== n.data) n.data = s;
}
function fixAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && SWAPPABLE.test(v)) { const s = cityWords(v, names); if (s !== v) el.setAttribute(a, s); }
  }
}
function fix(node) {
  if (node.nodeType === 3) return fixText(node);
  if (node.nodeType !== 1) return;
  fixAttrs(node);
  node.childNodes.forEach(fix);
}

// Text om en viss spelares boning, med ordet för ägarens era. Ett ordfogartecken (osynligt) i "boning" hindrar bytet efter
// läsarens egen era när ägaren är kvar i stenåldern.
export function placeText(text, owner) {
  if (owner == null) return text;
  return isTown(owner) ? cityWords(text, names) : text.replace(/boning/gi, w => w.slice(0, 2) + "\u2060" + w.slice(2));
}

// Varje spelares era (vyns eras) och spelarens plats; slår på eller av bytet på hela sidan. Ändringarna rättas innan
// webbläsaren hinner rita dem.
export function useCityWords(allEras, seat, keepNames = []) {
  names = keepNames;
  eras = allEras ?? [];
  const active = isTown(seat);
  if (active === on) return;
  on = active;
  if (!on) { observer.disconnect(); return; }
  observer ??= new MutationObserver(list => {
    for (const m of list) {
      if (m.type === "childList") m.addedNodes.forEach(fix);
      else if (m.type === "characterData") fixText(m.target);
      else fixAttrs(m.target);
    }
  });
  fix(document.body);
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
