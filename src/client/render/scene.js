// Grundscenen: renderare, kamera med kartstyrning, ljus, hav och animationsloop.
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { COLORS, tone, material } from "./palette.js";
import { SEA_LEVEL } from "./terrain.js";
import { wake, isAwake, isMoving } from "./activity.js";

// Bildfrekvens (Gustafs önskemål 2026-12-07, för batteriet): för fullt när något rör sig (30 bilder/s på pekskärm,
// 60 med mus), annars 10 bilder/s. Skuggorna (kartan är fast, solens skuggkamera täcker den) räknas om i varje bild
// bara när pjäser rör sig, annars fyra gånger i sekunden (viloanimationer). Se activity.js.
const TOUCH = matchMedia("(pointer: coarse)").matches;
const FAST = 1 / (TOUCH ? 30 : 60), SLOW = 1 / 10, SHADOW_EVERY = 0.25;

const S = COLORS.scene;   // färger i palette.js

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true })   // stencil: gränser ritas inte genom figurer;
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const sky = new THREE.Color(tone(S.sky));
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 38, 95);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
  camera.position.set(0, 16, 14);

  // Karta: ett finger/vänster musknapp flyttar, höger musknapp vrider. Att nypa med två fingrar
  // zoomar bara (inget vridande eller vinklande; Gustafs beslut 2026-12-03, se pinchZoom nedan) –
  // på mobilen vrids och vinklas kameran med reglagen till vänster (setOrbit). På datorn flyttar
  // även W/A/S/D (se keyPan nedan).
  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.screenSpacePanning = false;
  controls.minDistance = 5;
  controls.maxDistance = 40;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 0.9;   // inte för lågt: då syns horisonten och kartans andra varv
  controls.zoomToCursor = true;
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: -1 };   // två fingrar sköts av pinchZoom

  // Nyp: avståndet mellan fingrarna ändrar bara kamerans avstånd till målet
  const touches = new Map();
  let pinch = null;
  const fingerGap = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  renderer.domElement.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch") return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) pinch = { gap: fingerGap(), dist: camera.position.distanceTo(controls.target) };
  });
  renderer.domElement.addEventListener("pointermove", e => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || touches.size !== 2) return;
    const dist = Math.min(controls.maxDistance, Math.max(controls.minDistance, pinch.dist * pinch.gap / fingerGap()));
    const offset = camera.position.clone().sub(controls.target).setLength(dist);
    camera.position.copy(controls.target).add(offset);
  });
  const lift = e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
  renderer.domElement.addEventListener("pointerup", lift);
  renderer.domElement.addEventListener("pointercancel", lift);
  // rör man vid kartan ritas den för fullt en stund (även musens rörelse, för markeringen under muspekaren)
  for (const type of ["pointerdown", "pointermove", "pointerup", "wheel"]) renderer.domElement.addEventListener(type, () => wake(0.6), { passive: true });

  // Kamerans vridning (kring höjdaxeln) och vinkel (från lodrätt), för reglagen på mobilen
  const orbitSph = new THREE.Spherical(), orbitOff = new THREE.Vector3();
  function getOrbit() {
    orbitSph.setFromVector3(orbitOff.copy(camera.position).sub(controls.target));
    return { azimuth: orbitSph.theta, polar: orbitSph.phi, minPolar: controls.minPolarAngle, maxPolar: controls.maxPolarAngle };
  }
  function setOrbit({ azimuth, polar }) {
    orbitSph.setFromVector3(orbitOff.copy(camera.position).sub(controls.target));
    if (azimuth != null) orbitSph.theta = azimuth;
    if (polar != null) orbitSph.phi = Math.min(controls.maxPolarAngle, Math.max(controls.minPolarAngle, polar));
    camera.position.copy(controls.target).add(orbitOff.setFromSpherical(orbitSph));
    controls.update();
    wake(0.6);
  }

  scene.add(new THREE.HemisphereLight(S.skyLight, S.groundLight, 1.25));
  const sun = new THREE.DirectionalLight(S.sun, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // Havet utanför kartan: en stor, stilla, tät yta i det djupa havets färg (vattenrutorna på kartan
  // är egna rutor strax ovanför, Gustafs beslut 2026-12-03)
  const time = { value: 0 };   // speltid för frameHooks
  const seaMat = material(S.sea, "water");
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA_LEVEL;
  sea.receiveShadow = true;
  scene.add(sea);
  const seaFloor = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), material(S.seaFloor, "ground", { roughness: 1, flatShading: false }));
  seaFloor.rotation.x = -Math.PI / 2;
  seaFloor.position.y = -0.3;
  scene.add(seaFloor);

  // Kameran stannar över kartan. På en karta som går runt (setWrap) får den gå hur långt som
  // helst öster–väster; bara norr–söder har en kant.
  let bounds = 12, wrap = null;
  const clampTarget = () => {
    const t = controls.target;
    if (wrap) {
      t.z = Math.max(-wrap.halfZ, Math.min(wrap.halfZ, t.z));
    } else {
      const d = Math.hypot(t.x, t.z);
      if (d > bounds) { t.x *= bounds / d; t.z *= bounds / d; }
    }
    t.y = 0.3;
  };
  controls.addEventListener("change", clampTarget);

  // Anpassar ljus och skuggor till kartans storlek
  function fitToMap(extent) {
    bounds = extent;
    // hur långt man kan zooma ut, och dimma som tonar havet mot himlen bortom det
    controls.maxDistance = extent * 3.2;
    scene.fog.near = controls.maxDistance * 1.15;
    scene.fog.far = scene.fog.near * 2.4;
    const e = extent + 2, sc = sun.shadow.camera;
    sun.position.set(-0.55 * e, 1.2 * e, 0.6 * e);
    Object.assign(sc, { left: -e, right: e, top: e, bottom: -e, near: 0.5, far: e * 4 });
    sc.updateProjectionMatrix();
  }

  // Karta som går runt öster–väster: { width (ett varv i världen), halfZ }, eller null
  function setWrap(w) { wrap = w; }

  let aimed = false;   // har lookAt riktat kameran någon gång
  function lookAt(x, z, distance = 15) {
    wake(0.6);
    // smala skärmar (mobil på höjden) behöver backa längre för att se lika mycket i sidled
    distance *= Math.min(1.5, Math.max(1, 1 / (camera.aspect * 1.5)));
    // behåller kamerans vridning och vinkel som spelaren ställt in (Gustafs beslut 2026-12-04);
    // bara första gången, innan kameran har riktats, används grundvinkeln
    const dir = camera.position.clone().sub(controls.target);
    if (!aimed || dir.lengthSq() < 1e-6) dir.set(0, 0.78, 0.62);
    aimed = true;
    controls.target.set(x, 0.3, z);
    camera.position.copy(controls.target).add(dir.setLength(distance));
    controls.update();
  }

  // Flytta blicken till (x, z) utan att ändra avstånd eller vinkel
  function panTo(x, z) {
    wake(0.4, true);   // följer en pjäs som går
    const dx = x - controls.target.x, dz = z - controls.target.z;
    controls.target.x += dx; controls.target.z += dz;
    camera.position.x += dx; camera.position.z += dz;
  }

  // Tangentbord: W/A/S/D flyttar kameran framåt, åt vänster, bakåt och åt höger (sett från kameran)
  const held = new Set();
  const PAN_KEYS = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
  const typing = el => el && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName));
  addEventListener("keydown", e => {
    if (!PAN_KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (!container.getClientRects().length) return;   // spelet syns inte
    held.add(e.code);
    e.preventDefault();
  });
  addEventListener("keyup", e => held.delete(e.code));
  addEventListener("blur", () => held.clear());
  const forward = new THREE.Vector3(), right = new THREE.Vector3();
  function keyPan(dt) {
    if (!held.size) return;
    let f = 0, r = 0;
    for (const k of held) { f += PAN_KEYS[k][1]; r += PAN_KEYS[k][0]; }
    if (!f && !r) return;
    wake(0.3);
    forward.subVectors(controls.target, camera.position).setY(0).normalize();
    right.set(-forward.z, 0, forward.x);
    const speed = camera.position.distanceTo(controls.target) * 0.9 * Math.min(dt, 0.05);   // längre ut går fortare
    const len = Math.hypot(f, r);
    const dx = (forward.x * f + right.x * r) / len * speed, dz = (forward.z * f + right.z * r) / len * speed;
    const before = controls.target.clone();
    controls.target.x += dx; controls.target.z += dz;
    clampTarget();
    camera.position.x += controls.target.x - before.x;
    camera.position.z += controls.target.z - before.z;
  }

  const frameHooks = [];
  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    wake(0.5);
  };
  new ResizeObserver(resize).observe(container);
  resize();

  // Runt jorden: när blicken passerar kartans kant hoppar kameran ett varv, så att den alltid
  // står över kartan. Nära kanten ritas världen en gång till bredvid (kameran flyttas ett varv
  // och scenen ritas igen ovanpå), så att det ser ut som en sammanhängande jordglob.
  function wrapCamera() {
    const half = wrap.width / 2;
    const shift = controls.target.x > half ? -wrap.width : controls.target.x < -half ? wrap.width : 0;
    if (!shift) return;
    controls.target.x += shift;
    camera.position.x += shift;
  }
  function renderWrapped() {
    const half = wrap.width / 2, tx = controls.target.x;
    // ungefär hur långt åt sidan kameran ser, med marginal
    const reach = camera.position.distanceTo(controls.target) * Math.max(1, camera.aspect) * 1.1 + 3;
    renderer.autoClear = false;
    renderer.clear();
    renderer.render(scene, camera);
    // en bakgrundsfärg får three.js att rensa bilden vid varje ritning, så den tas bort under
    // de extra ritningarna
    const bg = scene.background;
    scene.background = null;
    for (const off of [wrap.width, -wrap.width]) {
      if (off > 0 ? tx - reach > -half + 1 : tx + reach < half - 1) continue;
      camera.position.x += off;
      camera.updateMatrixWorld();
      renderer.render(scene, camera);
      camera.position.x -= off;
      camera.updateMatrixWorld();
    }
    scene.background = bg;
  }

  // kameran som glider efter (dämpning) säger till med change: rita för fullt så länge
  controls.addEventListener("change", () => wake(0.3));
  const clock = new THREE.Clock();
  let sinceFrame = 0, sinceShadow = SHADOW_EVERY;
  renderer.shadowMap.autoUpdate = false;
  renderer.setAnimationLoop(() => {
    const d = clock.getDelta();
    sinceFrame += d; sinceShadow += d;
    if (sinceFrame < (isAwake() || held.size ? FAST : SLOW) - 0.004) return;   // hoppa över den här bilden
    const dt = Math.min(sinceFrame, 0.25);
    sinceFrame = 0;
    time.value += dt;
    keyPan(dt);
    if (wrap) wrapCamera();
    controls.update();
    for (const f of frameHooks) f(dt, time.value);
    if (isMoving() || sinceShadow >= SHADOW_EVERY) { renderer.shadowMap.needsUpdate = true; sinceShadow = 0; }
    if (wrap) renderWrapped();
    else {
      renderer.autoClear = true;
      renderer.render(scene, camera);
    }
  });

  return { THREE, renderer, scene, camera, controls, fitToMap, setWrap, lookAt, panTo, getOrbit, setOrbit, onFrame: f => frameHooks.push(f),
    get wrapWidth() { return wrap?.width ?? 0; } };
}
