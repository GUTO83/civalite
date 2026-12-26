// Trafik mellan egna boningar som har förbindelse (Gustafs önskemål 2026-12-26, vald efter provbild): en oxkärra på vägen och en segelbåt på
// floden, sjövägen och mellan hamnar (samma båt, lite mindre på floden så att den ryms; Gustafs önskemål 2026-12-26). En färd per boning, till nästa egna boning på vägen hem till sätet, fram och tillbaka. Bara att titta på: går inte att trycka på.
// Varje sort är en enda form som ritas i ett anrop hur många de än är (InstancedMesh), och de kastar ingen riktig skugga, för då måste
// skuggorna ritas om i varje bild; i stället en mörk fläck under (docs/prestanda.md).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { laneArms } from "./lanes.js";
import { homeRoutes, alongRiver, hasRiver, roadsOf, lanesOf } from "../../shared/game.js";
import { isSea } from "../../shared/terrain.js";
import { material, tone, PIECE_STENCIL, COLORS } from "./palette.js";

const SPEED = 0.24, REST = 1.6, SIZE = { cart: 1.1, boat: 1.2, sail: 1.5 };   // rutor (världsmått) per sekund, vila i varje ände i sekunder
// så långt från boningens mitt vänder den; så långt ut rundar kärran en figur på vägen; närmare än så göms båten, och kärran på en bro (där den inte kan runda)
const TOWN_EDGE = 0.72, UNIT_R = 0.32, UNIT_HIDE = 0.34, CART_HIDE = 0.24;
const DIM = 0.34, MOST = 24, KEEP = 0.035;

