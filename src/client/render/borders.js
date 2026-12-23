// Gränsen runt boningarnas områden: ett band i ägarens färg längs områdets ytterkanter, på
// insidan. Mellan två boningar med samma ägare: en smal, streckad skiljelinje mitt på kanten i stället
// (Gustafs beslut 2026-12-05). Ritas bara på rutor man känner till. Bandet följer kullarnas yta och ritas ovanpå
// terrängen och vattnet (ingen djuptest, efter havsytan), men inte där en figur eller boning
// syns (stencil, se PIECE_STENCIL i palette.js): en gräns går aldrig genom en figur.
import * as THREE from "three";
import { DIRS, toWorld } from "../../shared/hex.js";
import { surfaceHeight } from "./terrain.js";

const BORDER_IN = 0.86;   // bandets inre kant, andel av rutans radie
const edgeCorners = DIRS.map(([dq, dr]) => {
  const w = toWorld(dq, dr), a = Math.atan2(w.z, w.x);
  return [a - Math.PI / 6, a + Math.PI / 6].map(b => [Math.cos(b), Math.sin(b)]);
});
// för varje kant: grannarna som delar dess två hörn (riktningarna 60° åt var sitt håll)
const angleOf = ([dq, dr]) => { const w = toWorld(dq, dr); return Math.atan2(w.z, w.x); };
const angDiff = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
const cornerNeighbors = DIRS.map(dir => {
  const a = angleOf(dir);
  return [-Math.PI / 3, Math.PI / 3].map(o => DIRS.findIndex(e => angDiff(angleOf(e), a + o) < 0.1));
});
const SEG = 6;            // varje kant delas i så många bitar, så att bandet kan följa kullarna
const SEG_WATER = 24;     // finare vid floder och vatten, så att bandet följer slänten ned till vattenytan
const LIFT = 0.014;       // så högt över marken
const DASH_W = 0.065;     // skiljelinjens halva bredd (andel av rutans radie; 0,03 → 0,045 → 0,065, Gustafs önskemål 2026-12-06 och 2026-12-10)
const DASHES = 9;         // streck och mellanrum längs en kant (udda: streck i båda ändar)
const mats = new Map();
// Djuptesten räknar bandet som BIAS närmare kameran än det är: då skyms det av berg och kullar som står framför, men sjunker aldrig
// ned i marken, vattnet eller kullen det ligger på (Gustafs önskemål 2026-12-23)
const BIAS = 0.22;
const nearer = m => {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vec4 near4 = projectionMatrix * vec4(mvPosition.xyz * (1.0 - ${BIAS.toFixed(2)} / max(length(mvPosition.xyz), 1.0)), 1.0);
      gl_Position.z = near4.z / near4.w * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => "border";
  return m;
};
const borderMat = (color, opacity = 0.9) => {
  const key = `${color}|${opacity}`;
  if (!mats.has(key)) mats.set(key, nearer(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide,
    depthWrite: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,   // inte där en figur syns
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp })));
  return mats.get(key);
};

// areas: [{ tiles: [rutindex], color, owner }]. hillHeight(i, lx, lz): kullens höjd i en punkt på rutan
// eller null (terrain.borderHeight). fine(i): rutan har flod, vatten eller berg (terrain.hasDetail). Ger en Group; ta bort den med disposeBorders.
export function buildBorders(map, grid, areas, hillHeight = null, fine = () => false) {
  const group = new THREE.Group();
  // vilket område (index i areas) varje ruta hör till, för att se om grannen är en annan egen boning
  const areaOf = new Map();
  areas.forEach((a, n) => { for (const i of a.tiles) areaOf.set(i, n); });
  areas.forEach(({ tiles, color, owner }, n) => {
    const area = new Set(tiles);
    const pts = [], dash = [];
    for (const i of area) {
      const t = map.terrain[i];
      if (t == null) continue;
      const { q, r } = grid.coord(i);
      const { x, z } = grid.pos(q, r), flat = surfaceHeight(t);
      const point = (lx, lz) => [x + lx, (hillHeight?.(i, lx, lz) ?? flat) + LIFT, z + lz];
      const nb = [];
      for (const { d, j } of grid.neighbors(i)) nb[d] = j;
      for (const { d, j } of grid.neighbors(i)) {
        if (j !== undefined && area.has(j)) continue;
        const [[ax, az], [bx, bz]] = edgeCorners[d];
        const other = j === undefined ? undefined : areaOf.get(j);
        if (other !== undefined && owner != null && areas[other].owner === owner) {
          // en annan egen boning: smal streckad linje mitt på kanten, ritas bara från ena sidan
          if (other < n || map.terrain[j] == null) continue;
          for (let s = 0; s < DASHES; s += 2) {
            const u0 = s / DASHES, u1 = (s + 1) / DASHES;
            const ex = u => ax + (bx - ax) * u, ez = u => az + (bz - az) * u;
            const A = point(ex(u0) * (1 + DASH_W), ez(u0) * (1 + DASH_W)), B = point(ex(u1) * (1 + DASH_W), ez(u1) * (1 + DASH_W));
            const a = point(ex(u0) * (1 - DASH_W), ez(u0) * (1 - DASH_W)), b = point(ex(u1) * (1 - DASH_W), ez(u1) * (1 - DASH_W));
            dash.push(...A, ...B, ...b, ...A, ...b, ...a);
          }
          continue;
        }
        // bandets inre hörn: i ett utåtvänt hörn (bara den här rutan i området) in mot rutans mitt; där gränsen
        // fortsätter längs en grannruta i samma område läggs hörnet på kanten mellan de två rutorna, så att
        // banden möts i en gemensam punkt med samma bredd (Gustafs önskemål 2026-12-06)
        const out = toWorld(...DIRS[d]);
        const inner = ([vx, vz], k) => {
          const n = nb[cornerNeighbors[d][k]];
          if (n === undefined || !area.has(n)) return [vx * BORDER_IN, vz * BORDER_IN];
          const ox = vx - out.x, oz = vz - out.z, len = Math.hypot(ox, oz) || 1;
          return [vx + ox / len * (1 - BORDER_IN), vz + oz / len * (1 - BORDER_IN)];
        };
        const [ix0, iz0] = inner([ax, az], 0), [ix1, iz1] = inner([bx, bz], 1);
        const seg = fine(i) ? SEG_WATER : SEG;
        for (let s = 0; s < seg; s++) {
          const u0 = s / seg, u1 = (s + 1) / seg;
          const ex = u => ax + (bx - ax) * u, ez = u => az + (bz - az) * u;
          const ix = u => ix0 + (ix1 - ix0) * u, iz = u => iz0 + (iz1 - iz0) * u;
          const A = point(ex(u0), ez(u0)), B = point(ex(u1), ez(u1));
          const a = point(ix(u0), iz(u0)), b = point(ix(u1), iz(u1));
          pts.push(...A, ...B, ...b, ...A, ...b, ...a);
        }
      }
    }
    for (const [list, opacity] of [[pts, 0.9], [dash, 0.75]]) {
      if (!list.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
      const band = new THREE.Mesh(geo, borderMat(color, opacity));
      band.renderOrder = 2;   // efter den genomskinliga havsytan och terrängen, före markeringarna
      group.add(band);
    }
  });
  return group;
}
export const disposeBorders = group => group.traverse(o => o.geometry?.dispose());
