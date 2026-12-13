// Webbnotiser när det blir ens tur (Gustafs önskemål 2026-12-08). En knapp slår på eller av notiser i den här
// webbläsaren; servern skickar "Din tur" bara till den vars tur det blir. På iPhone och iPad fungerar det bara när
// spelet lagts till på hemskärmen (Dela → Lägg till på hemskärmen) och öppnats därifrån.
import { call, hasSession } from "./api.js";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function keyBytes(b64) {
  const s = atob((b64 + "=".repeat((4 - b64.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

// Enhetens slumpade id: servern håller en prenumeration per enhet, så att en ny inte ger dubbla notiser
function deviceId() {
  try {
    let id = localStorage.getItem("civalite-device");
    if (!id) localStorage.setItem("civalite-device", id = crypto.randomUUID());
    return id;
  } catch { return undefined; }
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration("./")) ?? navigator.serviceWorker.register("sw.js", { scope: "./" });
}
async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration("./");
  return reg ? reg.pushManager.getSubscription() : null;
}

// Vid start: är notiser på i den här webbläsaren skickas prenumerationen (med enhetens id) till servern igen
export async function refreshSubscription() {
  if (!supported() || Notification.permission !== "granted") return;
  const sub = await currentSubscription().catch(() => null);
  if (sub && await hasSession()) await call("push_subscribe", { subscription: sub.toJSON(), device: deviceId() }).catch(() => {});
}

async function enable() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notiser är blockerade i webbläsarens inställningar");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const { publicKey } = await call("push_key");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await call("push_subscribe", { subscription: sub.toJSON(), device: deviceId() });
}

async function disable() {
  const sub = await currentSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  await call("push_unsubscribe", { endpoint }).catch(() => {});
}

// En rad med knapp och kort text. Påslagen prenumeration skickas till servern igen i det tysta (om inloggningen bytts).
// quiet: visa ingenting när notiser inte går (startsidan, Gustafs önskemål 2026-12-09: ingen text om hemskärmen där)
// allGames: knappen säger själv att notiser gäller alla ens spel (inställningsrutan, Gustafs önskemål 2026-12-12)
export function notifyControl({ quiet = false, allGames = false } = {}) {
  const row = Object.assign(document.createElement("div"), { className: "notifyrow" });
  const btn = Object.assign(document.createElement("button"), { type: "button", className: "notifybtn" });
  const note = Object.assign(document.createElement("small"), { className: "notifynote" });
  row.append(btn, note);
  const show = (on, text = "") => {
    btn.textContent = on ? "🔔 Notiser på" : "🔕 Notis när det är min tur";
    if (allGames) btn.append(Object.assign(document.createElement("small"), { className: "notifyscope", textContent: "Gäller alla dina spel" }));
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.dataset.on = on ? "1" : "";
    note.textContent = text;
    note.hidden = !text;
  };
  if (!supported()) {
    if (quiet) { row.replaceChildren(); return row; }   // .notifyrow har display: grid, så hidden räcker inte
    // texten står i knappen, som inte går att trycka på (Gustafs önskemål 2026-12-09)
    btn.disabled = true;
    btn.textContent = isIOS() && !standalone()
      ? "🔕 Notiser: lägg till spelet på hemskärmen (Dela → Lägg till på hemskärmen)"
      : "🔕 Den här webbläsaren kan inte visa notiser";
    note.hidden = true;
    return row;
  }
  show(false);
  (async () => {
    const sub = await currentSubscription().catch(() => null);
    const on = !!sub && Notification.permission === "granted";
    show(on, Notification.permission === "denied" ? "Notiser är blockerade i webbläsarens inställningar." : "");
    if (on && await hasSession()) call("push_subscribe", { subscription: sub.toJSON(), device: deviceId() }).catch(() => {});
  })();
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      if (btn.dataset.on) { await disable(); show(false); }
      else { await enable(); show(true, "Du får en notis när det blir din tur."); }
    } catch (err) {
      show(false, err.message);
    } finally {
      btn.disabled = false;
    }
  });
  return row;
}
