// Figurernas rörelser, med namn: "idle" (står), "work" (arbetar), "walk" (går), "attack" (anfaller).
// Varje figurtyp har sina egna rörelser. Spelvyn säger bara vilken rörelse en figur ska göra; här
// bestäms hur:
//   - procedurfigurer: PROCEDURAL nedan, en rad per figurtyp (krigarens klubbslag, arbetarens hacka …)
//   - figurer från en modellfil (looks.js): modellfilens egna animationer, enligt `clips` i looks.js
// "idle" och "work" pågår tills något annat väljs (setLoop); "walk" och "attack" spelas en gång
// (playOnce) och sedan återgår figuren till sin pågående rörelse.
// Själva förflyttningen (hoppet fram, utfallet, att glida) ligger i animate.js och är densamma för alla.
import * as THREE from "three";
import { unitLook } from "./looks.js";

const smooth = k => k * k * (3 - 2 * k);

// Delar som rörs (leder och namngivna delar i models.js). Varje rörelse sätter delarnas läge som
// vila + ändring, så att figuren alltid kan återgå till vila.
function joint(model, name) {
  const m = motionOf(model);
  if (!(name in m.parts)) {
    const o = model.getObjectByName(name);
    if (o) o.userData.rest = { rot: o.rotation.clone(), pos: o.position.clone() };
    m.parts[name] = o ?? null;
  }
  return m.parts[name];
}
const turn = (model, name, axis, delta) => { const o = joint(model, name); if (o) o.rotation[axis] = o.userData.rest.rot[axis] + delta; };
const lift = (model, name, dy) => { const o = joint(model, name); if (o) o.position.y = o.userData.rest.pos.y + dy; };
function restPose(model) {
  for (const o of Object.values(motionOf(model).parts)) {
    if (!o) continue;
    o.rotation.copy(o.userData.rest.rot); o.position.copy(o.userData.rest.pos);
  }
}
// Kliv: benen pendlar i otakt, ett helt steg på rörelsen (k från 0 till 1)
function stride(model, k, amount) {
  const s = Math.sin(2 * Math.PI * k) * amount;
  turn(model, "legL", "x", s); turn(model, "legR", "x", -s);
  return s;
}
// Rörelse i tre delar: 0 → a (till), b (håll) → 1 (tillbaka), med mjuka övergångar
const phase3 = (k, a, b) => (k < a ? smooth(k / a) : k < b ? 1 : 1 - smooth((k - b) / (1 - b)));