// ---- Formerna, längs +x ----
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), ico = r => new THREE.IcosahedronGeometry(r, 0);
const WOOD = "#9a6433", DARK = "#6b4322", SACK = "#d9c08a", SACK2 = "#c7a76b", OX = "#8a5a36";
export function shape(build) {
  const parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  build((geo, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(tone(color)), n = g.attributes.position.count;
    for (const name of Object.keys(g.attributes)) if (name !== "position") g.deleteAttribute(name);
    g.computeVertexNormals();
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    parts.push(g);
  });
  const out = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return out;
}
// Trianglar i båda riktningarna (syns från båda sidor). tris: [[p, p, p], …] med p = [x, y, z]
const skin = tris => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flatMap(([a, b, c]) => [...a, ...b, ...c, ...a, ...c, ...b]), 3));
  return g;
};
const quads = rows => skin(rows.slice(1).flatMap((row, k) => row.slice(1).flatMap((p, n) => [[rows[k][n], p, rows[k][n + 1]], [rows[k][n], row[n], p]])));
// Skrovet: rundat, smalnar mot stävarna som höjer sig, med en ljus reling och ett däck
const LONG = 0.14, STATIONS = [-1, -0.86, -0.6, -0.25, 0.15, 0.55, 0.84, 1];
function hull(put) {
  const wide = t => 0.052 * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.6), 0.75), rim = t => 0.036 + 0.05 * Math.abs(t) ** 2.8, keel = t => -0.012 + 0.05 * Math.abs(t) ** 3.4;
  const at = (t, side, up) => [t * LONG, keel(t) + (rim(t) - keel(t)) * up, wide(t) * side];
  put(quads(STATIONS.map(t => [at(t, -0.98, 0.62), at(t, -0.66, 0.16), at(t, 0, 0), at(t, 0.66, 0.16), at(t, 0.98, 0.62)])), "#7a4a26", 0, 0, 0);
  for (const s of [-1, 1]) put(quads(STATIONS.map(t => [at(t, s * 0.98, 0.62), at(t, s, 1)])), "#a86f3a", 0, 0, 0);
  for (const s of [-1, 1]) STATIONS.slice(1).forEach((t, k) => {   // relingen
    const a = at(STATIONS[k], s, 1), b = at(t, s, 1), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = Math.hypot(dx, dz);
    put(new THREE.BoxGeometry(Math.hypot(flat, dy) + 0.003, 0.008, 0.009).rotateZ(Math.atan2(dy, flat)), "#d3a263", (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, -Math.atan2(dz, dx), 0);
  });
  put(quads(STATIONS.slice(1, -1).map(t => [[t * LONG, 0.022, -wide(t) * 0.94], [t * LONG, 0.022, wide(t) * 0.94]])), "#5d3a1e", 0, 0, 0);
  for (const x of [-0.052, 0.062]) put(box(0.014, 0.008, 0.088), "#b98249", x, 0.034, 0);   // tofter
  put(ico(0.021), SACK, -0.084, 0.037, 0.008); put(ico(0.018), SACK2, -0.078, 0.036, -0.018, 0.5); put(box(0.026, 0.024, 0.026), "#b98249", 0.088, 0.036, 0, 0, 0.4);
}
const SHAPES = {
  cart: () => shape(put => {
    for (const z of [-0.062, 0.062]) { put(cyl(0.052, 0.052, 0.014, 10), DARK, -0.09, 0.052, z, Math.PI / 2); put(cyl(0.031, 0.031, 0.017, 10), "#c08d55", -0.09, 0.052, z, Math.PI / 2); put(cyl(0.012, 0.012, 0.024, 6), DARK, -0.09, 0.052, z, Math.PI / 2); }
    put(box(0.15, 0.014, 0.096), WOOD, -0.09, 0.066, 0);
    for (const z of [-0.045, 0.045]) put(box(0.15, 0.034, 0.009), WOOD, -0.09, 0.088, z);
    put(box(0.009, 0.034, 0.096), WOOD, -0.162, 0.088, 0);
    put(ico(0.036), SACK, -0.126, 0.1, 0.012, 0, 0.4); put(ico(0.034), SACK2, -0.07, 0.1, -0.016, 0.3); put(ico(0.028), SACK, -0.096, 0.128, 0.004, 0.8);
    put(box(0.14, 0.01, 0.012), DARK, 0.03, 0.07, 0);
    put(box(0.115, 0.056, 0.052), OX, 0.09, 0.078, 0); put(box(0.042, 0.036, 0.034), OX, 0.165, 0.093, 0); put(box(0.015, 0.02, 0.026), "#d9b48c", 0.189, 0.086, 0);
    for (const s of [-1, 1]) { put(new THREE.ConeGeometry(0.007, 0.034, 5), "#efe6d0", 0.164, 0.12, s * 0.026, s * 0.7); for (const x of [0.048, 0.13]) put(box(0.015, 0.052, 0.015), "#6f4527", x, 0.026, s * 0.017); }
    put(box(0.012, 0.012, 0.09), DARK, 0.118, 0.112, 0);
  }),
  sail: color => shape(put => {
    hull(put);
    put(cyl(0.005, 0.007, 0.265, 6), DARK, 0.012, 0.15, 0);
    // råseglet: ränder på höjden, buktar framåt av vinden; vridet så att det syns uppifrån åt alla håll
    const turn = -0.75, H = 5, wind = (u, v) => [0.012 + 0.04 * Math.sin(Math.PI * Math.min(1, v * 1.05)) * (1 - 0.45 * (2 * u - 1) ** 2), 0.252 - v * 0.152, (u - 0.5) * (0.158 + 0.012 * v)];
    for (let k = 0; k < 5; k++) put(quads(Array.from({ length: H + 1 }, (_, n) => [k / 5, (k + 0.5) / 5, (k + 1) / 5].map(u => wind(u, n / H)))).rotateY(turn), k % 2 ? "#f6eeda" : color, 0.012, 0, 0);
    put(cyl(0.0048, 0.0048, 0.178, 5).rotateX(Math.PI / 2).rotateY(turn), DARK, 0.018, 0.254, 0);
    put(skin([[[0, 0, 0], [0, 0.026, 0], [-0.052, 0.013, 0.006]]]), color, 0.012, 0.264, 0);   // vimpel
  }),
};

