// Ritar loggan på startmenyn med spelets egen jordglob i huvudlös Chrome (Gustafs val 2026-12-24).
//   node docs/logga/rita.mjs        skriver logga.webp i spelets rot (behöver Chrome, playwright och python3 med Pillow)
// Vad som finns på klotet och var står i logga.json: x och y är platsen i bilden (-1 till 1), size storleken i klotradier, spin vridningen.
// Allt står rakt ut från klotet när lean är 0. Rymdfärjan ritas för sig och läggs bakom klotet, flyttad "skjut" punkter ut.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const skip = why => { console.log(`HOPPAR ÖVER oppna-spel: ${why}`); process.exit(0); };
const ROOT = process.env.SPELROT ?? fileURLToPath(new URL("../..", import.meta.url));
const page0 = readFileSync(join(ROOT, "index.html"), "utf8");

const chrome = [process.env.CHROME, "/usr/bin/google-chrome", "/usr/bin/chromium"].find(p => p && existsSync(p));
if (!chrome) skip("Chrome saknas");
let chromium;
for (const dir of ["/opt/npm-tools/", ROOT]) try { ({ chromium } = createRequire(join(dir, "x.js"))("playwright")); break; } catch { /* nästa */ }
if (!chromium) skip("playwright saknas");

const version = /npm\/three@([\d.]+)\//.exec(page0)?.[1];
assert.ok(version, "three saknas i index.html");
const cache = join(tmpdir(), `civalite-three-${version}`), three = join(cache, "node_modules/three");
if (!existsSync(join(three, "build/three.module.js"))) try {
  mkdirSync(cache, { recursive: true });
  execFileSync("npm", ["install", "--prefix", cache, "--no-save", "--silent", `three@${version}`], { stdio: "ignore", timeout: 120000 });
} catch { skip("three gick inte att hämta"); }

const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(req.url.split("?")[0]));
  try {
    let body = path.startsWith("/three/") ? readFileSync(join(three, path.slice(7))) : readFileSync(join(ROOT, path));
    if (path === "/index.html") body = String(body).replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+/g, "/three").replace(/<script type="module" src="[^"]*main\.js"><\/script>/, "");
    if (path.endsWith("client/globewindow.js")) body = String(body) + "\nglobalThis.GLOBE = () => globe; globalThis.STOPP = () => { cancelAnimationFrame(globe.timer); globe.timer = 1; };";
    if (path.endsWith("client/api.js")) body = String(body).replace(/import \{ createClient \} from "[^"]+";/,
      'const createClient = () => new Proxy(function () {}, { get: (t, k) => (k === "then" ? undefined : createClient()), apply: () => createClient() });');
    res.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await chromium.launch({ executablePath: chrome, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });



