// Fristående test (Gustafs önskemål 2026-12-23): spelets riktiga karta och gränssnitt, men marken välver sig bort mot en horisont. Reglerna
// körs i webbläsaren: ingen server, inget konto, inget sparas. Spelet använder inget härifrån. Mappen valvd/ kan tas bort efter testet.
//
// Så funkar välvningen: spelet räknar med en platt karta precis som vanligt. Först när bilden ritas läggs varje punkt på en kula som
// nuddar marken mitt i bilden (i skuggprogrammet för alla material). Tryck och skyltar räknas om åt andra hållet. Skuggorna ritas platt.
import * as THREE from "three";

const bend = { value: 1 };   // styrkan, 0 = platt
const NEAR = 1 / 60, FAR = 1 / 13, NEAR_D = 8, FAR_D = 40, MAX = 2.4;   // 1/kulans radie nära och långt ut, och hur långt runt kulan man ritar
const BEND = /* glsl */`
  if (bend > 0.0 && projectionMatrix[2][3] != 0.0) {
    vec4 wp = bentFrom;
    vec3 bCam = -(viewMatrix[3].xyz * mat3(viewMatrix)), bFwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    float bDist = -bCam.y / min(bFwd.y, -0.05);
    vec2 bMid = bCam.xz + bFwd.xz * bDist, bOff = wp.xz - bMid;
    float bLen = length(bOff), bK = bend * mix(${NEAR.toFixed(5)}, ${FAR.toFixed(5)}, smoothstep(${NEAR_D.toFixed(1)}, ${FAR_D.toFixed(1)}, bDist)), bR = 1.0 / bK;
    if (bLen > 0.0001) {
      float bA = min(bLen * bK, ${MAX.toFixed(2)}), bH = bR + wp.y;
      wp.xz = bMid + bOff / bLen * bH * sin(bA);
      wp.y = bH * cos(bA) - bR;
    }
    mvPosition = viewMatrix * wp;
  }`;
THREE.ShaderChunk.common += "\nuniform float bend;\n";
const one = (text, from, to) => { if (!text.includes(from)) throw new Error("three.js har ändrats: " + from); return text.replace(from, to); };
THREE.ShaderChunk.project_vertex = one(THREE.ShaderChunk.project_vertex, "mvPosition = modelViewMatrix * mvPosition;", `vec4 bentFrom = modelMatrix * mvPosition;\nmvPosition = modelViewMatrix * mvPosition;${BEND}`);
THREE.ShaderLib.sprite.vertexShader = one(THREE.ShaderLib.sprite.vertexShader, "vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );", `vec4 bentFrom = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );\nvec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );${BEND}`);
// alla material får styrkan, även de som har en egen onBeforeCompile (gränserna)
Object.defineProperty(THREE.Material.prototype, "onBeforeCompile", { configurable: true,
  get() { const own = this._own, f = (s, r) => { s.uniforms.bend = bend; own?.call(this, s, r); }; f.toString = () => String(own); return f; },
  set(f) { this._own = f; } });

