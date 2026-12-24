// Grundscenen: renderare, kamera med kartstyrning, ljus, hav och animationsloop.
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { COLORS, tone, material } from "./palette.js";
import { SEA_LEVEL } from "./terrain.js";
import { bendFor, bendOff, toScreen, aimRay } from "./bend.js";

const S = COLORS.scene;   // färger i palette.js

// Startar 3D-grafiken. På Android kan webbläsaren neka en stund ("Error creating WebGL context"), t.ex. när sidan laddas om efter
// att ha legat i bakgrunden (fel rättat 2026-12-19). Då görs fler försök, de sista utan kantutjämning, som kräver mindre minne.
const START_WAITS = [0, 400, 1200, 2500, 4000];   // ms före varje försök
export async function startRenderer(waits = START_WAITS) {
  for (const [k, ms] of waits.entries()) {
    if (ms) await new Promise(resolve => setTimeout(resolve, ms));
    try {
      const renderer = new THREE.WebGLRenderer({ antialias: k < 3, stencil: true });   // stencil: gränser ritas inte genom figurer
      // lämna tillbaka grafikminnet direkt när sidan stängs eller laddas om (inte när webbläsaren bara lägger undan den)
      addEventListener("pagehide", e => { if (!e.persisted) renderer.forceContextLoss(); });
      return renderer;
    } catch (err) { console.warn("3D-grafiken startade inte, försök", k + 1, err); }
  }
  throw Object.assign(new Error("webbläsaren kunde inte starta 3D-grafiken. Stäng webbläsaren helt och öppna spelet igen."), { plain: true });
}

// Fasta skuggor (Gustafs beslut 2026-12-23): ritas en gång och sedan bara när något fast på kartan har ändrats (shadowsChanged), inte i
// varje bild som före v0.736, då de stod för fyra av fem ritanrop. VSM: skuggans mjuka kant räknas ut när den ritas, så att varje bildpunkt
// bara behöver läsa skuggan en gång. Enheter som står på en ruta räknas med; de som rör sig har ingen skugga (setStanding i models.js).

