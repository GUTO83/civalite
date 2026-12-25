// Anfallsrutan: när spelaren valt att anfalla visas en ruta med styrkeförhållandet mellan figurerna
// (vad varje sidas styrka består av), med knapparna Anfall och Avbryt (centrerade).
// Siffrorna kommer från predictAttack i src/shared/combat.js (samma regler som servern använder).
// Fönstret ritas om från grunden varje gång; gameview.js håller reda på läget.

const pct = v => `${Math.round(v * 100)} %`;
const num = n => (Math.round(n * 10) / 10).toString().replace(".", ",");
function el(tag, cls = "", text = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const row = (label, value, cls = "") => { const r = el("div", `cw-row ${cls}`); r.append(el("span", "", label), el("b", "cw-right", value)); return r; };

// Bedömning av styrkeförhållandet. Vid distansanfall kan den som skjuter inte skadas, så då
// beskriver bedömningen hur mycket skottet verkar.
function verdict(ratio, ranged) {
  if (ranged) return ratio >= 1.5 ? { text: "Stor verkan", cls: "good" } : ratio > 0.91 ? { text: "God verkan", cls: "good" } : { text: "Liten verkan", cls: "even" };
  if (ratio >= 1.5) return { text: "Stor fördel", cls: "good" };
  if (ratio >= 1.1) return { text: "Fördel", cls: "good" };
  if (ratio > 0.91) return { text: "Jämnt", cls: "even" };
  if (ratio > 0.67) return { text: "Nackdel", cls: "bad" };
  return { text: "Stor nackdel", cls: "bad" };
}

// En sidas kort: namn, och vad stridsstyrkan består av
function sideCard(s, { title, color, defending, ranged, unharmed = false }) {
  const card = el("div", "aw-card");
  card.style.setProperty("--who", color);
  card.append(el("div", "aw-who", title));
  const facts = el("div", "cw-facts");
  facts.append(row(ranged ? "Distansstyrka" : "Grundstyrka", num(s.base)));
  facts.append(row("Hälsa", `${s.hp} av ${s.maxHp} · ×${String(Math.round(s.health * 100) / 100).replace(".", ",")}`));
  if (defending) {
    if (s.bonuses.length) for (const b of s.bonuses) facts.append(row(b.name, b.value < 0 ? `−${pct(-b.value)}` : `+${pct(b.value)}`));
    else facts.append(row("Försvar", "ingen bonus"));
  } else {
    // närstrid: ingen rad om att försvarsbonus saknas, den var svårtolkad (Gustafs önskemål 2026-12-19)
    if (ranged) facts.append(row("Skjuter", "tar ingen skada", "cw-muted"));
    else if (unharmed) facts.append(row("Mot en båt", "tar ingen skada", "cw-muted"));   // skepp mot landenhet på vattnet (regelversion 73)
    // anfallarens avdrag, t.ex. i kanot −50 % (Gustafs önskemål 2026-12-15: syntes inte)
    for (const b of s.bonuses ?? []) facts.append(row(b.name, b.value < 0 ? `−${pct(-b.value)}` : `+${pct(b.value)}`));
  }
  card.append(facts);
  const total = el("div", "aw-total");
  total.append(el("span", "", "Stridsstyrka"), el("b", "", num(s.strength)));
  card.append(total);
  return card;
}

// Anfall mot en pallisad eller ringmur (regelversion 60, Gustafs beslut 2026-12-19): bara muren tar skada
export function renderWallAttack(root, o) {
  const w = o.wall, box = el("div", "cw-box aw-box");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", `Anfall mot ${o.wallThe}`);
  const head = el("div", "cw-head"), close = el("button", "cw-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Avbryt");
  close.addEventListener("click", o.onCancel);
  head.append(el("h2", "cw-title", w.ranged ? `Skjuta på ${o.wallThe}?` : `Anfalla ${o.wallThe}?`), close);
  const body = el("div", "cw-body"), sides = el("div", "aw-sides");
  const wall = el("div", "aw-card"), facts = el("div", "cw-facts"), total = el("div", "aw-total");
  wall.style.setProperty("--who", o.theirColor);
  facts.append(row("Grundstyrka", num(w.defender.base)), row("Hälsa", `${w.defender.hp} av ${w.defender.maxHp}`));
  for (const b of w.defender.bonuses) facts.append(row(b.name, `+${pct(b.value)}`));
  total.append(el("span", "", "Stridsstyrka"), el("b", "", num(w.defender.strength)));
  wall.append(el("div", "aw-who", `${o.wallName}${o.cityName ? ` i ${o.cityName}` : ""}, ${o.owner}`), facts, total);
  sides.append(sideCard(w.attacker, { title: `Din ${o.attackerName.toLowerCase()}`, color: o.myColor, defending: false, ranged: w.ranged }), el("div", "aw-vs", "mot"), wall);
  const [lo, hi] = w.damage;
  body.append(sides, ...(w.siege ? [row("Mot murar", "dubbel skada")] : []), row(`Väntad skada på ${o.wallThe}`, lo === hi ? String(lo) : `${lo}–${hi}`));
  body.append(el("p", "cw-hint", `Ingen försvarar ${o.wallThe}, så din ${o.attackerName.toLowerCase()} tar ingen skada. Så länge ${o.wallThe} står går det inte att inta platsen.`));
  const buttons = el("div", "choices aw-buttons"), go = el("button", "primary attack", w.ranged ? "Skjut" : "Anfall"), cancel = el("button", "secondary", "Avbryt");
  go.type = cancel.type = "button";
  go.addEventListener("click", () => { go.disabled = cancel.disabled = true; o.onAttack(null); });
  cancel.addEventListener("click", o.onCancel);
  buttons.append(go, cancel);
  body.append(buttons);
  box.append(head, body);
  root.replaceChildren(box);
  root.hidden = false;
  go.focus();
}

/**
 * @param {HTMLElement} root  fönstrets element
 * @param {object} o  { prediction, attackerName, defenderName, defenderOwner, myColor, theirColor, onAttack(), onCancel,
 *                     cityName (närstrid mot en boning: figuren går in om försvararen faller) }
 *   prediction: från predictAttack. Bara civila på rutan: prediction.military är null.
 */
export function renderAttackWindow(root, o) {
  const p = o.prediction;
  const box = el("div", "cw-box aw-box");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Anfall");
  const head = el("div", "cw-head");
  const close = el("button", "cw-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Avbryt");
  close.addEventListener("click", o.onCancel);
  head.append(el("h2", "cw-title", !p.military ? "Förstöra?" : p.ranged ? "Skjuta?" : "Anfall?"), close);
  const body = el("div", "cw-body");

  if (!p.military) {
    body.append(el("p", "", `${o.defenderName}, ${o.defenderOwner}.`));
    body.append(el("p", "cw-hint", `Civila enheter kan inte försvara sig: de förstörs och din ${o.attackerName.toLowerCase()} går in på rutan.`));
  } else {
    const ratio = p.attacker.strength / p.defender.strength, v = verdict(ratio, p.ranged);
    // bågskytt på galärens däck: vem som anfaller (Gustafs beslut 2026-12-22); siffrorna under följer valet
    if (o.choices) {
      const pick = el("div", "aw-pick");
      pick.setAttribute("role", "group");
      pick.setAttribute("aria-label", "Vem som anfaller");
      for (const c of o.choices) {
        const b = el("button", c.on ? "on" : "", c.label);
        b.type = "button";
        b.setAttribute("aria-pressed", String(c.on));
        b.addEventListener("click", e => { e.stopPropagation(); if (!c.on) c.pick(); });
        pick.append(b);
      }
      body.append(pick);
    }
    // sidorna bredvid varandra
    const sides = el("div", "aw-sides");
    sides.append(
      sideCard(p.attacker, { title: `Din ${o.attackerName.toLowerCase()}`, color: o.myColor, defending: false, ranged: p.ranged, unharmed: p.unharmed && !p.ranged }),
      el("div", "aw-vs", "mot"),
      sideCard(p.defender, { title: `${o.defenderName}, ${o.defenderOwner}`, color: o.theirColor, defending: true }),
    );
    body.append(sides);
    // styrkeförhållandet som en delad stapel
    const balance = el("div", "aw-balance");
    balance.hidden = !!p.siege;   // murbräckan slåss inte med försvararen
    const bar = el("div", "aw-bar");
    const mine = el("i", "mine"), theirs = el("i", "theirs");
    mine.style.width = `${(100 * p.attacker.strength) / (p.attacker.strength + p.defender.strength)}%`;
    mine.style.background = o.myColor; theirs.style.background = o.theirColor;
    bar.append(mine, theirs);
    const label = el("div", "aw-ratio");
    label.append(el("span", "", `${num(p.attacker.strength)} mot ${num(p.defender.strength)}`), el("b", `aw-verdict ${v.cls}`, v.text));
    balance.append(bar, label);
    body.append(balance);
    if (p.civilians.length && !p.ranged && !o.wall) body.append(el("p", "cw-hint", `Faller ${o.defenderThe} förstörs också ${o.civiliansThe} på rutan.`));
  }

  if (o.wall) {   // muren anfalls i samma anfall (regelversion 60, Gustafs beslut 2026-12-19)
    const [lo, hi] = o.wall.damage, d = o.wall.defender;
    body.append(row(`${o.wallName}: hälsa ${d.hp} av ${d.maxHp} · styrka ${num(d.strength)}`, `${lo === hi ? lo : `${lo}–${hi}`} i skada`));
    body.append(el("p", "cw-hint", p.siege ? `Din ${o.attackerName.toLowerCase()} gör dubbel skada på ${o.wallThe} men skadar inte ${o.defenderThe}, som slår tillbaka. Väntad skada på din ${o.attackerName.toLowerCase()}: ${p.toAttacker[0] === p.toAttacker[1] ? p.toAttacker[0] : p.toAttacker.join("–")}.`
      : `Anfallet träffar både ${o.defenderThe} och ${o.wallThe}. Den skyddar ${o.defenderThe} så länge den har hälsa kvar, men skadar inte din ${o.attackerName.toLowerCase()}.`));
  }
  const buttons = el("div", "choices aw-buttons");
  const cancel = el("button", "secondary", "Avbryt");
  cancel.type = "button";
  // mot en boning i närstrid: faller försvararen går figuren in, och sedan väljer man att ta över eller rasera
  // den (Gustafs beslut 2026-12-04)
  const gos = [[!p.military ? "Förstör" : p.ranged ? "Skjut" : "Anfall", null]];
  if (o.cityName && !p.ranged) body.append(el("p", "cw-hint", o.wall ? `Faller både ${o.defenderThe} och ${o.wallThe} går din ${o.attackerName.toLowerCase()} in i ${o.cityName}.` : `Faller ${o.defenderThe} går din ${o.attackerName.toLowerCase()} in i ${o.cityName}.`));
  const goButtons = gos.map(([label, choice]) => {
    const b = el("button", "primary attack", label);
    b.type = "button";
    b.addEventListener("click", () => { for (const x of [...goButtons, cancel]) x.disabled = true; o.onAttack(choice); });
    return b;
  });
  cancel.addEventListener("click", o.onCancel);
  buttons.append(...goButtons, cancel);
  body.append(buttons);

  box.append(head, body);
  root.replaceChildren(box);
  root.hidden = false;
  goButtons[0].focus();
}