// Samma välvning i JavaScript: kameran ger mitten och radien
const F = new THREE.Vector3(), smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function ball(camera) {
  camera.updateMatrixWorld();
  camera.getWorldDirection(F);
  const e = camera.matrixWorld.elements, d = -e[13] / Math.min(F.y, -0.05);
  return { x: e[12] + F.x * d, z: e[14] + F.z * d, R: 1 / (bend.value * (NEAR + (FAR - NEAR) * smooth((d - NEAR_D) / (FAR_D - NEAR_D)))) };
}
function bendPoint(v, b) {
  const dx = v.x - b.x, dz = v.z - b.z, len = Math.hypot(dx, dz);
  if (len < 1e-4) return v;
  const a = Math.min(len / b.R, MAX), h = b.R + v.y;
  return v.set(b.x + dx / len * h * Math.sin(a), h * Math.cos(a) - b.R, b.z + dz / len * h * Math.sin(a));
}
const project = THREE.Vector3.prototype.project;
THREE.Vector3.prototype.project = function (camera) { if (bend.value > 0 && camera.isPerspectiveCamera) bendPoint(this, ball(camera)); return project.call(this, camera); };
// Ett tryck: var strålen träffar kulan, och samma ställe och riktning på den platta kartan
const setFromCamera = THREE.Raycaster.prototype.setFromCamera, UP = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
THREE.Raycaster.prototype.setFromCamera = function (at, camera) {
  setFromCamera.call(this, at, camera);
  if (!(bend.value > 0)) return;
  const b = ball(camera), { origin: o, direction: d } = this.ray, c = new THREE.Vector3(b.x, -b.R, b.z), r = b.R + 0.1, oc = o.clone().sub(c), m = oc.dot(d), q = m * m - oc.lengthSq() + r * r;
  if (q < 0) { o.set(0, 1000, 0); d.set(0, 1, 0); return; }   // himlen
  const t = -m - Math.sqrt(q), n = o.clone().addScaledVector(d, t).sub(c).normalize(), a = Math.acos(Math.min(1, n.y)), side = Math.hypot(n.x, n.z) || 1;
  d.applyQuaternion(turn.setFromUnitVectors(n, UP)).normalize();
  o.set(b.x + n.x / side * a * b.R, 0.1, b.z + n.z / side * a * b.R).addScaledVector(d, -t);
};
// Vad som är i bild avgörs efter välvningen (inte för skuggorna, som ritas platt)
let eye = null, ready = null, lens = null;
const S = new THREE.Sphere(), frustum = THREE.Frustum.prototype, setMatrix = frustum.setFromProjectionMatrix, inside = frustum.intersectsSphere;
THREE.Object3D.prototype.onBeforeRender = function (_r, scene, camera) {
  if (!this.isScene) return;
  if (camera.isPerspectiveCamera) lens = camera;
  eye = bend.value > 0 ? ball(camera) : null;
  if (scene === ready) return;
  ready = scene;
  // havet runt kartan är en enda stor fyrkant: den behöver många punkter för att kunna välva sig
  scene.traverse(o => { if (o.geometry?.type === "PlaneGeometry" && o.geometry.parameters.width > 200) o.geometry = new THREE.PlaneGeometry(180, 180, 150, 150); });
};
frustum.setFromProjectionMatrix = function (m, ...rest) { this.level = m.elements[3] === 0 && m.elements[7] === 0 && m.elements[11] === 0; return setMatrix.call(this, m, ...rest); };
frustum.intersectsSphere = function (s) {
  if (this.level || !eye) return inside.call(this, s);
  if (s.radius > 5) return true;
  S.copy(s); bendPoint(S.center, eye); S.radius = s.radius * 1.2 + 0.2;
  return inside.call(this, S);
};

// ---- Spelets egen sida, utan start och server ----
const doc = new DOMParser().parseFromString(await (await fetch("index.html", { cache: "no-cache" })).text(), "text/html");
for (const s of doc.querySelectorAll("style")) document.head.append(document.importNode(s, true));
for (const s of doc.querySelectorAll("script")) s.remove();
document.body.replaceChildren(...[...doc.body.childNodes].map(n => document.importNode(n, true)));
const $ = id => document.getElementById(id);
$("start").hidden = true;
$("gameView").hidden = false;
const bar = document.createElement("div");
bar.innerHTML = `<style>
  #valv { position: fixed; z-index: 30; left: 50%; transform: translateX(-50%); bottom: calc(6px + env(safe-area-inset-bottom)); display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: rgba(12, 20, 29, .88); font: 600 13px system-ui; white-space: nowrap; }
  #valv button { min-height: 38px; padding: 0 11px; border: 0; border-radius: 10px; background: none; color: #dfe7ec; font: inherit; }
  #valv button.on { background: #f1c15b; color: #1d1a12; }
  #gameView .unitpanel { bottom: calc(62px + env(safe-area-inset-bottom)) !important; margin-bottom: 0 !important; }
  #gameView .replayagain, #gameView .globebtn, #gameView .back.gear { display: none !important; }
</style><div id="valv">${[["0", "Platt"], ["0.5", "Lite"], ["1", "Mer"], ["1.8", "Mest"]].map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join("")}<button type="button" data-all>Hela kartan</button></div>`;
document.body.append(bar);
const setBend = v => { bend.value = Number(v); for (const b of bar.querySelectorAll("[data-v]")) b.classList.toggle("on", Number(b.dataset.v) === bend.value); };
for (const b of bar.querySelectorAll("[data-v]")) b.addEventListener("click", () => setBend(b.dataset.v));