// Procedurfigurernas rörelser, unika per figur. Engångsrörelser (walk, attack) får k från 0 till 1
// under förflyttningen i animate.js (hoppet fram, utfallet); pågående (work) får tiden t i
// sekunder och seed, som sprider takten mellan figurer. Framåt = +z (rotation.x > 0 lutar framåt).
const PROCEDURAL = {
  // Grottmänniskan: stora kliv med fri arm som pendlar och klubban som gungar på axeln; vid anfall
  // lyfts klubban bakåt över huvudet och slås ned framför sig när utfallet är som längst.
  warrior: {
    walk(model, k) {
      const s = stride(model, k, 0.55);
      turn(model, "armL", "x", -s * 0.8);
      turn(model, "armR", "x", Math.sin(4 * Math.PI * k) * 0.12);
      turn(model, "body", "z", Math.sin(2 * Math.PI * k) * 0.06);
    },
    attack(model, k) {
      // 0–0,3 lyft bakåt, 0,3–0,45 slag framåt, håll, sedan tillbaka
      const club = k < 0.3 ? -1.5 * smooth(k / 0.3)
        : k < 0.45 ? -1.5 + 2.6 * smooth((k - 0.3) / 0.15)
        : 1.1 * (1 - smooth(Math.max(0, k - 0.6) / 0.4));
      turn(model, "armR", "x", club);
      turn(model, "armL", "x", -0.7 * phase3(k, 0.3, 0.6));          // fria armen bakåt som motvikt
      turn(model, "body", "x", k < 0.3 ? -0.12 * smooth(k / 0.3) : 0.22 * phase3(k, 0.45, 0.6));   // svank, sedan framåt
      turn(model, "legL", "x", 0.35 * phase3(k, 0.4, 0.6));          // kliv fram i slaget
      turn(model, "legR", "x", -0.25 * phase3(k, 0.4, 0.6));
    },
  },
  // Spjutmannen (Gustafs önskemål 2026-12-16): går som krigaren; vid anfall fälls spjutet framåt, dras tillbaka och stöts
  // mot fienden när utfallet är som längst, med ett kliv fram.
  spearman: {
    walk(model, k) {
      const s = stride(model, k, 0.5);
      turn(model, "armL", "x", -s * 0.6);
      turn(model, "armR", "x", Math.sin(4 * Math.PI * k) * 0.08);
    },
    attack(model, k) {
      const level = phase3(k, 0.25, 0.7);                                            // spjutet fälls till vågrätt
      const thrust = k < 0.3 ? -0.06 * smooth(k / 0.3)                                  // drar tillbaka
        : k < 0.42 ? -0.06 + 0.16 * smooth((k - 0.3) / 0.12)                            // stöter fram
        : 0.1 * (1 - smooth(Math.max(0, k - 0.6) / 0.4));
      turn(model, "armR", "x", 1.45 * level);
      const arm = joint(model, "armR");
      if (arm) arm.position.z = arm.userData.rest.pos.z + thrust;
      turn(model, "body", "x", k < 0.3 ? -0.08 * smooth(k / 0.3) : 0.18 * phase3(k, 0.42, 0.6));
      turn(model, "legL", "x", 0.35 * phase3(k, 0.35, 0.6));
      turn(model, "legR", "x", -0.25 * phase3(k, 0.35, 0.6));
    },
  },
  // Bågskytten: lätta steg med bågen i handen; när den skjuter lyfts bågen och siktar framåt, och
  // efter skottet (k ≈ 0,45, då pilen släpps – se shoot i animate.js) fjädrar den tillbaka.
  archer: {
    walk(model, k) {
      stride(model, k, 0.45);
      turn(model, "bow", "z", Math.sin(4 * Math.PI * k) * 0.06);
    },
    attack(model, k) {
      const aim = phase3(k, 0.3, 0.55);
      // armen med bågen lyfts rakt fram och bågen hålls lodrät; vänster hand spänner strängen
      turn(model, "armR", "x", -0.85 * aim);
      turn(model, "bow", "x", 0.75 * aim);
      turn(model, "armL", "x", -1.0 * aim);
      const recoil = k > 0.45 && k < 0.65 ? Math.sin(Math.PI * (k - 0.45) / 0.2) : 0;
      turn(model, "body", "x", -0.1 * aim + 0.12 * recoil);   // lutar bakåt när den spänner, rycker fram vid skottet
      turn(model, "legL", "x", 0.25 * aim); turn(model, "legR", "x", -0.15 * aim);   // stadig ställning
    },
  },
  // Arbetaren: korta, lugna steg med hackan som gungar på axeln; i arbete hugger han i marken.
  worker: {
    walk(model, k) {
      stride(model, k, 0.4);
      turn(model, "tool", "x", Math.sin(4 * Math.PI * k) * 0.1);
      lift(model, "tool", Math.abs(Math.sin(2 * Math.PI * k)) * 0.008);
    },
    // hackan lyfts långsamt och slås ned framför arbetaren, och ett litet dammoln yr upp vid hugget; han lutar sig
    // bakåt när hackan lyfts och framåt i hugget (Gustafs önskemål 2026-12-11)
    work: {
      loop(model, t, seed) {
        const tool = joint(model, "tool"), dust = model.getObjectByName("dust");
        if (!tool) return;
        const p = (t * 0.9 + seed * 0.37) % 1;
        // 0–0,7: lyfts bakåt; 0,7–0,82: slås ned; sedan vilar den i marken (ingen hoppa när varvet börjar om)
        tool.rotation.x = p < 0.7 ? 1.05 - 1.85 * smooth(p / 0.7)
          : p < 0.82 ? -0.8 + 1.85 * ((p - 0.7) / 0.12) : 1.05;
        const lean = p < 0.7 ? 0.3 - 0.48 * smooth(p / 0.7) : p < 0.82 ? -0.18 + 0.48 * ((p - 0.7) / 0.12) : 0.3;
        turn(model, "body", "x", lean);
        if (dust) {
          const d = p >= 0.8 ? (p - 0.8) / 0.2 : -1;
          dust.material.opacity = d < 0 ? 0 : 0.75 * (1 - d);
          dust.scale.setScalar(d < 0 ? 0.3 : 0.4 + 1.1 * d);
          dust.position.y = 0.04 + (d < 0 ? 0 : 0.05 * d);
        }
      },
    },
  },
  // Bosättaren: gubben kliver och drar, hjulen rullar och flaket skumpar.
  settler: {
    walk(model, k) {
      stride(model, k, 0.45);
      const wheel = Math.PI * smooth(k);   // ett halvt varv per ruta (åttakantiga hjul: syns inte när det börjar om)
      model.traverse(o => { if (o.name === "wheel") { o.userData.rest ??= { rot: o.rotation.clone(), pos: o.position.clone() }; o.rotation.x = o.userData.rest.rot.x + wheel; } });
      lift(model, "cart", Math.abs(Math.sin(3 * Math.PI * k)) * 0.012);
      turn(model, "body", "x", 0.08 * Math.sin(Math.PI * k));   // lutar sig fram i dragningen
    },
  },
};

