// Kopplingen till servern (Supabase). Spelaren loggas in anonymt första gången hen skapar
// eller går med i ett spel; inloggningen sparas i webbläsaren så att man kommer tillbaka
// till sina spel. (Senare kan man koppla en e-postadress för att spela från flera enheter.)
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.1/+esm";

const SUPABASE_URL = "https://pmyzfnsfdtaeftpbchpc.supabase.co";
const SUPABASE_KEY = "sb_publishable_6HLYe2eGcU5K8ZjA3Z_q0g_g3OFlyaE";   // publik nyckel, får finnas i webbläsaren

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export async function hasSession() {
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

async function ensureSession() {
  if (await hasSession()) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw new Error("Kunde inte logga in: " + error.message);
}

// Anropar servern. Ger svaret eller kastar ett fel med serverns felmeddelande.
export async function call(action, data = {}, retried = false) {
  await ensureSession();
  const { data: result, error } = await supabase.functions.invoke("game", { body: { action, ...data } });
  // inloggningen finns inte längre på servern (t.ex. raderad): logga in på nytt, anonymt, och försök en gång till
  if (error && error.context?.status === 401 && !retried) {
    await supabase.auth.signOut({ scope: "local" });
    return call(action, data, true);
  }
  if (error) {
    let message = "Kunde inte nå servern";
    try { message = (await error.context.json()).error || message; } catch { /* inget svar */ }
    throw new Error(message);
  }
  return result;
}
