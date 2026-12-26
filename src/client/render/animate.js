// Animationer för pjäser (och kameran när den följer en pjäs). Alla tar en token
// ({ stopped, wake }) så att en uppspelning kan avbrytas med Hoppa över: stopped avbryter, och
// wake avslutar en pågående väntan direkt. Spelvyn (gameview.js) bestämmer vad som animeras.
import * as THREE from "three";
import { playOnce } from "./motions.js";
import { MAX_FRAME } from "./palette.js";

export const smooth = k => k * k * (3 - 2 * k);

// Vänta ms millisekunder (avbryts av token.wake)
export const sleep = (ms, token = {}) => new Promise(res => {
  const t = setTimeout(res, ms);
  token.wake = () => { clearTimeout(t); res(); };
});

// Kör onFrame(k) varje bildruta med k från 0 till 1 under ms millisekunder. En bildruta räknas som högst MAX_FRAME ms: tar en bild
// lång tid (skuggorna ritas om när en enhet börjar gå) fortsätter rörelsen där den var i stället för att hoppa fram (v0.943)
export function tween(ms, onFrame, token = {}) {
  return new Promise(res => {
    let last = performance.now(), gone = 0;
    token.wake = res;
    const step = now => {
      if (token.stopped) return res();
      gone += Math.min(MAX_FRAME, Math.max(0, now - last));
      last = now;
      const k = Math.min(1, gone / ms);
      onFrame(k);
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}

// Rör en modell från a till b. hop: hur högt den hoppar på vägen; follow(x, z): anropas varje
// bildruta (t.ex. kameran som följer med)
export function glide(model, a, b, ms, token, { hop = 0, follow = null } = {}) {
  return tween(ms, k => {
    model.position.lerpVectors(a, b, smooth(k));
    model.position.y += Math.sin(Math.PI * k) * hop;
    follow?.(model.position.x, model.position.z);
  }, token);
}

// Figurerna har framsidan åt +z (skägg, förkläde, slag och hugg).
// Vrid figuren mjukt mot punkten, kortaste vägen runt; ett halvt varv tar ungefär en kvarts sekund
export function turnTowards(model, to, token = {}) {
  const dx = to.x - model.position.x, dz = to.z - model.position.z;
  if (!dx && !dz) return Promise.resolve();
  const goal = Math.atan2(dx, dz), from = model.rotation.y;
  const diff = Math.atan2(Math.sin(goal - from), Math.cos(goal - from));
  if (Math.abs(diff) < 0.05) { model.rotation.y = goal; return Promise.resolve(); }
  return tween(80 + 170 * Math.abs(diff) / Math.PI, k => { model.rotation.y = from + diff * smooth(k); }, token);
}

// Ett steg till en grannruta: vrid sig dit och hoppa fram (to är redan rätt sida om kartans kant).
// float: från vatten till vatten (kanot, eka, galär) flyter den i stället, utan hopp och lite lugnare (Gustafs önskemål 2026-12-17)
export const STEP_MS = 300, STEP_HOP = 0.22, FLOAT_MS = 480;
export async function stepTo(model, to, token, follow = null, { float = false } = {}) {
  await turnTowards(model, to, token);
  if (token.stopped) return;
  const from = model.position.clone();
  if (float) return glide(model, from, to, FLOAT_MS, token, { follow });
  playOnce(model, "walk", STEP_MS);   // benen (modellfiler); hoppet fram är detsamma för alla
  return glide(model, from, to, STEP_MS, token, { hop: STEP_HOP, follow });
}

// Ändra storleken mjukt, medan modellen rör sig (egen väntan, så att den inte tar över token.wake)
export function resize(model, size, token = {}, ms = STEP_MS) {
  const from = model.scale.x;
  if (Math.abs(size - from) < 1e-3) return Promise.resolve();
  return tween(ms, k => model.scale.setScalar(from + (size - from) * smooth(k)), { get stopped() { return token.stopped; } });
}

// Anfall: ett utfall en bit mot målet, snabbt fram och lugnt tillbaka
export async function lunge(model, to, token = {}) {
  await turnTowards(model, to, token);   // vrid sig mot fienden först
  if (token.stopped) return;
  const from = model.position.clone();
  const mid = from.clone().lerp(to, 0.45);
  playOnce(model, "attack", 520);   // slaget (modellfiler); utfallet fram och tillbaka är detsamma för alla
  return tween(520, k => {
    const out = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55;
    model.position.lerpVectors(from, mid, smooth(out));
  }, token);
}

// Skott (bågskytt): vrid sig mot målet, luta sig bakåt och spänn bågen, rekyl framåt vid avfyrningen och en salva
// om tre större pilar i höga bågar som blir stående i marken vid målet en stund (tydligare än förut, då det
// mest såg ut som ett ryck; Gustafs önskemål 2026-12-17). arrow: pilens modell (models.js, makeArrow), klonas
// för salvan; läggs i parent (scenen) under flygningen och tas bort efteråt.
export async function shoot(model, to, arrow, parent, token = {}) {
  await turnTowards(model, to, token);
  if (token.stopped) return;
  const DRAW = 700, home = model.position.clone();
  const dir = to.clone().sub(home).setY(0).normalize();
  playOnce(model, "attack", DRAW);
  model.traverse(o => { if (o.userData.cargo) playOnce(o, "attack", DRAW); });   // bågskytten på galärens däck (2026-12-22)
  // spänn bågen: glid lite bakåt och sjunk ihop
  await tween(DRAW * 0.5, k => model.position.copy(home).addScaledVector(dir, -0.07 * smooth(k)).setY(home.y - 0.02 * smooth(k)), token);
  if (token.stopped) { model.position.copy(home); return; }
  // avfyra: rekyl framåt tillbaka till platsen medan pilarna flyger
  tween(220, k => model.position.copy(home).addScaledVector(dir, -0.07 * (1 - smooth(k))).setY(home.y - 0.02 * (1 - smooth(k))), token);
  const from = home.clone().add(new THREE.Vector3(0, 0.6, 0)).addScaledVector(dir, 0.1);
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const dist = from.distanceTo(to), arc = 0.45 + dist * 0.2, ms = 380 + dist * 200;
  const flights = [-1, 0, 1].map((s, n) => (async () => {
    await sleep(n * 120, token);
    if (token.stopped) return;
    const a = n ? arrow.clone() : arrow;
    a.scale.setScalar(1.4);   // 1,8 → 1,4 (Gustafs önskemål 2026-12-17)
    const end = to.clone().addScaledVector(side, s * 0.09).addScaledVector(dir, (n - 1) * 0.05).add(new THREE.Vector3(0, 0.06, 0));
    parent.add(a);
    const prev = new THREE.Vector3();
    await tween(ms, k => {
      prev.copy(a.position);
      a.position.lerpVectors(from, end, k);
      a.position.y += Math.sin(Math.PI * k) * arc;
      if (k > 0) a.lookAt(a.position.clone().add(a.position.clone().sub(prev)));   // pekar dit den flyger
    }, token);
    await sleep(450, token);   // står kvar i marken
    a.removeFromParent();
  })());
  await Promise.all(flights);
  model.position.copy(home);
}

// Något som växer fram (t.ex. en ny boning i uppspelningen)
export function growIn(model, token = {}, ms = 600) {
  model.scale.setScalar(0.05);
  return tween(ms, k => model.scale.setScalar(0.05 + 0.95 * smooth(k)), token);
}

// En punkt som en kamera eller pjäs ska glida mot (för glide utan modell, t.ex. kameran)
export const point = () => ({ position: new THREE.Vector3() });
