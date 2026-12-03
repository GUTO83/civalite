// Figurernas rörelser, med namn: "idle" (står), "work" (arbetar), "walk" (går), "attack" (anfaller).
// Spelvyn säger bara vilken rörelse en figur ska göra; här bestäms hur:
//   - procedurfigurer: rörelserna i PROCEDURAL nedan (t.ex. arbetarens hacka)
//   - figurer från en modellfil (looks.js): modellfilens egna animationer, enligt `clips` i looks.js
// "idle" och "work" pågår tills något annat väljs (setLoop); "walk" och "attack" spelas en gång
// (playOnce) och sedan återgår figuren till sin pågående rörelse.
// Själva förflyttningen (hoppet fram, utfallet, att glida) ligger i animate.js och är densamma för alla.
import * as THREE from "three";
import { unitLook } from "./looks.js";

const smooth = k => k * k * (3 - 2 * k);

// Procedurfigurernas rörelser: loop(model, t, seed) anropas varje bildruta, t i sekunder
const PROCEDURAL = {
  // Arbetare som förädlar: hackan lyfts långsamt och slås ned framför arbetaren, och ett litet
  // dammoln yr upp vid hugget. seed sprider takten mellan arbetare.
  work: {
    loop(model, t, seed) {
      const tool = model.getObjectByName("tool"), dust = model.getObjectByName("dust");
      if (!tool) return;
      const phase = (t * 0.9 + seed * 0.37) % 1;
      // 0–0,7: lyfts bakåt; 0,7–0,82: slås ned; sedan vilar den i marken
      tool.rotation.x = phase < 0.7 ? 0.25 - 1.05 * smooth(phase / 0.7)
        : phase < 0.82 ? -0.8 + 1.85 * ((phase - 0.7) / 0.12) : 1.05;
      if (dust) {
        const k = phase >= 0.8 ? (phase - 0.8) / 0.2 : -1;
        dust.material.opacity = k < 0 ? 0 : 0.75 * (1 - k);
        dust.scale.setScalar(k < 0 ? 0.3 : 0.4 + 1.1 * k);
        dust.position.y = 0.04 + (k < 0 ? 0 : 0.05 * k);
      }
    },
  },
};

const active = new Set();   // figurer med en pågående rörelse eller modellfilsanimation

const motionOf = model => (model.userData.motion ??= { loop: "idle", seed: 0, mixer: null, actions: new Map(), once: null });

// Modellfilens animation för rörelsen (null om figuren är en procedurfigur eller saknar den)
function clipAction(model, name) {
  const m = motionOf(model);
  if (m.actions.has(name)) return m.actions.get(name);
  const clipName = unitLook(model.userData.type).clips?.[name];
  const clip = clipName && model.userData.clips ? THREE.AnimationClip.findByName(model.userData.clips, clipName) : null;
  let action = null;
  if (clip) {
    m.mixer ??= new THREE.AnimationMixer(model);
    action = m.mixer.clipAction(clip);
  }
  m.actions.set(name, action);
  return action;
}

// Pågående rörelse: "idle" eller "work". seed: sprider takten mellan figurer.
export function setLoop(model, name, seed = 0) {
  const m = motionOf(model);
  m.loop = name; m.seed = seed;
  const action = clipAction(model, name);
  for (const [n, a] of m.actions) if (a && n !== name && a !== m.once) a.fadeOut(0.2);
  if (action) action.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play();
  if (action || PROCEDURAL[name]) active.add(model);
}

// En rörelse som spelas en gång: "walk" eller "attack" (ms: hur länge förflyttningen pågår).
// Procedurfigurerna har ingen egen sådan; deras hopp och utfall är förflyttningen i animate.js.
export function playOnce(model, name, ms) {
  const action = clipAction(model, name);
  if (!action) return;
  const m = motionOf(model);
  m.once = action;
  action.reset().setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.timeScale = action.getClip().duration / Math.max(0.05, ms / 1000);   // hinner precis klart
  action.fadeIn(0.1).play();
  clipAction(model, m.loop)?.fadeOut(0.1);
  active.add(model);
  setTimeout(() => {
    if (m.once !== action) return;
    m.once = null;
    action.fadeOut(0.15);
    clipAction(model, m.loop)?.reset().fadeIn(0.15).play();
  }, ms);
}

// Står figuren i en scen (och ska alltså animeras)?
const inScene = o => { while (o) { if (o.isScene) return true; o = o.parent; } return false; };

// Varje bildruta: dt och t i sekunder
export function updateMotions(dt, t) {
  for (const model of active) {
    if (!inScene(model)) { active.delete(model); continue; }
    const m = model.userData.motion;
    if (m.mixer) m.mixer.update(dt);
    else PROCEDURAL[m.loop]?.loop(model, t, m.seed);
  }
}
