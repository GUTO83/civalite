// Grundscenen: renderare, kamera med kartstyrning, ljus, hav och animationsloop.
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xa9cde3);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 38, 95);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
  camera.position.set(0, 16, 14);

  // Karta: ett finger/vänster musknapp flyttar, två fingrar zoomar och vrider, höger musknapp vrider.
  // På datorn flyttar även W/A/S/D (se keyPan nedan).
  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.screenSpacePanning = false;
  controls.minDistance = 5;
  controls.maxDistance = 40;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 1.12;
  controls.zoomToCursor = true;

  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x5b4a36, 1.25));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // Havet: en stor yta med låga, kantiga vågor (räknas i shadern)
  const time = { value: 0 };
  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x3c8fbf, roughness: 0.35, metalness: 0.05, flatShading: true,
    transparent: true, opacity: 0.82,
  });
  seaMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      transformed.z += 0.035 * sin(uTime * 1.1 + wp.x * 1.7) + 0.025 * sin(uTime * 1.6 + wp.z * 2.3 + wp.x * 0.6);`);
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420, 180, 180), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0.12;
  sea.receiveShadow = true;
  scene.add(sea);
  const seaFloor = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ color: 0x24557a, roughness: 1 }));
  seaFloor.rotation.x = -Math.PI / 2;
  seaFloor.position.y = -0.3;
  scene.add(seaFloor);

  // Kameran stannar över kartan
  let bounds = 12;
  const clampTarget = () => {
    const t = controls.target;
    const d = Math.hypot(t.x, t.z);
    if (d > bounds) { t.x *= bounds / d; t.z *= bounds / d; }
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

  function lookAt(x, z, distance = 15) {
    // smala skärmar (mobil på höjden) behöver backa längre för att se lika mycket i sidled
    distance *= Math.min(1.5, Math.max(1, 1 / (camera.aspect * 1.5)));
    controls.target.set(x, 0.3, z);
    camera.position.set(x, 0.3 + distance * 0.78, z + distance * 0.62);
    controls.update();
  }

  // Flytta blicken till (x, z) utan att ändra avstånd eller vinkel
  function panTo(x, z) {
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
  };
  new ResizeObserver(resize).observe(container);
  resize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    time.value += dt;
    keyPan(dt);
    controls.update();
    for (const f of frameHooks) f(dt, time.value);
    renderer.render(scene, camera);
  });

  return { THREE, renderer, scene, camera, controls, fitToMap, lookAt, panTo, onFrame: f => frameHooks.push(f) };
}