// ---- Vägen ----
// Den kortaste vägen längs rutans egna linjer (vägens eller flodens, lokala punkter [x, z, y?]) från punkten närmast a till den närmast b
function follow(lines, a, b) {
  const pts = [], next = [], near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  for (const line of lines) line.forEach((p, k) => { pts.push(p); next.push([]); if (k) { next.at(-1).push(pts.length - 2); next[pts.length - 2].push(pts.length - 1); } });
  if (!pts.length) return [];
  let at = 0;   // linjernas ändar hör ihop med det närmaste på de andra linjerna
  for (const line of lines) { for (const k of [at, at + line.length - 1]) pts.forEach((p, n) => { if ((n < at || n >= at + line.length) && near(p, pts[k]) < 0.05) { next[k].push(n); next[n].push(k); } }); at += line.length; }
  const closest = q => pts.reduce((best, p, n) => (near(p, q) < near(pts[best], q) ? n : best), 0), from = closest(a), to = closest(b);
  const far = pts.map(() => Infinity), back = pts.map(() => null), open = new Set([from]);
  far[from] = 0;
  while (open.size) {
    let k = null;
    for (const n of open) if (k == null || far[n] < far[k]) k = n;
    open.delete(k);
    if (k === to) break;
    for (const n of next[k]) { const d = far[k] + near(pts[k], pts[n]); if (d < far[n]) { far[n] = d; back[n] = k; open.add(n); } }
  }
  if (far[to] === Infinity) return [];
  const out = [];
  for (let k = to; k != null; k = back[k]) out.push(pts[k]);
  return out.reverse();
}
// Sträckorna längs rutorna: [{ kind: "cart" | "boat" | "sail", points: [Vector3], tiles: [ruta per punkt] }]
function legsOf(route, { world, grid, terrain, seat, busy }) {
  const { map } = world, roads = roadsOf(world), towns = new Set(world.cities.filter(c => c.owner === seat).map(c => grid.index(c.q, c.r))), sea = i => isSea(map.terrain[i]);
  const place = i => { const c = grid.coord(i); return grid.pos(c.q, c.r); }, wrap = grid.wrapWidth || 0, roadLike = i => towns.has(i) || !!roads[i];
  const kindOf = (i, j) => {
    const d = [...grid.neighbors(i)].find(n => n.j === j)?.d;
    if (d == null) return null;   // en glugg genom outforskat
    return sea(i) || sea(j) ? "sail" : roadLike(i) && roadLike(j) ? "cart" : alongRiver(map, i, d) && hasRiver(map, j) ? "boat" : null;
  };
  const kinds = route.slice(1).map((j, k) => kindOf(route[k], j)), legs = [];
  let x0 = place(route[0]).x;
  const centres = route.map(i => { const p = place(i); let x = p.x; if (wrap) x += wrap * Math.round((x0 - x) / wrap); x0 = x; return [x, p.z]; });   // sammanhängande även över kartans skarv
  const edge = (k, n) => [(centres[n][0] - centres[k][0]) / 2, (centres[n][1] - centres[k][1]) / 2];
  const ground = (i, x, z) => terrain.borderHeight(i, x, z) ?? terrain.landTop;
  for (let k = 0; k < route.length; k++) {
    const i = route[k], before = k ? kinds[k - 1] : null, after = k < kinds.length ? kinds[k] : null, [cx, cz] = centres[k];
    const own = kind => (kind === "cart" ? terrain.roadLinesOf(i) : kind === "boat" ? terrain.riverLinesOf(i) : null);
    const piece = (kind, a, b) => {
      let pts;
      if (kind === "sail") {   // havet: mjukt från kant till kant; vid land bara fram till rutans mitt på vattensidan
        if (!sea(i)) return;
        const curve = (from, to) => Array.from({ length: 13 }, (_, n) => { const t = n / 12, u = 1 - t; return [u * u * from[0] + t * t * to[0], u * u * from[1] + t * t * to[1]]; });
        if (!lanesOf(world)[i]) pts = curve(a, b);
        else {   // på en sjöväg följer båten farleden och vänder vid bryggan, inte på stranden
          const arms = laneArms(world, grid, i);
          const half = (v, n) => {
            const l = Math.hypot(...v);
            if (!l) return [];
            const arm = arms.find(m => (m.x * v[0] + m.z * v[1]) / l > 0.99), line = arm ? arm.line : curve([0, 0], v).slice(0, 7);
            return sea(route[n]) ? line : line.filter(([x, z]) => Math.hypot(x, z) < 0.6);
          };
          const first = half(a, k - 1).reverse(), second = half(b, k + 1);
          pts = first.concat(first.length ? second.slice(1) : second);
        }
      } else pts = follow(own(kind), a, b);
      if (towns.has(i)) pts = pts.filter(p => Math.hypot(p[0], p[1]) >= TOWN_EDGE || (before && after && before === after));   // vänder vid boningens kant, men passerar genom den
      if (kind === "cart" && busy.has(i) && !hasRiver(map, i)) pts = pts.map(p => {   // rundar figuren som står på vägen
        const r = Math.hypot(p[0], p[1]);
        if (r >= UNIT_R) return p;
        const from = edge(k, k ? k - 1 : k + 1), l = Math.hypot(...from) || 1, side = [-from[1] / l, from[0] / l], along = (p[0] * from[0] + p[1] * from[1]) / l;
        const off = Math.sqrt(UNIT_R ** 2 - Math.min(UNIT_R, Math.abs(along)) ** 2), x = from[0] / l * along + side[0] * off, z = from[1] / l * along + side[1] * off;
        return [x, z, ground(i, x, z) + 0.008];
      });
      if (pts.length < 2) return;
      let leg = legs.at(-1);
      if (leg?.kind !== kind || leg.closed) legs.push(leg = { kind, points: [], tiles: [] });
      for (const p of pts) {
        const v = new THREE.Vector3(cx + p[0], kind === "cart" ? p[2] ?? ground(i, p[0], p[1]) + 0.008 : kind === "boat" ? p[2] ?? terrain.waterLevel : ground(i, p[0], p[1]), cz + p[1]);
        if (leg.points.length && leg.points.at(-1).distanceTo(v) < 1e-3) continue;
        leg.points.push(v); leg.tiles.push(i);
      }
    };
    const a = k ? edge(k, k - 1) : [0, 0], b = k < route.length - 1 ? edge(k, k + 1) : [0, 0];
    if (before === after) { if (before) piece(before, a, b); }
    else {   // byter mellan väg, flod och hav på rutan
      if (before) piece(before, a, before === "sail" ? [0, 0] : meet(own(before), after && own(after)));
      if (legs.length) legs.at(-1).closed = true;
      if (after) piece(after, after === "sail" ? [0, 0] : meet(own(after), before && own(before)), b);
    }
    if (after == null && legs.length) legs.at(-1).closed = true;
  }
  return legs.filter(l => l.points.length > 1);
}
// Var man byter: punkten på den egna linjen som ligger närmast den andra, annars rutans mitt
function meet(lines, others) {
  let best = [0, 0], least = Infinity;
  for (const p of others ? lines.flat() : []) for (const q of others.flat()) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < least) { least = d; best = p; } }
  return best;
}

