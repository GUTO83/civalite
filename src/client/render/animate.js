// Animationer för pjäser (och kameran när den följer en pjäs). Alla tar en token
// ({ stopped, wake }) så att en uppspelning kan avbrytas med Hoppa över: stopped avbryter, och
// wake avslutar en pågående väntan direkt. Spelvyn (gameview.js) bestämmer vad som animeras.
import * as THREE from "three";
import { playOnce } from "./motions.js";

export const smooth = k => k * k * (3 - 2 * k);

// Vänta ms millisekunder (avbryts av token.wake)
export const sleep = (ms, token = {}) => new Promise(res => {
  const t = setTimeout(res, ms);
  token.wake = () => { clearTimeout(t); res(); };
});

// Kör onFrame(k) varje bildruta med k från 0 till 1 under ms millisekunder
export function tween(ms, onFrame, token = {}) {
  return new Promise(res => {
    const t0 = performance.now();
    token.wake = res;
    const step = now => {
      if (token.stopped) return res();
      const k = Math.min(1, (now - t0) / ms);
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

// Skott (bågskytt): vrid sig mot målet, spänn bågen och skjut en pil i en båge dit. arrow: pilens
// modell (models.js, makeArrow), läggs i parent (scenen) under flygningen och tas bort efteråt.
export async function shoot(model, to, arrow, parent, token = {}) {
  await turnTowards(model, to, token);
  if (token.stopped) return;
  const DRAW = 620;
  playOnce(model, "attack", DRAW);
  await sleep(DRAW * 0.45, token);
  const from = model.position.clone().add(new THREE.Vector3(0, 0.55, 0));
  const end = to.clone().add(new THREE.Vector3(0, 0.35, 0));
  const dist = from.distanceTo(end), arc = 0.25 + dist * 0.12;
  parent.add(arrow);
  const prev = new THREE.Vector3();
  await tween(180 + dist * 140, k => {
    prev.copy(arrow.position);
    arrow.position.lerpVectors(from, end, k);
    arrow.position.y += Math.sin(Math.PI * k) * arc;
    if (k > 0) arrow.lookAt(arrow.position.clone().add(arrow.position.clone().sub(prev)));   // pekar dit den flyger
  }, token);
  arrow.removeFromParent();
  await sleep(DRAW * 0.25, token);
}

// Något som växer fram (t.ex. en ny boning i uppspelningen)
export function growIn(model, token = {}, ms = 600) {
  model.scale.setScalar(0.05);
  return tween(ms, k => model.scale.setScalar(0.05 + 0.95 * smooth(k)), token);
}

// En punkt som en kamera eller pjäs ska glida mot (för glide utan modell, t.ex. kameran)
export const point = () => ({ position: new THREE.Vector3() });
