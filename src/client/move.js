// Byt enhet eller app (Gustafs önskemål 2026-12-08). Inloggningen är anonym och knuten till webbläsaren; på iPhone har
// hemskärmsappen en egen. Här visar den gamla inloggningen en engångskod (10 minuter), och den nya skriver in den:
// servern flyttar då platserna i alla spel dit (move_code / move_claim i index.ts).
import { call } from "./api.js";

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// onMoved: anropas när spel har flyttats hit (listan ritas om)
export function setupMoveBox(box, onMoved) {
  const msg = el("p", { className: "movemsg", hidden: true });
  const say = text => { msg.textContent = text; msg.hidden = !text; };

  const show = el("button", { type: "button", textContent: "Visa flytta-kod" });
  const codeOut = el("div", { className: "movecode", hidden: true });
  show.addEventListener("click", async () => {
    show.disabled = true;
    try {
      const { code, minutes } = await call("move_code");
      codeOut.textContent = code;
      codeOut.hidden = false;
      say(`Skriv in koden på den andra enheten, eller i hemskärmsappen, inom ${minutes} minuter. Dina spel flyttas dit och syns inte längre här.`);
    } catch (err) { say(err.message); }
    finally { show.disabled = false; }
  });

  const input = el("input", { maxLength: 6, placeholder: "KOD", autocapitalize: "characters", spellcheck: false, ariaLabel: "Flytta-kod" });
  const fetchBtn = el("button", { type: "submit", textContent: "Hämta spelen hit" });
  const form = el("form", { className: "joinrow moverow", autocomplete: "off" }, input, fetchBtn);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!input.value.trim()) return;
    fetchBtn.disabled = true;
    try {
      const { moved, skipped } = await call("move_claim", { code: input.value });
      input.value = "";
      codeOut.hidden = true;
      say((moved ? `${moved} spel flyttades hit.` : "Inga spel att flytta.")
        + (skipped ? ` ${skipped} hoppades över (du är redan med i dem här).` : ""));
      if (moved) onMoved();
    } catch (err) { say(err.message); }
    finally { fetchBtn.disabled = false; }
  });

  box.append(
    el("p", { textContent: "Flytta dina spel härifrån:" }), show, codeOut,
    el("p", { textContent: "Har du en flytta-kod från en annan enhet?" }), form, msg,
  );
}
