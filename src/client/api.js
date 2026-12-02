// Kopplingen till servern (Supabase): spelarkonton med e-post och lösenord, och anrop till
// spelets serverfunktion. Inloggningen sparas i webbläsaren; samma konto fungerar på alla enheter.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.1/+esm";

const SUPABASE_URL = "https://pmyzfnsfdtaeftpbchpc.supabase.co";
const SUPABASE_KEY = "sb_publishable_6HLYe2eGcU5K8ZjA3Z_q0g_g3OFlyaE";   // publik nyckel, får finnas i webbläsaren

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Inloggad med ett riktigt konto? (Gamla anonyma inloggningar räknas inte.)
export async function currentUser() {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return user && !user.is_anonymous ? user : null;
}

// Supabases felmeddelanden på svenska
function authMessage(error) {
  const m = (error?.message || "").toLowerCase();
  if (m.includes("invalid login credentials")) return "Fel e-postadress eller lösenord.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Det finns redan ett konto med den e-postadressen. Logga in i stället.";
  if (m.includes("password") && (m.includes("6") || m.includes("short") || m.includes("weak"))) return "Lösenordet måste vara minst 6 tecken.";
  if (m.includes("email not confirmed")) return "Kontot väntar på e-postbekräftelse, som inte är påslagen ännu. Säg till den som sköter spelet.";
  if (m.includes("invalid") && m.includes("email")) return "E-postadressen ser inte rätt ut.";
  if (m.includes("rate limit")) return "För många försök. Vänta en stund och försök igen.";
  return error?.message || "Något gick fel.";
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(authMessage(error));
  return data.user;
}

export async function signUp(email, password) {
  // Byt bort en eventuell gammal anonym inloggning först
  const { data: s } = await supabase.auth.getSession();
  if (s.session?.user?.is_anonymous) await supabase.auth.signOut();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(authMessage(error));
  if (!data.session) throw new Error(authMessage({ message: "email not confirmed" }));
  return data.user;
}

export async function signOut() {
  await supabase.auth.signOut();
}

// Anropar servern. Ger svaret eller kastar ett fel med serverns felmeddelande.
export async function call(action, data = {}) {
  if (!(await currentUser())) throw new Error("Logga in för att spela");
  const { data: result, error } = await supabase.functions.invoke("game", { body: { action, ...data } });
  if (error) {
    let message = "Kunde inte nå servern";
    try { message = (await error.context.json()).error || message; } catch { /* inget svar */ }
    throw new Error(message);
  }
  return result;
}
