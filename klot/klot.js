// Fristående test (Gustafs önskemål 2026-12-23): hur känns det att spela på ett klot i stället för den platta kartan? Spelets riktiga regler
// (src/shared) och figurer (src/client/render/models.js), men egen karta och kamera. Kör helt i webbläsaren: ingen server, inget konto, inget
// sparas, och spelet använder inget härifrån. Mappen klot/ kan tas bort när testet är klart.
import * as THREE from "three";
import { createGame, playerView, reachableTiles, applyMove, foundCity, foundCityProblem, endTurn, setCityBuild, citySize, PLAYER_COLORS } from "../src/shared/game.js";
import { gridOf } from "../src/shared/grid.js";
import { makeUnit, makeCityPiece, PLATE_OUT, unitSize, onModelsLoaded, setAfloat } from "../src/client/render/models.js";
import { setLoop, updateMotions } from "../src/client/render/motions.js";

const $ = id => document.getElementById(id), stage = $("stage");
const COLOR = { water: 0x2a6595, coast: 0x3f9fc8, lake: 0x55b0d2, field: 0x9ac463, desert: 0xe3cb86, forest: 0x729f50, hill: 0xaca07a, mountain: 0x918c86, tundra: 0xa9ad86, ice: 0xf0f5f8 };
const HIGH = { water: 0, coast: 0.02, lake: 0.05, hill: 0.14, mountain: 0.16, ice: 0.1 }, LAND = 0.1, UNKNOWN = 0xe3d5b4, UNKNOWN_HIGH = 0.24, CAP = 8 * Math.PI / 180;
const SEAT = 0, FOV = 36;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1));
stage.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200), sun = new THREE.DirectionalLight(0xfff1d8, 2.5);
scene.add(sun, new THREE.HemisphereLight(0xe6f1ff, 0x5b6650, 1.35));

let state, view, grid, P, R, ground = null, tileOf = [], pieces = new THREE.Group(), marks = new THREE.Group(), models = new Map();
let selected = null, reach = new Map(), busy = false;
// Kamerans läge är en fri vridning (turn): dess z pekar på punkten i mitten av bilden, y uppåt i bilden. Så går klotet att rulla åt alla håll,
// även rakt över polerna. vx, vy: farten när man släppt; to: dit kameran är på väg.
const cam = { turn: new THREE.Quaternion(), dist: 10, vx: 0, vy: 0, to: null };
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), spin = new THREE.Quaternion();
const roll = (axis, angle) => cam.turn.multiply(spin.setFromAxisAngle(axis, angle)).normalize();
const facing = (lon, lat) => {   // vridningen med platsen i mitten och norr uppåt
  const up = new THREE.Vector3(...sphere(lon, lat, 1)), east = new THREE.Vector3(Math.cos(lon), 0, -Math.sin(lon));
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, new THREE.Vector3().crossVectors(up, east), up));
};
scene.add(pieces, marks);

// ---- Kartans plats på klotet ----
function project() {
  const zs = Array.from({ length: grid.count }, (_, i) => { const c = grid.coord(i); return grid.pos(c.q, c.r).z; }), a = Math.min(...zs) - 1, b = Math.max(...zs) + 1;
  R = grid.wrapWidth / (2 * Math.PI);   // en ruta vid ekvatorn är lika stor som i spelet
  P = { top: a + 1, bottom: b - 1, lon: x => x / grid.wrapWidth * 2 * Math.PI, lat: z => (0.5 - (z - a) / (b - a)) * (Math.PI - 2 * CAP) };
}
const sphere = (lon, lat, r) => [r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.cos(lon)];
const at = (x, z, h = 0) => sphere(P.lon(x), P.lat(z), R + h);
const tilePos = i => { const c = grid.coord(i); return grid.pos(c.q, c.r); };
const heightOf = i => { const t = view.map.terrain[i]; return t == null ? UNKNOWN_HIGH : HIGH[t] ?? LAND; };
const sizeAt = z => Math.max(0.35, Math.min(0.95, Math.cos(P.lat(z)) * 1.02));   // rutorna smalnar mot polerna: figurerna också
// Ställer en figur på klotet: y utåt, x österut, z söderut (mot kameran)
function stand(model, x, z, h, scale = 1) {
  const lon = P.lon(x), lat = P.lat(z), up = new THREE.Vector3(...sphere(lon, lat, 1)), east = new THREE.Vector3(Math.cos(lon), 0, -Math.sin(lon)), south = new THREE.Vector3().crossVectors(east, up);
  model.position.copy(up).multiplyScalar(R + h);
  model.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, south));
  model.scale.setScalar(scale * sizeAt(z));
  model.userData.level = model.quaternion.clone();
}

