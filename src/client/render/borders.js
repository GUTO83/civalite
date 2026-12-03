// Gränsen runt boningarnas områden: ett band i ägarens färg längs områdets ytterkanter, på
// insidan. Ritas bara på rutor man känner till. Bandet följer kullarnas yta och ritas ovanpå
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
const SEG = 6;            // varje kant delas i så många bitar, så att bandet kan följa kullarna
const LIFT = 0.014;       // så högt över marken
const mats = new Map();
const borderMat = color => {
  if (!mats.has(color)) mats.set(color, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    depthWrite: false, depthTest: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,   // inte där en figur syns
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }));
  return mats.get(color);
};

// areas: [{ tiles: [rutindex], color }]. hillHeight(i, lx, lz): kullens höjd i en punkt på rutan
// eller null (terrain.hillHeight). Ger en Group; ta bort den med disposeBorders.
export function buildBorders(map, grid, areas, hillHeight = null) {
  const group = new THREE.Group();
  for (const { tiles, color } of areas) {
    const area = new Set(tiles);
    const pts = [];
    for (const i of area) {
      const t = map.terrain[i];
      if (t == null) continue;
      const { q, r } = grid.coord(i);
      const { x, z } = grid.pos(q, r), flat = surfaceHeight(t);
      const point = (lx, lz) => [x + lx, (hillHeight?.(i, lx, lz) ?? flat) + LIFT, z + lz];
      for (const { d, j } of grid.neighbors(i)) {
        if (j !== undefined && area.has(j)) continue;
        const [[ax, az], [bx, bz]] = edgeCorners[d];
        for (let s = 0; s < SEG; s++) {
          const u0 = s / SEG, u1 = (s + 1) / SEG;
          const ex = u => ax + (bx - ax) * u, ez = u => az + (bz - az) * u;
          const A = point(ex(u0), ez(u0)), B = point(ex(u1), ez(u1));
          const a = point(ex(u0) * BORDER_IN, ez(u0) * BORDER_IN), b = point(ex(u1) * BORDER_IN, ez(u1) * BORDER_IN);
          pts.push(...A, ...B, ...b, ...A, ...b, ...a);
        }
      }
    }
    if (!pts.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const band = new THREE.Mesh(geo, borderMat(color));
    band.renderOrder = 2;   // efter den genomskinliga havsytan och terrängen, före markeringarna
    group.add(band);
  }
  return group;
}
export const disposeBorders = group => group.traverse(o => o.geometry?.dispose());
