// Gränsen runt boningarnas områden: ett band i ägarens färg längs områdets ytterkanter, på
// insidan. Ritas bara på rutor man känner till; över vatten ovanför havsytan.
import * as THREE from "three";
import { DIRS, toWorld } from "../../shared/hex.js";
import { surfaceHeight } from "./terrain.js";

const BORDER_IN = 0.86;   // bandets inre kant, andel av rutans radie
const edgeCorners = DIRS.map(([dq, dr]) => {
  const w = toWorld(dq, dr), a = Math.atan2(w.z, w.x);
  return [a - Math.PI / 6, a + Math.PI / 6].map(b => [Math.cos(b), Math.sin(b)]);
});
const mats = new Map();
const borderMat = color => {
  if (!mats.has(color)) mats.set(color, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  return mats.get(color);
};

// areas: [{ tiles: [rutindex], color }]. Ger en Group; ta bort den med disposeBorders.
export function buildBorders(map, grid, areas) {
  const group = new THREE.Group();
  for (const { tiles, color } of areas) {
    const area = new Set(tiles);
    const pts = [];
    for (const i of area) {
      const t = map.terrain[i];
      if (t == null) continue;
      const { q, r } = grid.coord(i);
      const { x, z } = grid.pos(q, r), y = surfaceHeight(t) + 0.014;
      for (const { d, j } of grid.neighbors(i)) {
        if (j !== undefined && area.has(j)) continue;
        const [[ax, az], [bx, bz]] = edgeCorners[d];
        const A = [x + ax, y, z + az], B = [x + bx, y, z + bz];
        const a = [x + ax * BORDER_IN, y, z + az * BORDER_IN], b = [x + bx * BORDER_IN, y, z + bz * BORDER_IN];
        pts.push(...A, ...B, ...b, ...A, ...b, ...a);
      }
    }
    if (!pts.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const band = new THREE.Mesh(geo, borderMat(color));
    band.renderOrder = 2;   // efter den genomskinliga havsytan, så att gränsen inte dämpas av vattnet
    group.add(band);
  }
  return group;
}
export const disposeBorders = group => group.traverse(o => o.geometry?.dispose());