// ---- Marken: en enda yta ----
function buildGround() {
  const pos = [], nor = [], col = [], visible = new Set(view.visible);
  tileOf = [];
  let now = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  const tri = (a, b, c, ca, cb = ca, cc = ca, round = false) => {
    if (!round) { A.fromArray(b).sub(N.fromArray(a)); B.fromArray(c).sub(N); N.crossVectors(A, B).normalize(); }
    for (const [p, k] of [[a, ca], [b, cb], [c, cc]]) { pos.push(...p); if (round) { const l = Math.hypot(...p); nor.push(p[0] / l, p[1] / l, p[2] / l); } else nor.push(N.x, N.y, N.z); col.push(k.r, k.g, k.b); }
    tileOf.push(now);
  };
  const owner = new Map(view.cities.flatMap(c => (c.territory ?? []).map(i => [i, c.owner])));
  const ribbon = (x1, z1, x2, z2, w, h, color, n = 3) => {   // smalt band längs marken: flod, gräns
    const len = Math.hypot(x2 - x1, z2 - z1), ox = -(z2 - z1) / len * w, oz = (x2 - x1) / len * w;
    for (let k = 0; k < n; k++) {
      const a = k / n, b = (k + 1) / n, pt = (t, s) => at(x1 + (x2 - x1) * t + s * ox, z1 + (z2 - z1) * t + s * oz, h);
      tri(pt(a, 1), pt(b, 1), pt(b, -1), color, color, color, true); tri(pt(a, 1), pt(b, -1), pt(a, -1), color, color, color, true);
    }
  };
  for (let i = 0; i < grid.count; i++) {
    now = i;
    const t = view.map.terrain[i], p = tilePos(i), h = heightOf(i), dim = t != null && !visible.has(i) ? 0.42 : 1, seed = k => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
    const paint = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(dim * k);
    const mid = paint(t == null ? UNKNOWN : COLOR[t] ?? 0x97bf62, 1.02), rim = paint(t == null ? UNKNOWN : COLOR[t] ?? 0x97bf62, 0.95 - 0.03 * seed(1)), side = paint(t == null ? 0xb8a985 : ["water", "coast", "lake"].includes(t) ? 0x2a6595 : 0x7c6a48);
    const hex = [0, 1, 2, 3, 4, 5].map(k => [p.x + Math.sin(k * Math.PI / 3), p.z - Math.cos(k * Math.PI / 3)]);
    for (let k = 0; k < 6; k++) {
      const [x1, z1] = hex[k], [x2, z2] = hex[(k + 1) % 6];
      tri(at(p.x, p.z, h), at(x2, z2, h), at(x1, z1, h), mid, rim, rim, true);
      tri(at(x1, z1, h), at(x2, z2, h), at(x2, z2, -0.1), side); tri(at(x1, z1, h), at(x2, z2, -0.1), at(x1, z1, -0.1), side);
    }
    const north = Math.abs(p.z - P.top) < 0.01, south = Math.abs(p.z - P.bottom) < 0.01;
    if (north || south) {   // raderna närmast polerna fortsätter ända dit
      const pole = [0, (R + h) * (north ? 1 : -1), 0], e = (north ? [5, 0, 1] : [2, 3, 4]).map(k => hex[k]);
      for (const [[x1, z1], [x2, z2]] of [[e[0], e[1]], [e[1], e[2]]]) tri(pole, at(x1, z1, h), at(x2, z2, h), rim, rim, rim, true);
    }
    if (t == null) continue;
    const cone = (dx, dz, w, up, color, n, turn, base = 0) => {
      const tip = at(p.x + dx, p.z + dz, h + base + up);
      for (let k = 0; k < n; k++) {
        const a = turn + k / n * 2 * Math.PI, b = turn + (k + 1) / n * 2 * Math.PI, s = 1 / sizeAt(p.z + dz) * 0.95;
        tri(tip, at(p.x + dx + w * s * Math.cos(b), p.z + dz + w * Math.sin(b), h + base), at(p.x + dx + w * s * Math.cos(a), p.z + dz + w * Math.sin(a), h + base), color);
      }
    };
    const free = !view.cities.some(c => grid.index(c.q, c.r) === i), sc = sizeAt(p.z);
    if (t === "mountain") { cone(-0.12, 0, 0.62, 1.05 * sc, paint(0x9d9892), 7, seed(2) * 6); cone(-0.12, 0, 0.2, 0.36 * sc, paint(0xf4f7f9), 7, seed(2) * 6, 0.71 * sc); cone(0.42, 0.28, 0.36, 0.55 * sc, paint(0x8d8882), 6, seed(3) * 6); }
    if (t === "hill" && free) for (let k = 0; k < 3; k++) { const a = seed(4) * 6 + k * 2.1; cone(0.5 * Math.cos(a), 0.5 * Math.sin(a), 0.3, 0.17 * sc, paint(0xb8ab84), 9, 0); }
    if (t === "forest" && free) for (let k = 0; k < 6; k++) {   // träden längs kanten, så att figurerna syns i mitten
      const a = seed(5) * 6 + k * 1.05, r = 0.55 + 0.17 * seed(6 + k), big = (0.85 + 0.35 * seed(20 + k)) * sc, dx = r * Math.cos(a), dz = r * Math.sin(a);
      cone(dx, dz, 0.035, 0.3 * big, paint(0x6a4a2c), 4, 0); cone(dx, dz, 0.17 * big / sc, 0.48 * big, paint([0x3f7d43, 0x4b8a44, 0x35703f][k % 3]), 7, k, 0.1 * big);
    }
    for (const d of view.map.rivers?.[i] ?? []) {   // floden: från mitten till sidan mot grannen
      const j = grid.neighbors(i).find(n => n.d === d)?.j;
      if (j == null) continue;
      const q = tilePos(j), dx = q.x - p.x - Math.round((q.x - p.x) / grid.wrapWidth) * grid.wrapWidth;
      ribbon(p.x, p.z, p.x + dx / 2, p.z + (q.z - p.z) / 2, 0.1, Math.max(h, view.map.terrain[j] == null ? h : 0) + 0.012, paint(0x8accea));
    }
    if (owner.has(i)) for (const { j } of grid.neighbors(i)) {   // gränsen: på sidorna mot andras rutor
      if (owner.get(j) === owner.get(i)) continue;
      const q = tilePos(j), dx = q.x - p.x - Math.round((q.x - p.x) / grid.wrapWidth) * grid.wrapWidth, dz = q.z - p.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, m = 0.81;
      ribbon(p.x + ux * m - uz * 0.5, p.z + uz * m + ux * 0.5, p.x + ux * m + uz * 0.5, p.z + uz * m - ux * 0.5, 0.055, h + 0.02, paint(colorOf(owner.get(i))));
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, list] of [["position", pos], ["normal", nor], ["color", col]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  if (ground) { scene.remove(ground); ground.geometry.dispose(); ground.material.dispose(); }
  ground = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  scene.add(ground);
}
const colorOf = seat => PLAYER_COLORS[seat === SEAT ? 1 : 0];   // du är blå

// ---- Boningar och enheter ----
function buildPieces() {
  pieces.clear();
  models = new Map();
  const visible = new Set(view.visible), byTile = new Map();
  for (const c of view.cities) {
    const i = grid.index(c.q, c.r), p = tilePos(i), root = makeCityPiece({ id: c.id, name: c.name, size: citySize(c), capital: true }, colorOf(c.owner)), holder = new THREE.Group();
    holder.add(root);
    stand(holder, p.x, p.z, heightOf(i));
    Object.assign(holder.userData, { tile: i, plate: root.userData.plate });
    pieces.add(holder);
  }
  for (const u of view.units) { const i = grid.index(u.q, u.r); if (visible.has(i)) byTile.set(i, [...(byTile.get(i) ?? []), u]); }
  for (const [i, list] of byTile) list.forEach((u, n) => {
    const model = makeUnit(u.type, colorOf(u.owner), undefined, null, "stone", u.id), holder = new THREE.Group(), p = tilePos(i), many = list.length > 1;
    model.scale.setScalar(unitSize(model) * (many ? 0.8 : 1));
    model.rotation.y = (u.id % 5 - 2) * 0.15;
    if (["coast", "lake"].includes(view.map.terrain[i]) && !model.userData.naval) setAfloat(model, true);
    setLoop(model, "idle", u.id);
    holder.add(model);
    stand(holder, p.x + (many ? (n ? 0.36 : -0.36) : 0), p.z + (many ? 0.1 : 0), heightOf(i));
    Object.assign(holder.userData, { tile: i, unit: u.id });
    pieces.add(holder);
    models.set(u.id, holder);
  });
}

// ---- Markeringar: vald ruta och dit enheten når ----
function buildMarks() {
  for (const m of [...marks.children]) { m.geometry.dispose(); m.material.dispose(); marks.remove(m); }
  const plate = (i, color, opacity, inner, outer) => {
    const p = tilePos(i), h = heightOf(i) + 0.035, pos = [], hex = (k, s) => at(p.x + s * Math.sin(k * Math.PI / 3), p.z - s * Math.cos(k * Math.PI / 3), h);
    for (let k = 0; k < 6; k++) pos.push(...hex(k, outer), ...hex(k, inner), ...hex(k + 1, outer), ...hex(k + 1, outer), ...hex(k, inner), ...hex(k + 1, inner));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    marks.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })));
  };
  const u = unit();
  if (!u) return;
  for (const i of reach.keys()) { plate(i, 0xfff4c2, 0.28, 0, 0.88); plate(i, 0xfff4c2, 0.85, 0.82, 0.9); }
  plate(grid.index(u.q, u.r), 0x9dff7a, 0.95, 0.76, 0.9);
}
const unit = () => view.units.find(u => u.id === selected) ?? null;

