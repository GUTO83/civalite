// Kopplingen till servern (Supabase). Varje enhet loggas in anonymt, och den anonyma inloggningen kopplas på servern
// till ett spelarkonto (spelarnamn och fyrsiffrig kod, Gustafs önskemål 2026-12-09). Spelen hör till kontot, så man
// kommer åt dem från alla enheter man loggat in på och tappar dem inte om webbläsaren glömmer inloggningen.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.1/+esm";

const SUPABASE_URL = "https://pmyzfnsfdtaeftpbchpc.supabase.co";
const SUPABASE_KEY = "sb_publishable_6HLYe2eGcU5K8ZjA3Z_q0g_g3OFlyaE";   // publik nyckel, får finnas i webbläsaren

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Anropas när servern säger att ett spelarkonto behövs (sätts av main.js)
let onNeedLogin = null;
export const setNeedLogin = fn => { onNeedLogin = fn; };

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
    let message = "Kunde inte nå servern", needLogin = false;
    try { const body = await error.context.json(); message = body.error || message; needLogin = !!body.needLogin; } catch { /* inget svar */ }
    if (needLogin) onNeedLogin?.();   // enheten är inte inloggad på något spelarkonto: visa inloggningen
    throw new Error(message);
  }
  return result;
}