const { klot, farja, skjut } = JSON.parse(readFileSync(new URL("logga.json", import.meta.url), "utf8")), jobs = [klot, farja], UT = mkdtempSync(join(tmpdir(), "logga-"));
const context = await browser.newContext({ viewport: { width: 700, height: 700 }, deviceScaleFactor: 2 });
await context.route(u => u.hostname !== "127.0.0.1", r => r.abort());
const page = await context.newPage();
page.on("console", m => /^B/.test(m.text()) && console.log(m.text()));
page.on("pageerror", e => console.log("FEL", e.message));
await page.goto(url);
let seed = null;
for (const j of jobs) {
  if (j.seed + j.name !== seed) {
    seed = j.seed + j.name;
    await page.evaluate(async j => { const seed = j.seed;
      const G = await import("/src/shared/game.js"), W = await import("/src/client/globewindow.js");
      W.closeGlobe(); document.getElementById("logoHost")?.remove();
      const host = document.createElement("div"); host.id = "logoHost"; host.style.cssText = "position:fixed;inset:0;z-index:999"; document.body.append(host);
      const st = G.createGame({ settings: { shape: "continents", size: "medium", players: 4 }, seed });
      if (j.kant) {   // berg i ena kanten och skog i den andra, sett från kameran
        const T = await import("three"), { gridOf } = await import("/src/shared/grid.js"), grid = gridOf(st.map), P = W.projection(grid);
        const inv = new T.Quaternion().setFromEuler(new T.Euler(-j.lat, j.lon, j.roll ?? 0, "YXZ")).invert(), old = st.map.terrain, terrain = [...old], v = new T.Vector3();
        st.map = { ...st.map, terrain };
        const spot = old.map((_, i) => { const c = grid.coord(i), p = grid.pos(c.q, c.r), lon = P.lon(p.x), lat = P.lat(p.z); return v.set(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)).applyQuaternion(inv).toArray(); });
        const n = {};
        for (const { typ, x, y, bred, hog } of j.kant) spot.forEach(([px, py, pz], i) => {
          if (old[i] === "ice") return;
          const inne = px * x > 0 && pz > -.25 && pz < bred && Math.abs(py - y) < hog;
          if (inne) { terrain[i] = typ; n[typ] = (n[typ] ?? 0) + 1; }
        });
        spot.forEach((a, i) => { if (terrain[i] === "water" && spot.some((b, k) => !["water", "coast", "lake", "ice"].includes(terrain[k]) && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < .2)) terrain[i] = "coast"; });
        console.log(j.name, JSON.stringify(n));
      }
      W.openGlobe(host, { map: st.map, visible: st.map.terrain.map((_, i) => i), cities: [], units: [], world: { ...st, cities: [], units: [] }, colorOf: () => "#3b7ddd", seat: 0, onClose() {} });
    }, j);
    await page.waitForTimeout(2500);
    await page.evaluate(() => STOPP());
  }
  const data = await page.evaluate(async j => {
    const T = await import("three"), { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js"), g = GLOBE(), R = g.world.R;
    g.turn.setFromEuler(new T.Euler(-j.lat, j.lon, j.roll ?? 0, "YXZ"));
    g.scene.remove(g.sign); g.sign = null;
    if (j.sign) {
      const { a, k = 1.15, r, w, lift = 0, color = 0xffc23a, rough = .25 } = j.sign;
      g.env ??= new T.PMREMGenerator(g.renderer).fromScene(new RoomEnvironment(), 0.03).texture;
      const pts = [];
      for (let i = 0; i < 240; i++) {
        const t = 2 * Math.PI * i / 240, d = 1 + Math.sin(t) ** 2, x = a * Math.cos(t) / d, y = -k * a * Math.sin(t) * Math.cos(t) / d;
        const bump = lift * (Math.exp(-(((t - Math.PI / 2) / .42) ** 2)) - (j.sign.dip ?? 0) * Math.exp(-(((t - 3 * Math.PI / 2) / .42) ** 2)));
        pts.push(new T.Vector3(x, y, Math.sqrt(1 - x * x - y * y)).multiplyScalar(R * (r + bump)));
      }
      const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 480, R * w, 32, true), new T.MeshStandardMaterial({ color, metalness: .8, roughness: rough, emissive: 0xffa51f, emissiveIntensity: .22, envMap: g.env, envMapIntensity: j.sign.env ?? 1.1 }));
      m.castShadow = m.receiveShadow = true; m.quaternion.copy(g.turn); g.sign = m; g.scene.add(m);
    }
    for (const m of g.extra ?? []) g.scene.remove(m);
    g.extra = [];
    // sätter ett föremål på klotet vid (x, y) i bilden; lean lutar toppen uppåt i bilden så att man ser det framifrån, spin vrider det
    const place = (o, { x, y, size, lean = 0, lx = 0, spin = 0, out = 1, down = false }) => {
      const n = new T.Vector3(x, y, Math.sqrt(1 - x * x - y * y)), up = n.clone().add(new T.Vector3(lx, lean, 0)).normalize(), fwd = down ? new T.Vector3(0, -1, 0).addScaledVector(up, up.y).normalize() : new T.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize();
      const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(up, fwd), up, fwd)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), spin));
      const box = new T.Box3().setFromObject(o), wide = o.userData.wide ?? Math.max(box.max.x - box.min.x, box.max.z - box.min.z), hold = new T.Group();
      hold.add(o); hold.scale.setScalar(size * R / wide); hold.position.copy(n).multiplyScalar(R * out).applyQuaternion(g.turn); hold.quaternion.copy(g.turn).multiply(q);
      hold.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
      g.scene.add(hold); g.extra.push(hold);
    };
    if (j.galar) { const M = await import("/src/client/render/models.js"), o = M.makeGalley("#3b7ddd"); const b = o.getObjectByName("base"); if (b) b.visible = false;
      const ljus = j.galar.ljus ?? 1, klar = new Map(); o.traverse(m => { if (!m.isMesh) return; const f = x => { if (!klar.has(x)) { const y = x.clone(); y.color?.multiplyScalar(ljus); klar.set(x, y); } return klar.get(x); }; m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); });
      place(o, j.galar); }
    if (j.kogg) {   // medeltida kogg, fören mot +z
      const c = new T.Group(), mat = (color, side) => new T.MeshStandardMaterial({ color, roughness: .8, flatShading: true, side: side ?? T.DoubleSide });
      const plank = [0xc98a4b, 0xb87a3e], rail = mat(0x8a5527), deck = mat(0xe0b67c), castle = mat(0xd39a58), mast = mat(0x8f5d30), white = mat(0xfffaf0), red = mat(0xd23b34), rope = mat(0x7a6246), iron = mat(0x4b3a2a);
      const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); c.add(o); return o; };
      // skrovet: bordgångar från köl till reling, brett och runt, med rak stäv
      const L = 24, H = 6, half = (t, h) => 1.25 * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.6), .62) * (.45 + .55 * Math.sqrt(h)), high = (t, h) => -.35 + h * (1.35 + .55 * t * t), long = (t, h) => t * (2.35 + .5 * h);
      for (let k = 0; k < H; k++) for (const sida of [-1, 1]) {
        const v = [], ix = [];
        for (let i = 0; i <= L; i++) { const t = i / L * 2 - 1; for (const h of [k / H, (k + 1) / H + .02]) v.push(sida * (half(t, h) + (h === k / H ? .05 : 0)), high(t, h), long(t, h)); }
        for (let i = 0; i < L; i++) { const p = i * 2; ix.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g, mat(plank[k % 2]), 0, 0, 0);
      }
      { const sh = new T.Shape(); for (let i = 0; i <= L; i++) { const t = i / L * 2 - 1; sh[i ? "lineTo" : "moveTo"](half(t, .8) * .97, long(t, .8)); } for (let i = L; i >= 0; i--) { const t = i / L * 2 - 1; sh.lineTo(-half(t, .8) * .97, long(t, .8)); } add(new T.ShapeGeometry(sh), deck, 0, .78, 0, Math.PI / 2); }
      const bar = (a, b, r, m) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = new T.Mesh(new T.CylinderGeometry(r, r, A.distanceTo(B), 6), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()); c.add(o); };
      bar([0, -.35, 2.3], [0, 2.0, 3.05], .1, rail); bar([0, -.35, -2.3], [0, 1.9, -2.95], .1, rail);   // stävarna
      add(new T.BoxGeometry(.12, 1.7, .45), rail, 0, .5, -2.85, .27);   // rodret
      for (const sida of [-1, 1]) for (let i = 0; i < L; i++) { const t = i / L * 2 - 1, u = (i + 1) / L * 2 - 1; bar([sida * half(t, 1), high(t, 1), long(t, 1)], [sida * half(u, 1), high(u, 1), long(u, 1)], .06, rail); }
      // kastellen med tinnar
      for (const [z, w, d, y] of [[-1.95, 1.9, 1.35, 1.75], [2.15, 1.25, .95, 1.8]]) {
        add(new T.BoxGeometry(w, .14, d), deck, 0, y, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new T.BoxGeometry(.12, .9, .12), rail, sx * (w / 2 - .1), y - .45, z + sz * (d / 2 - .1));
        for (const sx of [-1, 1]) { add(new T.BoxGeometry(.1, .34, d), castle, sx * w / 2, y + .2, z); for (let i = 0; i < 3; i++) add(new T.BoxGeometry(.12, .22, d / 5), castle, sx * w / 2, y + .46, z + (i - 1) * d * .4); }
        for (const sz of [-1, 1]) { add(new T.BoxGeometry(w, .34, .1), castle, 0, y + .2, z + sz * d / 2); for (let i = 0; i < 3; i++) add(new T.BoxGeometry(w / 5, .22, .12), castle, (i - 1) * w * .4, y + .46, z + sz * d / 2); }
      }
      // mast, rå, råsegel med röda ränder, mastkorg och vimpel
      bar([0, .3, .1], [0, 5.1, .1], .1, mast); bar([-1.75, 4.1, .25], [1.75, 4.1, .25], .07, mast);
      add(new T.CylinderGeometry(.3, .2, .34, 9), castle, 0, 4.75, .1); 
      const N = 7, bow = (x, y) => .28 + .62 * Math.sin(Math.PI * Math.min(1, Math.max(0, y))) * (1 - .35 * (x * x));
      for (let i = 0; i < N; i++) { const v = [], ix = []; for (let r = 0; r <= 8; r++) for (const q of [i / N, (i + 1) / N]) { const x = q * 2 - 1; v.push(x * (1.6 + .12 * r / 8), 4.05 - r / 8 * 2.45, bow(x, r / 8 * .95)); } for (let r = 0; r < 8; r++) { const p = r * 2; ix.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g, i % 2 ? red : white, 0, 0, 0); }
      for (const [a, b] of [[[0, 4.8, .1], [0, 2, 2.95]], [[0, 4.8, .1], [0, 1.9, -2.85]], [[0, 4.6, .1], [1.2, 1.05, -.5]], [[0, 4.6, .1], [-1.2, 1.05, -.5]], [[0, 4.6, .1], [1.2, 1.05, .2]], [[0, 4.6, .1], [-1.2, 1.05, .2]]]) bar(a, b, .022, rope);
      { const f = new T.Shape([new T.Vector2(0, 0), new T.Vector2(0, .4), new T.Vector2(1.1, .2)]); add(new T.ShapeGeometry(f), red, 0, 5.0, .1, 0, -.9); }
      bar([0, 5, .1], [0, 5.5, .1], .04, mast);
      place(c, j.kogg);
    }
    if (j.fabrik) {   // industristadens siluett: mörk, platt färg, längs horisonten
      const c = new T.Group(), flat = color => new T.MeshBasicMaterial({ color, side: T.DoubleSide }), back = flat(0x3d566b), front = flat(0x1c2c3b), lit = flat(0xffc861);
      const fall = x => -x * x / 2 * (j.fabrik.size / 10);   // följer klotets rundning (hela staden är 10 bred)
      const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y + fall(x), z); o.rotation.z = -x * j.fabrik.size / 10; c.add(o); return o; };
      const box = (m, x, w, h, z) => add(new T.BoxGeometry(w, h + 1, .5).translate(0, (h - 1) / 2, 0), m, x, 0, z);
      const pipe = (m, x, h, z, r = .16) => { add(new T.CylinderGeometry(r * .72, r, h + 1, 10).translate(0, (h - 1) / 2, 0), m, x, 0, z); add(new T.CylinderGeometry(r * .95, r * .95, .14, 10).translate(0, h - .1, 0), m, x, 0, z); };
      for (const [x, w, h] of [[-4.3, .8, .8], [-3.4, 1, 1.3], [-2.2, .9, 1], [-.9, 1.1, 1.7], [.4, .9, 1.2], [1.5, 1, 1.9], [2.7, .9, 1.2], [3.8, 1, 1]]) box(back, x, w, h, -.8);
      for (const [x, h] of [[-3.7, 2.4], [-1.6, 3], [.95, 2.7], [3.2, 2.5]]) pipe(back, x, h, -.8, .14);
      const saw = (x, n, w, h) => { const sh = new T.Shape(); sh.moveTo(-n * w / 2, -1); for (let i = 0; i < n; i++) { sh.lineTo((i - n / 2) * w, h + .42); sh.lineTo((i + 1 - n / 2) * w, h); } sh.lineTo(n * w / 2, -1); add(new T.ExtrudeGeometry(sh, { depth: .4, bevelEnabled: false }), front, x, 0, 0); };
      saw(-3.1, 4, .5, .6); saw(1.9, 4, .55, .75);
      box(front, -1.35, 1.1, 1.05, .1); box(front, -.2, .8, 1.5, .1); box(front, 3.75, 1, .7, .1); box(front, -4.5, .6, .5, .1);
      add(new T.CylinderGeometry(.55, .55, 1.9, 14).translate(0, -.05, 0), front, .55, 0, .1); add(new T.SphereGeometry(.55, 12, 6, 0, 7, 0, 1.6).scale(1, .45, 1), front, .55, .9, .1);
      for (const [x, h] of [[-4, 1.9], [-2.6, 2.7], [-1.55, 3.6], [-1.05, 3.2], [2.55, 3.4], [3.05, 2.9], [4.2, 1.8]]) pipe(front, x, h, .1);
      for (const [x, y] of [[-1.6, .55], [-1.3, .55], [-1, .55], [-.35, 1], [-.05, 1], [-.35, .55], [1.3, .35], [1.9, .35], [2.5, .35], [-3.6, .3], [-3, .3], [3.6, .35], [3.95, .35]]) add(new T.BoxGeometry(.13, .17, .04), lit, x, y, .62);
      for (const [x, h, k] of [[-2.6, 2.7, .8], [-1.55, 3.6, 1.1], [2.55, 3.4, 1.05], [3.05, 2.9, .75], [-1.6, 3, .6]]) for (let i = 0; i < 6; i++) { const o = add(new T.IcosahedronGeometry((.17 + i * .085) * k, 1), new T.MeshBasicMaterial({ color: 0xc9d6df, transparent: true, opacity: .8 - i * .115, depthWrite: false }), x, 0, .1), v = x * j.fabrik.size / 10, up = h + .12 + i * .36 * k; o.position.x = x + Math.sin(v) * up - (i * i * .06 + i * .06) * k; o.position.y = fall(x) + Math.cos(v) * up; }
      c.userData.wide = 10; place(c, j.fabrik);
      g.extra.at(-1).traverse(m => { m.castShadow = m.receiveShadow = false; });
    }
    if (j.borg) {   // stenfästning: ringmur med tinnar, runda hörntorn, porthus och kärntorn
      const c = new T.Group(), mat = (color, more = {}) => new T.MeshStandardMaterial({ color, roughness: .9, flatShading: true, side: T.DoubleSide, ...more });
      const st1 = mat(0xd3cec2), st2 = mat(0xb9b3a6), st3 = mat(0x9c968a), yard = mat(0xcdb88a), dark = mat(0x3b332b), roof = mat(0x5a6f86), blue = mat(0x2f6fd0), rock = mat(0xa79a80);
      const add = (geo, m, x, y, z, ry = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; c.add(o); return o; };
      add(new T.CylinderGeometry(3.1, 3.7, .7, 9), rock, 0, -.2, 0, .3); add(new T.BoxGeometry(3.9, .1, 3.9), yard, 0, .18, 0);
      const W = 2, H = 1.15;
      for (let k = 0; k < 4; k++) { const r = k * Math.PI / 2, g = new T.Group(); g.rotation.y = r; c.add(g);
        const put = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); g.add(o); };
        put(new T.BoxGeometry(W * 2, H, .42), k % 2 ? st2 : st1, 0, H / 2 + .1, W); put(new T.BoxGeometry(W * 2, .1, .5), st3, 0, H + .1, W);
        for (let i = 0; i < 8; i++) put(new T.BoxGeometry(.27, .27, .16), st1, (i - 3.5) * .46, H + .28, W + .15);
      }
      const tower = (x, z, r, h, tak) => {
        add(new T.CylinderGeometry(r, r * 1.14, h, 12), st1, x, h / 2, z); add(new T.CylinderGeometry(r * 1.2, r * 1.02, .26, 12), st2, x, h, z);
        for (let i = 0; i < 8; i++) { const v = i / 8 * 2 * Math.PI; add(new T.BoxGeometry(r * .42, .28, .16), st1, x + Math.sin(v) * r * 1.08, h + .26, z + Math.cos(v) * r * 1.08, v); }
        if (tak) add(new T.ConeGeometry(r * .92, r * 1.7, 12), roof, x, h + .13 + r * .85, z);
        for (const v of [0, .8, -.8]) add(new T.BoxGeometry(.1, .34, .06), dark, x + Math.sin(v) * r * 1.06, h * .62, z + Math.cos(v) * r * 1.06, v);
      };
      for (const x of [-W, W]) for (const z of [-W, W]) tower(x, z, .62, 1.95, true);
      // porthuset mot betraktaren
      tower(-.62, W + .16, .4, 1.7); tower(.62, W + .16, .4, 1.7); add(new T.BoxGeometry(.9, 1.5, .5), st2, 0, .75, W + .12); add(new T.BoxGeometry(.58, .85, .1), dark, 0, .5, W + .4); add(new T.CylinderGeometry(.29, .29, .1, 12).rotateX(Math.PI / 2), dark, 0, .92, W + .4);
      // kärntornet med flagga
      add(new T.BoxGeometry(1.5, 2.9, 1.5), st1, -.2, 1.45, -.45); add(new T.BoxGeometry(1.72, .24, 1.72), st2, -.2, 2.9, -.45);
      for (let i = 0; i < 4; i++) for (const k of [-1, 1]) { add(new T.BoxGeometry(.25, .3, .16), st1, -.2 + (i - 1.5) * .47, 3.16, -.45 + k * .78); add(new T.BoxGeometry(.16, .3, .25), st1, -.2 + k * .78, 3.16, -.45 + (i - 1.5) * .47); }
      for (const [x, y] of [[-.5, 1.9], [.1, 1.9], [-.2, 1.2]]) add(new T.BoxGeometry(.14, .4, .06), dark, x, y, .32);
      add(new T.CylinderGeometry(.04, .04, 1.5, 6), dark, -.2, 3.7, -.45); add(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(0, 0), new T.Vector2(.95, .27), new T.Vector2(0, .55)]), { depth: .03, bevelEnabled: false }), blue, -.18, 3.88, -.45);
      // hus på gården
      { const h = (x, z, r) => { add(new T.BoxGeometry(.8, .55, .6), st2, x, .45, z, r); add(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-.36, 0), new T.Vector2(.36, 0), new T.Vector2(0, .36)]), { depth: .86, bevelEnabled: false }).translate(0, 0, -.43), roof, x, .72, z, r + Math.PI / 2); }; h(1.15, -.7, 1.57); h(1.1, .75, .1); }
      c.userData.wide = 6; place(c, j.borg);
    }
    if (j.krigare) {   // spelets egen krigare utan utrustning från senare åldrar
      const M = await import("/src/client/render/models.js"), o = M.makeUnit("warrior", j.krigare.farg ?? "#3b7ddd"), b = o.getObjectByName("base"); if (b) b.visible = false;
      const klar = new Map(); o.traverse(m => { if (!m.isMesh) return; const f = x => { if (!klar.has(x)) { const y = x.clone(); y.color?.multiplyScalar(j.krigare.ljus ?? 1); klar.set(x, y); } return klar.get(x); }; m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); });
      const bx = new T.Box3(); o.updateMatrixWorld(true); o.traverse(m => { if (m.isMesh && !(b && (m === b || m.parent === b))) bx.expandByObject(m); }); o.position.y -= bx.min.y; o.userData.wide = bx.max.y - bx.min.y;   // size = höjden
      place(o, j.krigare);
      if (j.krigare.fot) {   // liten jordplätt och skugga vid fötterna, platt mot klotet
        const p = new T.Group(), d = (r, h, color, y) => { const m = new T.Mesh(new T.CylinderGeometry(r * .86, r, h, 11), new T.MeshStandardMaterial({ color, roughness: 1, flatShading: true })); m.position.y = y; p.add(m); };
        d(1, .16, 0xb39a63, .02); d(.62, .02, 0x6b5a36, .11); p.userData.wide = 2; place(p, { x: j.krigare.x, y: j.krigare.y, size: j.krigare.fot, out: 1.012 });
      }
    }
    if (j.farja) {   // rymdfärjan: nosen mot +y, ryggen mot +z
      const c = new T.Group(), mat = (color, more = {}) => new T.MeshStandardMaterial({ color, roughness: .6, flatShading: true, side: T.DoubleSide, ...more });
      const white = mat(0xffffff, { emissive: 0x8899aa, emissiveIntensity: .25 }), grey = mat(0xc4ced8), black = mat(0x26303a), tank = mat(0xe07a2e), tank2 = mat(0xc9651f), glass = mat(0x5fd0ff, { emissive: 0x2a90c8, emissiveIntensity: .5 }), red = mat(0xd9362f);
      const glow = (color, opacity = 1) => new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
      const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); c.add(o); return o; };
      const lathe = (pts, n = 14) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
      // yttre tanken och de två raketerna
      add(lathe([[0, -.15], [.42, 0], [.52, .3], [.52, 2.9], [.42, 3.45], [.22, 3.9], [0, 4.15]]), tank, 0, 0, -.62); add(new T.CylinderGeometry(.535, .535, .1, 14), tank2, 0, 2.75, -.62); add(new T.CylinderGeometry(.535, .535, .1, 14), tank2, 0, .9, -.62);
      for (const k of [-1, 1]) { add(lathe([[.3, -.3], [.22, 0], [.22, 2.9], [.12, 3.25], [0, 3.45]], 12), white, k * .74, 0, -.6); for (const y of [.5, 2.6]) add(new T.CylinderGeometry(.232, .232, .12, 12), y > 1 ? red : black, k * .74, y, -.6); }
      // färjan: kropp, nos, vingar, fena, motorer
      add(lathe([[.3, 0], [.38, .15], [.38, 2.05], [.34, 2.45], [.22, 2.8], [.08, 2.98], [0, 3.0]]), white, 0, .15, .28);
      add(lathe([[.225, 2.8], [.085, 2.99], [0, 3.01]]), black, 0, .15, .28);
      add(new T.BoxGeometry(.5, .16, .1), glass, 0, 2.55, .56, -.35);
      add(new T.BoxGeometry(.03, 1.5, .02), grey, 0, 1.35, .665); for (const y of [.7, 1.25, 1.8]) add(new T.BoxGeometry(.5, .025, .04), grey, 0, y + .1, .64);
      for (const k of [-1, 1]) { const w = new T.Shape([[.2, 2.0], [.5, 1.25], [1.35, .35], [1.35, .1], [.2, .1]].map(([x, y]) => new T.Vector2(k * x, y))); add(new T.ExtrudeGeometry(w, { depth: .1, bevelEnabled: false }), white, 0, 0, .1); const e = new T.Shape([[.5, 1.29], [.5, 1.13], [1.27, .3], [1.38, .3], [1.38, .37]].map(([x, y]) => new T.Vector2(k * x, y))); add(new T.ExtrudeGeometry(e, { depth: .13, bevelEnabled: false }), black, 0, 0, .085); }
      { const f = new T.Shape([new T.Vector2(0, .1), new T.Vector2(.75, -.05), new T.Vector2(.75, .3), new T.Vector2(0, 1.05)]); add(new T.ExtrudeGeometry(f, { depth: .09, bevelEnabled: false }), white, .045, .1, .6, 0, -Math.PI / 2); }
      for (const [x, z] of [[0, .42], [-.17, .15], [.17, .15]]) add(new T.CylinderGeometry(.08, .15, .26, 10), black, x, .02, z);
      // eld
      const eld = (x, z, r, l) => { for (const [f, h, col] of [[1, 1, 0xff7a1a], [.68, .74, 0xffc02e], [.36, .46, 0xfffbe0]]) add(new T.ConeGeometry(r * f, l * h, 10), glow(col), x, -.25 - l * h / 2, z + (1 - f) * .22, Math.PI); };
      eld(-.74, -.6, .3, 1.5); eld(.74, -.6, .3, 1.5); eld(0, .25, .3, 1.15);
      // röksvansen, som sitter ihop med färjan ned bakom klotet
      const slump = i => { const v = Math.sin(i * 127.1 + 3) * 43758.5453; return v - Math.floor(v); };
      for (let i = 0; i < 84; i++) { const t = i / 83, r = .26 + .42 * Math.min(1, t * 1.6) + .12 * slump(i), sp = .55 * (.6 + t * .8); add(new T.IcosahedronGeometry(r, 1), mat(i % 3 ? 0xffffff : 0xffe3c2, { emissive: t < .16 ? 0xff9a3c : 0x9fb0bd, emissiveIntensity: t < .16 ? .55 : .35 }), (slump(i + 50) * 2 - 1) * sp, -1.5 - t * 9, -.4 + (slump(i + 99) * 2 - 1) * sp, i, i * 2).userData.rok = true; }
      c.userData.wide = 4; place(c, j.farja);
      g.extra.at(-1).traverse(m => { if (m.isMesh && (m.userData.rok || m.material.isMeshBasicMaterial)) m.castShadow = m.receiveShadow = false; });
    }
    if (j.stad) {
      const c = new T.Group(), mat = (color, rough = .85) => new T.MeshStandardMaterial({ color, roughness: rough, flatShading: true });
      const marble = mat(0xf6f0e2, .6), shade = mat(0xd8cdb6), wall = mat(0xeee0c2), clay = mat(0xc9603a), clay2 = mat(0xb24f30), dark = mat(0x5a4632), stone = mat(0xcdbf9f), ground = mat(0xc9b283), leaf = mat(0x2f6b35), gold = mat(0xf0b93a, .4);
      const add = (geo, m, x, y, z, ry = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; c.add(o); return o; };
      const gable = (w, h, d) => { const s = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)]); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
      add(new T.CylinderGeometry(3.55, 3.7, .3, 16), ground, 0, -.15, 0);
      { const st = j.stad, n = new T.Vector3(st.x, st.y, Math.sqrt(1 - st.x ** 2 - st.y ** 2)), up = n.clone().add(new T.Vector3(st.lx ?? 0, st.lean, 0)).normalize(), fwd = new T.Vector3(0, -1, 0).addScaledVector(up, up.y).normalize();
        const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(up, fwd), up, fwd)).invert(), inn = n.applyQuaternion(q).multiplyScalar(-1);
        const cliff = new T.CylinderGeometry(3.6, 3.6, 1, 18, 4), p = cliff.attributes.position;
        for (let i = 0; i < p.count; i++) { const d = .5 - p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + d * (.12 + .07 * Math.sin(a * 5 + d * 6) + .05 * Math.cos(a * 8 - d * 4)); p.setXYZ(i, p.getX(i) * k + inn.x * d * 5, -.25 + inn.y * d * 5, p.getZ(i) * k + inn.z * d * 5); }
        add(cliff, mat(st.kulle), 0, 0, 0); }
      // templet på sin kulle: trappa, pelare och gavel
      add(new T.CylinderGeometry(1.75, 2.1, .7, 9), stone, 0, .35, -1.05);
      for (const [k, w] of [[0, 2.7], [1, 2.5], [2, 2.3]]) add(new T.BoxGeometry(w, .12, w * .8), marble, 0, .76 + k * .12, -1.05);
      add(new T.BoxGeometry(1.35, 1.25, 1), shade, 0, 1.7, -1.15);
      for (let i = 0; i < 6; i++) for (const z of [-.25, -1.85]) add(new T.CylinderGeometry(.085, .11, 1.3, 8), marble, -.95 + i * .38, 1.72, z);
      for (const x of [-.95, .95]) for (const z of [-.78, -1.32]) add(new T.CylinderGeometry(.085, .11, 1.3, 8), marble, x, 1.72, z);
      add(new T.BoxGeometry(2.2, .2, 1.95), marble, 0, 2.46, -1.05);
      add(gable(2.3, .62, 1.75), clay, 0, 2.56, -1.05); add(gable(2.2, .56, .12), marble, 0, 2.56, -.1); add(new T.SphereGeometry(.13, 8, 6), gold, 0, 2.78, -.02);
      // hus med lertegel
      for (const [x, z, w, d, h, r, k] of [[-2.35, -.5, 1, .8, .75, .5, 0], [2.4, -.6, 1, .8, .7, -.5, 1], [-1.75, .95, 1.05, .8, .7, .25, 1], [1.8, .9, 1, .85, .8, -.3, 0], [-.6, 1.35, .9, .75, .65, .05, 0], [.6, 1.6, .85, .7, .6, -.1, 1], [-1.45, 2.05, .8, .7, .55, .3, 0], [1.5, 2.0, .8, .7, .55, -.35, 1], [-2.6, .55, .7, .65, .6, .7, 1], [2.65, .45, .7, .65, .62, -.7, 0], [-1.5, -2.2, .9, .8, .7, .2, 0], [1.6, -2.2, .9, .8, .7, -.2, 1]]) {
        add(new T.BoxGeometry(w, h, d), wall, x, h / 2, z, r); add(gable(w * 1.18, .42, d * 1.18), k ? clay2 : clay, x, h, z, r);
        const q = add(new T.BoxGeometry(.18, .34, .04), dark, x + Math.sin(r) * d / 2, .17, z + Math.cos(r) * d / 2, r); q.castShadow = false;
      }
      // cypresser
      for (const [x, z, h] of [[-1.55, -.2, 1.1], [1.55, -.2, 1.1], [-3, -.1, .8], [3, -.2, .8], [-.35, 2.5, .6], [.75, 2.55, .5]]) add(new T.ConeGeometry(.17, h, 7), leaf, x, h / 2, z);
      // ringmur med torn, öppen port mot betraktaren
      if (j.stad.mur !== false) for (let i = 0; i < 18; i++) {
        const v = (i + .5) / 18 * 2 * Math.PI, x = Math.sin(v) * 3.35, z = Math.cos(v) * 3.35; if (i === 0 || i === 17) continue;
        add(new T.BoxGeometry(1.2, .5, .22), stone, x, .25, z, v);
        if (i % 3 === 1) { add(new T.CylinderGeometry(.27, .3, .95, 8), stone, x, .47, z); add(new T.ConeGeometry(.36, .4, 8), clay, x, 1.14, z); }
      }
      c.userData.wide = 7.4; place(c, j.stad);
    }
    const up = new T.Vector3(0, 0, 1).applyQuaternion(g.turn);
    g.camera.position.copy(up).multiplyScalar(g.far * R * 1.2); g.camera.up.set(0, 1, 0).applyQuaternion(g.turn); g.camera.lookAt(0, 0, 0); g.camera.updateMatrixWorld();
    g.sun.position.copy(new T.Vector3(-3, 3.5, 1.5 + g.far).multiplyScalar(R).applyQuaternion(g.turn));
    if (j.sun) g.sun.position.copy(new T.Vector3(...j.sun).multiplyScalar(R).applyQuaternion(g.turn));
    g.world.group.visible = !j.bara; if (g.sign) g.sign.visible = !j.bara;
    g.renderer.setClearColor(0, 0); g.renderer.shadowMap.autoUpdate = true; g.renderer.render(g.scene, g.camera);
    return g.renderer.domElement.toDataURL("image/png");
  }, j);
  writeFileSync(join(UT, `${j.name}.png`), Buffer.from(data.split(",")[1], "base64"));
}
await browser.close(); server.close();
execFileSync("python3", ["-c", `
import sys
from PIL import Image
ut, rot, d = sys.argv[1], sys.argv[2], int(sys.argv[3])
f, k = [Image.open(f"{ut}/{n}.png").convert("RGBA") for n in ("farja", "klot")]
o = Image.new("RGBA", k.size, (0, 0, 0, 0)); o.paste(f, (d, d)); o.alpha_composite(k)
o.crop((40, 110, 1360, 1310)).save(f"{rot}/logga.webp", quality=90, method=6)
`, UT, ROOT, String(skjut)], { stdio: "inherit" });