// ---- Spelet ----
let all = false;   // knappen "Visa hela världen": bara för att prova klotet, reglerna är desamma
function look() {
  view = playerView(state, SEAT);
  if (all) view = { ...view, map: { ...view.map, terrain: state.map.terrain, rivers: state.map.rivers }, visible: Array.from({ length: grid.count }, (_, i) => i), units: state.units, cities: state.cities };
}
function refresh() {
  look();
  const u = unit();
  reach = u && u.owner === SEAT && u.mp > 0 ? reachableTiles(view, u) : new Map();
  buildGround(); buildPieces(); buildMarks(); panel();
}
const NAMES = { settler: "Bosättare", worker: "Arbetare", warrior: "Krigare", archer: "Bågskytt", horseman: "Ryttare", spearman: "Spjutkrigare" };
function panel(text = "") {
  const u = unit(), left = view.units.filter(x => x.owner === SEAT && x.mp > 0);
  $("turn").textContent = `Runda ${state.turn ?? 1} · medelstor karta · test 3`;
  $("info").textContent = text || (u ? `${NAMES[u.type] ?? u.type}: ${reach.size ? "tryck på en ljus ruta för att gå dit" : "ingen förflyttning kvar"}` : left.length ? "Tryck på en av dina enheter. Dra snurrar, nyp zoomar." : "Alla enheter har gått. Avsluta turen.");
  $("found").hidden = !(u?.type === "settler" && !foundCityProblem(view, u));
  $("next").hidden = !left.some(x => x.id !== selected);
}
function select(id, fly = false) {
  selected = id;
  const u = unit();
  reach = u && u.mp > 0 ? reachableTiles(view, u) : new Map();
  buildMarks(); panel();
  if (u && fly) { const p = tilePos(grid.index(u.q, u.r)); flyTo(p.x, p.z); }
}
function flyTo(x, z, dist = Math.min(cam.dist, 11)) {
  cam.to = { turn: facing(P.lon(x), P.lat(z)), dist };
  cam.vx = cam.vy = 0;
}
const run = async f => { if (busy) return; busy = true; try { await f(); } catch (e) { panel(e.message); } finally { busy = false; } };
async function go(i) {
  const c = grid.coord(i), u = unit(), model = models.get(u.id), steps = reach.get(i).path ?? [], from = grid.index(u.q, u.r);
  const route = [from, ...steps.map(([q, r]) => grid.index(q, r))].filter((j, k, all) => k === 0 || j !== all[k - 1]);   // stegen har med startrutan
  const next = applyMove(state, SEAT, u.id, c.q, c.r, null).state;   // reglerna säger till om det inte går
  for (const m of marks.children) m.visible = false;
  for (let k = 1; k < route.length; k++) {
    const a = tilePos(route[k - 1]), b = tilePos(route[k]), dx = b.x - a.x - Math.round((b.x - a.x) / grid.wrapWidth) * grid.wrapWidth, dz = b.z - a.z, h1 = heightOf(route[k - 1]), h2 = view.map.terrain[route[k]] == null ? h1 : heightOf(route[k]);
    model.children[0].rotation.y = Math.atan2(dx, dz);
    await new Promise(done => { const t0 = performance.now(), step = () => { const t = Math.min(1, (performance.now() - t0) / 300); stand(model, a.x + dx * t, a.z + dz * t, h1 + (h2 - h1) * t + 0.22 * Math.sin(Math.PI * t)); t < 1 ? requestAnimationFrame(step) : done(); }; step(); });
  }
  state = next;
  refresh();
  if (!unit()?.mp) { const more = view.units.find(x => x.owner === SEAT && x.mp > 0); select(more?.id ?? null, !!more); }
}
function tap(x, y) {
  const box = stage.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((x - box.left) / box.width * 2 - 1, 1 - (y - box.top) / box.height * 2), camera);
  const land = ray.intersectObject(ground)[0], hit = ray.intersectObjects(pieces.children, true).find(h => !h.object.isSprite && (!land || h.distance < land.distance + 0.6));
  let holder = hit?.object;
  while (holder && holder.parent !== pieces) holder = holder.parent;
  const i = holder?.userData.tile ?? (land ? tileOf[land.faceIndex] : null);
  if (i == null) return select(null);
  if (selected != null && reach.has(i)) return run(() => go(i));
  const mine = view.units.filter(u => u.owner === SEAT && grid.index(u.q, u.r) === i);
  if (!mine.length) return select(null);
  const k = mine.findIndex(u => u.id === selected), direct = mine.find(u => u.id === holder?.userData.unit);
  select(k < 0 ? (direct ?? mine[0]).id : mine[(k + 1) % mine.length].id);
}
function newWorld(seed = Math.floor(Math.random() * 1e6)) {
  state = createGame({ settings: { shape: "continents", size: "medium", players: 2 }, seed });
  grid = gridOf(state.map);
  project();
  selected = null;
  look();
  const first = view.units.find(u => u.owner === SEAT && u.type === "settler") ?? view.units.find(u => u.owner === SEAT), p = tilePos(grid.index(first.q, first.r));
  Object.assign(cam, { turn: facing(P.lon(p.x) - 2.2, 0.2), dist: farDist(), vx: 0, vy: 0, to: null });
  refresh();
  setTimeout(() => { flyTo(p.x, p.z, 11); select(first.id); }, 700);
}
$("world").addEventListener("click", () => run(() => { all = !all; $("world").textContent = all ? "Visa bara det kända" : "Visa hela världen"; refresh(); }));
$("north").addEventListener("click", () => {   // samma plats i mitten, men med norr uppåt
  const up = AZ.clone().applyQuaternion(cam.turn);
  cam.to = { turn: facing(Math.atan2(up.x, up.z), Math.asin(Math.max(-1, Math.min(1, up.y)))), dist: cam.dist };
  cam.vx = cam.vy = 0;
});
$("again").addEventListener("click", () => run(() => newWorld()));
$("next").addEventListener("click", () => { const left = view.units.filter(u => u.owner === SEAT && u.mp > 0), k = left.findIndex(u => u.id === selected); select(left[(k + 1) % left.length]?.id ?? null, true); });
$("found").addEventListener("click", () => run(() => { state = foundCity(state, SEAT, selected).state; selected = null; refresh(); }));
$("end").addEventListener("click", () => run(() => {
  for (const c of state.cities) if (c.owner === SEAT && !c.build) try { state = setCityBuild(state, SEAT, c.id, view.units.filter(u => u.owner === SEAT).length % 2 ? "settler" : "warrior").state; } catch { try { state = setCityBuild(state, SEAT, c.id, "warrior").state; } catch {} }
  state = endTurn(state, SEAT).state;
  while (state.currentSeat !== SEAT) state = endTurn(state, state.currentSeat).state;   // motståndaren står över
  refresh();
  const more = view.units.find(u => u.owner === SEAT && u.mp > 0);
  select(more?.id ?? null, !!more);
}));