const [G, { gridOf }, V] = await Promise.all([import("../src/shared/game.js"), import("../src/shared/grid.js"), import("../src/client/gameview.js")]);
const { applyAttack } = await import("../src/shared/combat.js").catch(() => ({})), attack = G.applyAttack ?? applyAttack;
const settings = { shape: "continents", size: "medium", players: 2, speed: "medium", tempo: "soon" };
let state = G.createGame({ settings, seed: Number(new URLSearchParams(location.search).get("seed")) || Math.floor(Math.random() * 1e6) }), all = false;
const show = keepCamera => {
  const view = G.playerView(state, 0);
  if (all) { const every = state.map.terrain.map((_, i) => i); Object.assign(view, G.playerView({ ...state, explored: [every, every] }, 0)); view.visible = every; }
  V.showGame({ game: { code: "TEST", status: "active", currentSeat: state.currentSeat, players: [["Du", "#3a7bd5"], ["Motståndaren", "#d8453d"]].map(([name, color], seat) => ({ seat, name, color })), settings }, seat: 0, view, seen: null, replay: null }, { keepCamera });
};
const play = f => { try { state = f(state).state; show(true); } catch (e) { const m = $("gameMsg"); if (m) { m.textContent = e.message; m.hidden = false; setTimeout(() => { m.hidden = true; }, 3500); } else alert(e.message); show(true); } };
bar.querySelector("[data-all]").addEventListener("click", e => { all = !all; e.target.classList.toggle("on", all); show(true); });
await V.prepareView();
V.setActions(new Proxy({
  onMove: (id, q, r, choice = null) => play(s => G.applyMove(s, 0, id, q, r, choice)),
  onFoundCity: id => play(s => G.foundCity(s, 0, id)), onRenameCity: (id, name) => play(s => G.renameCity(s, 0, id, name)),
  onSetBuild: (id, build) => play(s => G.setCityBuild(s, 0, id, build)), onSetCapital: id => play(s => G.setCapital(s, 0, id)),
  onCancelWork: id => play(s => G.cancelWork(s, 0, id)), onDisband: id => play(s => G.disbandUnit(s, 0, id)), onImprove: (id, res) => play(s => G.startImprove(s, 0, id, res)),
  onSetResearch: tech => play(s => G.setResearch(s, 0, tech)), onAttack: (id, q, r, shoot = false) => play(s => attack(s, 0, id, q, r, shoot)),
  onFortify: id => play(s => G.startFortify(s, 0, id)), onSkip: id => play(s => G.skipUnit(s, 0, id)), onEquip: (id, item) => play(s => G.equipUnit(s, 0, id, item)),
  onBuildRoad: (id, kind = "wood") => play(s => G.startRoad(s, 0, id, kind)), onBuildFort: (id, kind = "wood") => play(s => G.startFort(s, 0, id, kind)), onBuildHarbor: id => play(s => G.startHarbor(s, 0, id)),
  onExpandBorder: (id, q, r) => play(s => G.expandBorder(s, 0, id, q, r)), onHarborShore: (tile, q, r) => play(s => G.chooseHarborShore(s, 0, tile, q, r)),
  onTrade: (from, to, res, end = false, count = 1) => play(s => (end ? G.endTrade(s, 0, from, to, res) : G.startTrade(s, 0, from, to, res, count))),
}, { get: (t, k) => t[k] ?? (() => {}) }));
$("endTurn").addEventListener("click", () => {
  if (V.endTurnTodo()) return;
  play(s => { let r = G.endTurn(s, 0); while (r.state.currentSeat !== 0) r = G.endTurn(r.state, r.state.currentSeat); return r; });   // motståndaren står över
});
setBend(1);
show(false);
$("gameLoading").hidden = true;
globalThis.VALVD = { bend, setBend, bendPoint, ball, get state() { return state; }, get camera() { return lens; }, G, gridOf, V };   // för provkörning