export function createScene(container, renderer) {
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let shadowsDirty = true;
  renderer.domElement.addEventListener("webglcontextrestored", () => { shadowsDirty = true; });   // grafikminnet tömt, t.ex. i bakgrunden på mobilen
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
  }

  scene.add(new THREE.HemisphereLight(S.skyLight, S.groundLight, 1.25));
  const sun = new THREE.DirectionalLight(S.sun, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // Havet utanför kartan: en stor, stilla, tät yta i det djupa havets färg (vattenrutorna på kartan
  // är egna rutor strax ovanför, Gustafs beslut 2026-12-03). Många små rutor, så att den kan välva sig (bend.js)
  const time = { value: 0 };   // speltid för frameHooks
  const seaMat = material(S.sea, "water");
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420, 140, 140), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA_LEVEL;
  sea.receiveShadow = true;
  scene.add(sea);
  const seaFloor = new THREE.Mesh(new THREE.PlaneGeometry(420, 420, 140, 140), material(S.seaFloor, "ground", { roughness: 1, flatShading: false }));
  seaFloor.rotation.x = -Math.PI / 2;
  seaFloor.position.y = -0.3;
  scene.add(seaFloor);

  // Kameran stannar över kartan. På en karta som går runt (setWrap) får den gå hur långt som
  // helst öster–väster; bara norr–söder har en kant.
  // Kameran flyttas lika mycket som punkten den tittar på: vid kanten tar det bara stopp, vinkeln ändras inte (Gustafs önskemål 2026-12-23).
  const EDGE_INSET = 0.17;
  let bounds = 12, wrap = null;
  const clampTarget = () => {
    const t = controls.target, { x, z } = t;
    if (wrap) {
      // stannar en bit före kanten, mer ju längre ut man är: då tar polen aldrig mer än ungefär en tredjedel av skärmen
      const edge = Math.max(wrap.halfZ * 0.3, wrap.halfZ - camera.position.distanceTo(t) * EDGE_INSET);
      t.z = Math.max(-edge, Math.min(edge, t.z));
    } else {
      const d = Math.hypot(t.x, t.z);
      if (d > bounds) { t.x *= bounds / d; t.z *= bounds / d; }
    }
    t.y = 0.3;
    camera.position.x += t.x - x;
    camera.position.z += t.z - z;
  };
  controls.addEventListener("change", clampTarget);

  // Anpassar ljus och skuggor till kartans storlek
  // half: halva kartans bredd och djup { x, z }
  function fitToMap(extent, half = { x: extent, z: extent }) {
    bounds = extent;
    // hur långt man kan zooma ut, och dimma som tonar havet mot himlen bortom det
    controls.maxDistance = extent * 3.2;
    scene.fog.near = controls.maxDistance * 1.15;
    scene.fog.far = scene.fog.near * 2.4;
    const e = extent + 2, sc = sun.shadow.camera;
    sun.position.set(-0.55 * e, 1.2 * e, 0.6 * e);
    // skuggkameran ligger rätt mot kartans sidor och sitter tätt runt den, så att upplösningen räcker längre
    sc.up.set(0, 0, -1);
    sc.position.copy(sun.position);
    sc.lookAt(0, 0, 0);
    sc.updateMatrixWorld();
    const toLight = sc.matrixWorld.clone().invert(), box = new THREE.Box3(), corner = new THREE.Vector3();
    for (const x of [-1, 1]) for (const y of [0, 1.6]) for (const z of [-1, 1]) box.expandByPoint(corner.set(x * (half.x + 1), y, z * (half.z + 1)).applyMatrix4(toLight));
    Object.assign(sc, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: Math.max(0.1, -box.max.z - 1), far: 1 - box.min.z });
    sc.updateProjectionMatrix();
    shadowsDirty = true;
  }

  // Karta som går runt öster–väster: { width (ett varv i världen), halfZ }, eller null
  function setWrap(w) { wrap = w; }

  let aimed = false;   // har lookAt riktat kameran någon gång
  function lookAt(x, z, distance = 15) {
    trip = null;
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

  // Glider lugnt till (x, z), kortaste vägen runt jorden. Avbryts när man tar i kartan
  let trip = null;
  function travel(x, z) {
    let dx = x - controls.target.x;
    if (wrap) dx -= Math.round(dx / wrap.width) * wrap.width;
    const dz = z - controls.target.z;
    trip = { dx, dz, k: 0, t: 0, time: Math.min(1.2, 0.55 + Math.hypot(dx, dz) * 0.025) };
  }
  function stepTrip(dt) {
    if (!trip) return;
    trip.t = Math.min(1, trip.t + Math.min(dt, 0.05) / trip.time);
    const k = trip.t * trip.t * (3 - 2 * trip.t), part = k - trip.k;
    trip.k = k;
    controls.target.x += trip.dx * part; controls.target.z += trip.dz * part;
    camera.position.x += trip.dx * part; camera.position.z += trip.dz * part;
    if (trip.t >= 1) trip = null;
  }
  for (const type of ["pointerdown", "wheel"]) renderer.domElement.addEventListener(type, () => { trip = null; }, { passive: true });

  // Flytta blicken till (x, z) utan att ändra avstånd eller vinkel
  function panTo(x, z) {
    trip = null;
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
    forward.subVectors(controls.target, camera.position).setY(0).normalize();
    right.set(-forward.z, 0, forward.x);
    const speed = camera.position.distanceTo(controls.target) * 0.9 * Math.min(dt, 0.05);   // längre ut går fortare
    const len = Math.hypot(f, r);
    const dx = (forward.x * f + right.x * r) / len * speed, dz = (forward.z * f + right.z * r) / len * speed;
    controls.target.x += dx; controls.target.z += dz;
    camera.position.x += dx; camera.position.z += dz;
    clampTarget();
  }

  const frameHooks = [];
  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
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
  // Välvd karta (bend.js): kulan följer kameran, även när världen ritas en gång till bredvid
  let curved = true;
  // Hur kameran är vänd (facePoles i terrain.js). Med is vid polerna ses himlen bortom dem på den välvda kartan, inte havet
  const gaze = new THREE.Vector3();
  function facePoles(terrain) {
    gaze.subVectors(controls.target, camera.position).setY(0).normalize();
    const halfWidth = camera.position.distanceTo(controls.target) * Math.tan(camera.fov * Math.PI / 360) * camera.aspect * 1.6;   // ungefär, borta vid polen
    sea.visible = seaFloor.visible = !(terrain.facePoles(gaze.z, halfWidth) && curved);
  }
  function draw() {
    if (curved) bendFor(camera);
    renderer.render(scene, camera);
    bendOff();
  }
  function renderWrapped() {
    const half = wrap.width / 2, tx = controls.target.x;
    // ungefär hur långt åt sidan kameran ser, med marginal
    const reach = camera.position.distanceTo(controls.target) * Math.max(1, camera.aspect) * 1.1 + 3;
    renderer.autoClear = false;
    renderer.clear();
    draw();
    // en bakgrundsfärg får three.js att rensa bilden vid varje ritning, så den tas bort under
    // de extra ritningarna
    const bg = scene.background;
    scene.background = null;
    for (const off of [wrap.width, -wrap.width]) {
      if (off > 0 ? tx - reach > -half + 1 : tx + reach < half - 1) continue;
      camera.position.x += off;
      camera.updateMatrixWorld();
      draw();
      camera.position.x -= off;
      camera.updateMatrixWorld();
    }
    scene.background = bg;
  }

  const clock = new THREE.Clock();
  let paused = false;   // jordgloben täcker hela skärmen: kartan ritas inte under tiden
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    if (paused) return;
    time.value += dt;
    keyPan(dt);
    stepTrip(dt);
    if (wrap) wrapCamera();
    controls.update();
    for (const f of frameHooks) f(dt, time.value);
    if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
    if (wrap) renderWrapped();
    else {
      renderer.autoClear = true;
      draw();
    }
  });

  return { setPaused: on => { paused = on; }, shadowsChanged: () => { shadowsDirty = true; }, THREE, renderer, scene, camera, controls, fitToMap, setWrap, lookAt, panTo, travel, getOrbit, setOrbit,
    facePoles, setCurved: on => { curved = on; }, toScreen: v => curved ? toScreen(v, camera) : v.project(camera), aim: ray => { if (curved) aimRay(ray, camera); }, onFrame: f => frameHooks.push(f),
    get wrapWidth() { return wrap?.width ?? 0; } };
}