// ---- Färderna ----
// Ger { group, update(dt, t), setRoutes(…), setHidden(on) }
export function createTraffic(still = false) {
  const group = new THREE.Group(), meshes = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YZX"), size = new THREE.Vector3(), at = new THREE.Vector3(), tint = new THREE.Color();
  let trips = [], key = "", colour = null, busySpots = [], seen = null, wrap = 0;
  const memory = new Map();   // boningens id -> var färden var, så att den fortsätter där när kartan ritas om
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1a2410, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shade = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), shadowMat, MOST);
  shade.frustumCulled = false; shade.count = 0;
  const bodyMat = Object.assign(material(0xffffff, "figure", { vertexColors: true }), PIECE_STENCIL);
  function paint(color) {
    if (colour === color) return;
    colour = color;
    for (const [kind, build] of Object.entries(SHAPES)) {
      meshes[kind]?.geometry.dispose(); meshes[kind]?.removeFromParent(); meshes[kind]?.dispose();
      const mesh = meshes[kind] = new THREE.InstancedMesh(build(color), bodyMat, MOST);
      for (let k = 0; k < MOST; k++) mesh.setColorAt(k, tint.set(0xffffff));
      mesh.frustumCulled = false; mesh.count = 0;
      group.add(mesh);
    }
    group.add(shade);
  }
  // world: spelarens vy. units: alla synliga enheter
  function setRoutes({ world, seat, grid, terrain, color, units }) {
    const homes = homeRoutes(world, seat), towns = new Map(world.cities.filter(c => c.owner === seat).map(c => [grid.index(c.q, c.r), c.id])), busy = new Set(units.map(u => grid.index(u.q, u.r)));
    const routes = Object.entries(homes).slice(0, MOST).map(([id, tiles]) => { const stop = tiles.findIndex((i, k) => k && towns.has(i)); return [id, stop > 0 ? tiles.slice(0, stop + 1) : tiles]; });
    seen = new Set(world.visible ?? []);
    wrap = grid.wrapWidth || 0;
    const now = JSON.stringify([routes, routes.map(([, tiles]) => tiles.filter(i => busy.has(i))), color]);
    if (now === key && trips.terrain === terrain) return;
    key = now;
    if (routes.length) paint(color);
    busySpots = units.map(u => grid.pos(u.q, u.r));
    trips = routes.map(([id, tiles]) => {
      const legs = legsOf(tiles, { world, grid, terrain, seat, busy });
      for (const leg of legs) { leg.far = [0]; for (let k = 1; k < leg.points.length; k++) leg.far.push(leg.far[k - 1] + leg.points[k].distanceTo(leg.points[k - 1])); }
      const length = legs.reduce((sum, l) => sum + l.far.at(-1), 0);
      const state = memory.get(id) ?? { part: ((Number(id) * 0.37) % 1 + 1) % 1, way: Number(id) % 2 ? 1 : -1, rest: 0, turn: null };   // inte i takt
      memory.set(id, state);
      return { id, legs, length, state };
    }).filter(t => t.length > 0.25);
    trips.terrain = terrain;
    update(0, 0);
  }
  function spot(trip, s) {
    for (const leg of trip.legs) {
      const l = leg.far.at(-1);
      if (s <= l || leg === trip.legs.at(-1)) {
        let k = 1;
        while (k < leg.far.length - 1 && leg.far[k] < s) k++;
        const a = leg.points[k - 1], b = leg.points[k], f = Math.max(0, Math.min(1, (s - leg.far[k - 1]) / (leg.far[k] - leg.far[k - 1] || 1)));
        // in i och ut ur ett byte: växer fram och försvinner, så att kärran inte bara blir en båt
        const first = leg === trip.legs[0], last = leg === trip.legs.at(-1), edge = Math.min(first ? 1 : s / 0.12, last ? 1 : (l - s) / 0.12);
        return { leg, a, b, f, tile: leg.tiles[f < 0.5 ? k - 1 : k], grow: Math.max(0.001, Math.min(1, edge)) };
      }
      s -= l;
    }
  }
  function update(dt, t) {
    if (!group.visible || !trips.length) { for (const mesh of [...Object.values(meshes), shade]) mesh.count = 0; return; }
    const n = { cart: 0, sail: 0 };
    let shades = 0;
    for (const trip of trips) {
      const s = trip.state;
      if (still) s.part = 0.5;
      else if (s.rest > 0) s.rest -= dt;
      else {
        s.part += s.way * dt * SPEED / trip.length;
        if (s.part >= 1 || s.part <= 0) { s.part = Math.max(0, Math.min(1, s.part)); s.way = s.part >= 1 ? -1 : 1; s.rest = REST; }
      }
      const { leg, a, b, f, tile, grow } = spot(trip, s.part * trip.length), kind = leg.kind;
      at.lerpVectors(a, b, f);
      if (wrap) at.x -= wrap * Math.round(at.x / wrap);
      const dx = (b.x - a.x) * s.way, dz = (b.z - a.z) * s.way, want = -Math.atan2(dz, dx), slope = Math.atan2((b.y - a.y) * s.way, Math.hypot(dx, dz) || 1);
      if (s.turn == null || s.kind !== kind) { s.turn = want; s.tilt = slope; } else {   // svänger mjukt, även när den vänder
        const d = Math.atan2(Math.sin(want - s.turn), Math.cos(want - s.turn));
        s.turn += Math.sign(d) * Math.min(Math.abs(d), dt * 2.6); s.tilt += (slope - s.tilt) * Math.min(1, dt * 5);
      }
      s.kind = kind;
      if (!still) { at.x += Math.sin(s.turn) * KEEP; at.z += Math.cos(s.turn) * KEEP; }   // håller till höger, så att två som möts inte går genom varandra
      let big = SIZE[kind] * grow;
      const room = kind === "cart" ? CART_HIDE : UNIT_HIDE;
      for (const p of busySpots) { let ux = Math.abs(p.x - at.x); if (wrap) ux = Math.min(ux, wrap - ux); const r = Math.hypot(ux, p.z - at.z); if (r < room) big *= Math.max(0.001, 1 - (room - r) / 0.12); }
      if (kind === "cart") at.y += s.rest > 0 || still ? 0 : Math.abs(Math.sin(t * 7 + Number(trip.id))) * 0.004;
      else at.y += Math.sin(t * 1.7 + Number(trip.id)) * 0.004;
      const form = kind === "cart" ? "cart" : "sail", mesh = meshes[form], roll = kind === "cart" ? 0 : Math.sin(t * 1.3 + Number(trip.id)) * 0.05;
      mesh.setMatrixAt(n[form], m.compose(at, q.setFromEuler(e.set(roll, s.turn, kind === "sail" ? 0 : s.tilt)), size.setScalar(Math.max(0.001, big))));
      mesh.setColorAt(n[form]++, tint.setScalar(seen.has(tile) ? 1 : DIM));   // i dunkel som rutan
      if (kind === "cart" && big > 0.2) { at.y += 0.004; shade.setMatrixAt(shades++, m.compose(at, q, size.set(0.2 * big, 1, 0.085 * big))); }
    }
    for (const [kind, mesh] of Object.entries(meshes)) { mesh.count = n[kind]; mesh.visible = n[kind] > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    shade.count = shades; shade.visible = shades > 0; shade.instanceMatrix.needsUpdate = true;
  }
  return { group, update, setRoutes, setHidden: on => { group.visible = !on; }, get trips() { return trips; } };
}