// Rörelser som alla figurtyper har (om figurtypen inte har en egen): "raze" – figuren svingar en brinnande
// fackla fram och tillbaka framför sig medan lågan fladdrar och gnistor stiger (Gustafs önskemål 2026-12-07;
// facklan läggs på av addTorch i models.js, som säger vilken led som håller den).
const GENERIC = {
  raze: {
    loop(model, t, seed) {
      const a = 2 * Math.PI * (t * 0.85 + seed * 0.37);
      const arm = model.userData.torchJoint ?? "torchArm";
      // facklans topp svingar fram och tillbaka (Gustafs önskemål 2026-12-11; förut en cirkel med vridning av kroppen)
      turn(model, arm, "x", -0.05 + 0.55 * Math.sin(a));
      model.traverse(o => {
        if (o.name === "flame") o.scale.set(1 + 0.12 * Math.sin(t * 13 + seed), 1 + 0.25 * Math.sin(t * 17 + seed * 2) * Math.sin(t * 5.3), 1 + 0.12 * Math.cos(t * 11 + seed));
        else if (o.name === "ember") {
          const ph = (t * 1.3 + o.userData.k / 3 + seed * 0.21) % 1;
          o.position.set(0.03 * Math.sin(7 * ph + o.userData.k * 2), 0.32 + 0.2 * ph, 0.03 * Math.cos(5 * ph + o.userData.k));
          o.scale.setScalar(1 - ph);
        }
      });
    },
  },
};

const active = new Set();   // figurer med en pågående rörelse eller modellfilsanimation

const motionOf = model => (model.userData.motion ??= { loop: "idle", seed: 0, mixer: null, actions: new Map(), once: null, parts: {} });
const procedural = (model, name) => PROCEDURAL[model.userData.type]?.[name] ?? GENERIC[name];

// Modellfilens animation för rörelsen (null om figuren är en procedurfigur eller saknar den)
function clipAction(model, name) {
  const m = motionOf(model);
  if (m.actions.has(name)) return m.actions.get(name);
  const clipName = unitLook(model.userData.type, model.userData.civ).clips?.[name];
  const clip = clipName && model.userData.clips ? THREE.AnimationClip.findByName(model.userData.clips, clipName) : null;
  let action = null;
  if (clip) {
    m.mixer ??= new THREE.AnimationMixer(model);
    action = m.mixer.clipAction(clip);
  }
  m.actions.set(name, action);
  return action;
}

// Pågående rörelse: "idle", "work" eller "raze". seed: sprider takten mellan figurer.
export function setLoop(model, name, seed = 0) {
  const m = motionOf(model);
  m.loop = name; m.seed = seed;
  const action = clipAction(model, name);
  for (const [n, a] of m.actions) if (a && n !== name && a !== m.once) a.fadeOut(0.2);
  if (action) action.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play();
  if (action || procedural(model, name)) active.add(model);
}

// En rörelse som spelas en gång: "walk" eller "attack" (ms: hur länge förflyttningen pågår).
// Hoppet fram och utfallet (animate.js) sker ändå; rörelsen här är armar, ben och hjul ovanpå.
export function playOnce(model, name, ms) {
  const m = motionOf(model);
  const action = clipAction(model, name);
  if (!action) {
    const fn = procedural(model, name);
    if (!fn) return;
    m.once = { fn, ms, start: null };   // procedurrörelse: körs av updateMotions
    active.add(model);
    return;
  }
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
    if (m.mixer) { m.mixer.update(dt); continue; }
    if (m.once?.fn) {   // engångsrörelse för procedurfigur
      m.once.start ??= t;
      const k = Math.min(1, (t - m.once.start) / (m.once.ms / 1000));
      m.once.fn(model, k);
      if (k >= 1) { m.once = null; restPose(model); }
      continue;
    }
    procedural(model, m.loop)?.loop(model, t, m.seed);
  }
}
