// Listan över civilisationer i lobbyn (Gustafs önskemål 2026-12-24): egen i stället för telefonens, som inte visar att det finns fler längre ned.
// Rullningslisten till höger syns alltid, den sista synliga raden är avkapad och längst ned tonar listan ut med en knapp "Fler".
import { CIVS } from "../shared/civs.js";

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

let shut = null;
export const closeCivPicker = () => shut?.();
/** @param {object} o  { chosen: civ-id eller null, takenBy(id): namnet på den som redan valt den, onPick(id) } */
export function openCivPicker({ chosen, takenBy, onPick }) {
  closeCivPicker();
  const root = el("div", { className: "citywin civpick" }), close = () => { shut = null; root.remove(); removeEventListener("keydown", key); removeEventListener("resize", sync); };
  const key = e => { if (e.key === "Escape") close(); };
  const list = el("div", { className: "cp-list" }), bar = el("i"), track = el("div", { className: "cp-track" }, bar);
  const more = el("button", { type: "button", className: "cp-more" });
  for (const [id, c] of Object.entries(CIVS)) {
    const taker = takenBy(id), flag = el("span", { className: "cp-flag" });
    flag.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${c.flag}</svg>`;
    const row = el("button", { type: "button", className: id === chosen ? "on" : "", disabled: !!taker }, flag, el("span", { textContent: c.name }), el("small", { textContent: taker ?? (id === chosen ? "✓" : "") }));
    row.setAttribute("aria-pressed", String(id === chosen));
    row.addEventListener("click", () => { close(); if (id !== chosen) onPick(id); });
    list.append(row);
  }
  // rullningslisten och "Fler" följer hur långt man har rullat
  const sync = () => {
    const all = list.scrollHeight, seen = list.clientHeight, long = all > seen + 2, box = list.getBoundingClientRect(), left = [...list.children].filter(r => r.getBoundingClientRect().top + r.offsetHeight * 0.6 > box.bottom).length;
    track.hidden = !long;
    bar.style.height = `${seen / all * 100}%`;
    bar.style.top = `${list.scrollTop / all * 100}%`;
    more.classList.toggle("gone", !left);
    more.tabIndex = left ? 0 : -1;
    if (left) more.textContent = `${left} till ↓`;
  };
  list.addEventListener("scroll", sync, { passive: true });
  more.addEventListener("click", () => {   // en sida ned; är det nästan slut, ända ned
    const step = list.clientHeight - 90, rest = list.scrollHeight - list.clientHeight - list.scrollTop;
    list.scrollBy({ top: rest < step + 90 ? rest : step, behavior: "smooth" });
  });
  const x = el("button", { type: "button", className: "cw-close", textContent: "×", ariaLabel: "Stäng" });
  x.addEventListener("click", close);
  const box = el("div", { className: "cw-box cp-box" }, el("div", { className: "cp-head" }, el("h2", { textContent: "Välj civilisation" }), x), el("div", { className: "cp-body" }, list, track, more));
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Välj civilisation");
  root.append(box);
  root.addEventListener("click", e => { if (e.target === root) close(); });
  document.body.append(root);
  shut = close;
  addEventListener("keydown", key);
  addEventListener("resize", sync);
  // den valda i bild, men så att man ser att det finns mer
  const on = list.querySelector(".on");
  if (on) list.scrollTop = on.offsetTop - list.clientHeight / 2 + on.offsetHeight / 2;
  sync();
  return close;
}
