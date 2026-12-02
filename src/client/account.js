// Spelarkonto: logga in, skapa konto, välja spelarnamn och logga ut.
// requireAccount() öppnar inloggningsrutan vid behov och svarar true när spelaren är redo att spela.
import { call, currentUser, signIn, signOut, signUp } from "./api.js";

const $ = id => document.getElementById(id);
let profileName = null;
let pending = null;   // { resolve } medan rutan är öppen
const listeners = [];

export const onAccountChange = f => listeners.push(f);
export const playerName = () => profileName;

async function refresh() {
  const user = await currentUser();
  profileName = null;
  if (user) {
    try { profileName = (await call("get_profile")).profile?.name ?? null; } catch (err) { console.error(err); }
  }
  renderBar(user);
  listeners.forEach(f => f(user, profileName));
  return user;
}

function renderBar(user) {
  const bar = $("accountBar");
  if (user && profileName) {
    const who = document.createElement("span");
    who.textContent = profileName;
    const out = document.createElement("button");
    out.type = "button";
    out.textContent = "Logga ut";
    out.addEventListener("click", async () => { await signOut(); await refresh(); });
    bar.replaceChildren(who, out);
  } else {
    const login = document.createElement("button");
    login.type = "button";
    login.textContent = "Logga in";
    login.addEventListener("click", () => requireAccount());
    bar.replaceChildren(login);
  }
}

// ---- Rutan ----
function setMode(mode) {
  const d = $("authDialog");
  d.dataset.mode = mode;
  $("authTitle").textContent = { login: "Logga in", signup: "Skapa konto", name: "Välj spelarnamn" }[mode];
  $("authTabs").hidden = mode === "name";
  for (const t of $("authTabs").children) t.setAttribute("aria-pressed", String(t.dataset.mode === mode));
  $("authNameRow").hidden = mode === "login";
  $("authEmailRow").hidden = mode === "name";
  $("authPasswordRow").hidden = mode === "name";
  $("authPassword").autocomplete = mode === "signup" ? "new-password" : "current-password";
  $("authSubmit").textContent = { login: "Logga in", signup: "Skapa konto", name: "Spara" }[mode];
  $("authNote").textContent = mode === "signup"
    ? "Ditt spelarnamn syns för de andra spelarna. Lösenordet måste vara minst 6 tecken."
    : mode === "name" ? "Spelarnamnet syns för de andra spelarna i lobbyn och i spelet." : "";
  $("authError").hidden = true;
}

function open(mode) {
  setMode(mode);
  $("authDialog").hidden = false;
  setTimeout(() => (mode === "name" ? $("authName") : $("authEmail")).focus(), 0);
}

function close(ok) {
  $("authDialog").hidden = true;
  const p = pending;
  pending = null;
  p?.resolve(ok);
}

// Svarar true när spelaren är inloggad och har ett spelarnamn (öppnar rutan vid behov)
export async function requireAccount() {
  const user = await currentUser();
  if (user && profileName) return true;
  if (user && !profileName) await refresh();
  if (user && profileName) return true;
  return new Promise(resolve => {
    pending?.resolve(false);
    pending = { resolve };
    open(user ? "name" : "login");
  });
}

async function submit(e) {
  e.preventDefault();
  const mode = $("authDialog").dataset.mode;
  const name = $("authName").value.replace(/\s+/g, " ").trim();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const btn = $("authSubmit");
  btn.disabled = true;
  $("authError").hidden = true;
  try {
    if (mode !== "login" && (name.length < 2 || name.length > 20)) throw new Error("Spelarnamnet ska vara 2–20 tecken.");
    if (mode === "signup") await signUp(email, password);
    if (mode === "login") await signIn(email, password);
    if (mode !== "login") await call("set_profile", { name });
    await refresh();
    if (!profileName) { setMode("name"); return; }   // inloggad men saknar namn
    $("authPassword").value = "";
    close(true);
  } catch (err) {
    $("authError").textContent = err.message;
    $("authError").hidden = false;
  } finally {
    btn.disabled = false;
  }
}

export function initAccount() {
  $("authForm").addEventListener("submit", submit);
  for (const t of $("authTabs").children) t.addEventListener("click", () => setMode(t.dataset.mode));
  $("authClose").addEventListener("click", () => close(false));
  $("authDialog").addEventListener("keydown", e => { if (e.key === "Escape") close(false); });
  return refresh();
}