// ---- Kameran: nära lutar den mot horisonten, långt ut ses hela klotet rakt framifrån ----
const half = () => Math.atan(Math.tan(FOV * Math.PI / 360) * Math.min(1, camera.aspect)), farDist = () => 1.14 * (R + 0.3) / Math.sin(half()) - R;
const NEAR = 5;
const PACE = 0.6;   // hur mycket klotet snurrar när man drar: 1 = marken följer fingret (Gustafs önskemål 2026-12-23: lugnare)
function place() {
  const far = farDist(), k = Math.max(0, Math.min(1, (cam.dist - NEAR) / (far * 0.75 - NEAR))), tilt = 0.82 * (1 - k * k * (3 - 2 * k));
  const up = AZ.clone().applyQuaternion(cam.turn), east = AX.clone().applyQuaternion(cam.turn), south = AY.clone().applyQuaternion(cam.turn).negate(), focus = up.clone().multiplyScalar(R);
  camera.position.copy(focus).addScaledVector(up, cam.dist * Math.cos(tilt)).addScaledVector(south, cam.dist * Math.sin(tilt));
  camera.up.copy(south).negate();
  camera.lookAt(focus);
  // figurer och namnskyltar vänds mot den som tittar, hur klotet än ligger
  const e = new THREE.Vector3(), z = new THREE.Vector3();
  for (const h of pieces.children) {
    e.copy(AX).applyQuaternion(h.userData.level); z.copy(AZ).applyQuaternion(h.userData.level);
    const a = Math.atan2(south.dot(e), south.dot(z));
    if (h.userData.unit != null) h.quaternion.copy(h.userData.level).multiply(spin.setFromAxisAngle(AY, a));
    else if (h.userData.plate) { h.userData.plate.position.set(PLATE_OUT * Math.sin(a), 0.1, PLATE_OUT * Math.cos(a)); h.userData.plate.rotation.y = a; }
  }
  // "Norr uppåt" visas när klotet ligger snett
  const north = new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y);
  $("north").hidden = north.length() < 0.05 || north.normalize().dot(south) < -0.95;
  sun.position.copy(up).multiplyScalar(3).addScaledVector(east, -2).addScaledVector(south, -0.6);
}
const fingers = new Map();
let moved = 0;
const angle = () => { const p = [...fingers.values()]; return Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x); };
const spread = () => { const p = [...fingers.values()]; return p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0; };
const zoom = f => { cam.dist = Math.max(NEAR, Math.min(farDist() * 1.25, cam.dist * f)); cam.to = null; };
stage.addEventListener("pointerdown", e => { if (e.isPrimary) { fingers.clear(); moved = 0; } if (fingers.size > 1) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); cam.vx = cam.vy = 0; try { stage.setPointerCapture(e.pointerId); } catch {} });
stage.addEventListener("pointermove", e => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const before = spread(), was2 = fingers.size > 1 ? angle() : 0, dx = e.clientX - was.x, dy = e.clientY - was.y, dt = Math.max(1, e.timeStamp - was.t) / 1000;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  moved += Math.hypot(dx, dy);
  if (fingers.size > 1) { moved = 99; if (before > 10 && spread() > 10) { zoom(before / spread()); const t = angle() - was2; roll(AZ, Math.atan2(Math.sin(t), Math.cos(t))); } return; }   // nyp zoomar, vrid snurrar
  if (moved < 8) return;
  cam.to = null;
  const k = 2 * Math.tan(FOV * Math.PI / 360) * cam.dist / stage.clientHeight / R, a = -dx * k * PACE, b = -dy * k * PACE;
  roll(AY, a); roll(AX, b);
  cam.vx = 0.6 * cam.vx + 0.4 * a / dt; cam.vy = 0.6 * cam.vy + 0.4 * b / dt; cam.last = e.timeStamp;
  const fast = Math.hypot(cam.vx, cam.vy);
  if (fast > 1.2) { cam.vx *= 1.2 / fast; cam.vy *= 1.2 / fast; }   // ett snabbt svep ska inte få klotet att rusa
});
stage.addEventListener("pointerup", e => { if (!fingers.delete(e.pointerId)) return; if (moved < 8 && !fingers.size) { if (!busy) tap(e.clientX, e.clientY); } else if (e.timeStamp - (cam.last ?? 0) > 80 || fingers.size) cam.vx = cam.vy = 0; });
stage.addEventListener("pointercancel", e => fingers.delete(e.pointerId));
stage.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004)); }, { passive: false });
function size() { renderer.setSize(stage.clientWidth, stage.clientHeight); camera.aspect = stage.clientWidth / stage.clientHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", size);

let last = performance.now(), frames = 0, since = last;
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (cam.to) {
    const f = 1 - Math.exp(-4.5 * dt);
    cam.turn.slerp(cam.to.turn, f);
    cam.dist += (cam.to.dist - cam.dist) * f;
    if (cam.turn.angleTo(cam.to.turn) + Math.abs(cam.to.dist - cam.dist) / 20 < 0.002) cam.to = null;
  } else if (!fingers.size && (cam.vx || cam.vy)) {
    roll(AY, cam.vx * dt); roll(AX, cam.vy * dt);
    const s = Math.exp(-5 * dt);
    cam.vx *= s; cam.vy *= s;
    if (Math.hypot(cam.vx, cam.vy) < 0.005) cam.vx = cam.vy = 0;
  }
  place();
  updateMotions(dt, now / 1000);
  renderer.render(scene, camera);
  frames++;
  if (now - since > 1000) { $("fps").textContent = `${Math.round(frames * 1000 / (now - since))} bilder/s · ${renderer.info.render.calls} ritanrop`; frames = 0; since = now; }
});
onModelsLoaded(() => { if (!busy) buildPieces(); });
size();
newWorld(Number(new URLSearchParams(location.search).get("seed")) || undefined);
globalThis.KLOT = { cam, get view() { return view; }, get reach() { return reach; }, select, tilePos, at, camera, facing };   // för provkörning
