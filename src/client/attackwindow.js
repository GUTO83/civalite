// Anfallsrutan: när spelaren valt att anfalla visas en ruta med styrkeförhållandet mellan figurerna
// (vad varje sidas styrka består av) och det sannolika utfallet, med knapparna Anfall och Avbryt.
// Siffrorna kommer från predictAttack i src/shared/combat.js (samma regler som servern använder).
// Fönstret ritas om från grunden varje gång; gameview.js håller reda på läget.

const pct = v => `${Math.round(v * 100)} %`;
const num = n => (Math.round(n * 10) / 10).toString().replace(".", ",");
const span = (a, b) => (a === b ? `${a}` : `${a}–${b}`);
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
function sideCard(s, { title, color, defending, ranged }) {
  const card = el("div", "aw-card");
  card.style.setProperty("--who", color);
  card.append(el("div", "aw-who", title));
  const facts = el("div", "cw-facts");
  facts.append(row(ranged ? "Distansstyrka" : "Grundstyrka", num(s.base)));
  facts.append(row("Hälsa", s.hpKnown ? `${s.hp} av ${s.maxHp} · ×${String(Math.round(s.health * 100) / 100).replace(".", ",")}` : "okänd · räknas som full"));
  if (defending) {
    if (s.bonuses.length) for (const b of s.bonuses) facts.append(row(b.name, `+${pct(b.value)}`));
    else facts.append(row("Försvar", "ingen bonus"));
  } else {
    facts.append(row(ranged ? "Skjuter" : "Anfaller", ranged ? "tar ingen skada" : "ingen försvarsbonus", "cw-muted"));
  }
  card.append(facts);
  const total = el("div", "aw-total");
  total.append(el("span", "", "Stridsstyrka"), el("b", "", num(s.strength)));
  card.append(total);
  return card;
}

/**
 * @param {HTMLElement} root  fönstrets element
 * @param {object} o  { prediction, attackerName, defenderName, defenderOwner, myColor, theirColor, onAttack, onCancel }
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
    body.append(el("p", "cw-hint", "Civila figurer kan inte försvara sig: de förstörs och din figur går in på rutan."));
  } else {
    const ratio = p.attacker.strength / p.defender.strength, v = verdict(ratio, p.ranged);
    // sidorna bredvid varandra
    const sides = el("div", "aw-sides");
    sides.append(
      sideCard(p.attacker, { title: `Din ${o.attackerName.toLowerCase()}`, color: o.myColor, defending: false, ranged: p.ranged }),
      el("div", "aw-vs", "mot"),
      sideCard(p.defender, { title: `${o.defenderName}, ${o.defenderOwner}`, color: o.theirColor, defending: true }),
    );
    body.append(sides);
    // styrkeförhållandet som en delad stapel
    const balance = el("div", "aw-balance");
    const bar = el("div", "aw-bar");
    const mine = el("i", "mine"), theirs = el("i", "theirs");
    mine.style.width = `${(100 * p.attacker.strength) / (p.attacker.strength + p.defender.strength)}%`;
    mine.style.background = o.myColor; theirs.style.background = o.theirColor;
    bar.append(mine, theirs);
    const label = el("div", "aw-ratio");
    label.append(el("span", "", `${num(p.attacker.strength)} mot ${num(p.defender.strength)}`), el("b", `aw-verdict ${v.cls}`, v.text));
    balance.append(bar, label);
    body.append(balance);
    // det sannolika utfallet
    const out = el("div", "cw-now");
    out.append(el("b", "", "Sannolikt utfall"));
    const facts = el("div", "cw-facts");
    facts.append(row("Fienden tar i skada", `${span(...p.toDefender)} av ${p.defender.hp}`));
    facts.append(row("Du tar i skada", p.ranged ? "ingen (distansanfall)" : `${span(...p.toAttacker)} av ${p.attacker.hp}`));
    facts.append(row("Chans att fienden faller", pct(p.defenderFalls), p.defenderFalls > 0 ? "good" : ""));
    facts.append(row("Risk att din figur faller", pct(p.attackerFalls), p.attackerFalls > 0 ? "bad" : ""));
    out.append(facts);
    if (p.defenderFalls > 0) out.append(el("span", "cw-hint", p.ranged ? "Faller fienden står din bågskytt kvar." : "Faller fienden går din figur in på rutan."));
    body.append(out);
    if (!p.defender.hpKnown) body.append(el("p", "cw-hint", "Fiendens hälsa syns inte; räknat med att den är oskadd. Är den skadad går det bättre för dig."));
    if (p.civilians.length && !p.ranged) body.append(el("p", "cw-hint", "Faller fienden förstörs också de civila figurerna på rutan."));
  }

  const buttons = el("div", "choices aw-buttons");
  const go = el("button", "primary attack", !p.military ? "Förstör" : p.ranged ? "Skjut" : "Anfall");
  const cancel = el("button", "secondary", "Avbryt");
  go.type = cancel.type = "button";
  go.addEventListener("click", () => { go.disabled = cancel.disabled = true; o.onAttack(); });
  cancel.addEventListener("click", o.onCancel);
  buttons.append(go, cancel);
  body.append(buttons);

  box.append(head, body);
  root.replaceChildren(box);
  root.hidden = false;
  go.focus();
}
