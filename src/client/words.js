// "Boning" heter "stad" för spelaren från och med tidiga antiken (Gustafs beslut 2026-12-19). Koden, reglerna och alla texter
// skriver boning; ordet byts här, när texten hamnar på sidan. Skriv därför nya texter med "boning" som vanligt.
const FORMS = { "": "stad", s: "stads", en: "staden", ens: "stadens", ar: "städer", ars: "städers", arna: "städerna", arnas: "städernas" };
const WORD = /(?<![a-zåäö])(hem|moder)?boning(arnas|arna|ars|ar|ens|en|s)?(?![a-zåäö])/gi;

// names: namn som spelarna själva valt och som ska stå orörda
export function cityWords(text, names = []) {
  const swap = s => s.replace(WORD, (all, pre = "", end = "") => {
    const word = pre.toLowerCase() + FORMS[end.toLowerCase()];
    return all[0] === all[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
  });
  const keep = names.filter(n => n && /boning/i.test(n) && text.includes(n)).sort((a, b) => b.length - a.length);
  if (!keep.length) return swap(text);
  const parts = new RegExp(`(${keep.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`);
  return text.split(parts).map((p, i) => (i % 2 ? p : swap(p))).join("");
}

const ATTRS = ["title", "aria-label", "placeholder"];
let on = false, names = [], observer = null;
function fixText(n) {
  if (!/boning/i.test(n.data) || /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode?.nodeName ?? "")) return;
  const s = cityWords(n.data, names);
  if (s !== n.data) n.data = s;
}
function fixAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && /boning/i.test(v)) { const s = cityWords(v, names); if (s !== v) el.setAttribute(a, s); }
  }
}
function fix(node) {
  if (node.nodeType === 3) return fixText(node);
  if (node.nodeType !== 1) return;
  fixAttrs(node);
  node.childNodes.forEach(fix);
}

// Slår på eller av bytet på hela sidan. Ändringarna rättas innan webbläsaren hinner rita dem.
export function useCityWords(active, keepNames = []) {
  names = keepNames;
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
