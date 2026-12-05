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
const SEG = 6;            // varje kant delas i så många bitar, så att bandet kan följa kullarna
const LIFT = 0.014;       // så högt över marken
const DASH_W = 0.03;      // skiljelinjens halva bredd (andel av rutans radie)
const DASHES = 9;         // streck och mellanrum längs en kant (udda: streck i båda ändar)
const mats = new Map();
const borderMat = (color, opacity = 0.9) => {
  const key = `${color}|${opacity}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide,
    depthWrite: false, depthTest: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,   // inte där en figur syns
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }));
  return mats.get(key);
};

// areas: [{ tiles: [rutindex], color, owner }]. hillHeight(i, lx, lz): kullens höjd i en punkt på rutan
// eller null (terrain.hillHeight). Ger en Group; ta bort den med disposeBorders.
export function buildBorders(map, grid, areas, hillHeight = null) {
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
        for (let s = 0; s < SEG; s++) {
          const u0 = s / SEG, u1 = (s + 1) / SEG;
          const ex = u => ax + (bx - ax) * u, ez = u => az + (bz - az) * u;
          const A = point(ex(u0), ez(u0)), B = point(ex(u1), ez(u1));
          const a = point(ex(u0) * BORDER_IN, ez(u0) * BORDER_IN), b = point(ex(u1) * BORDER_IN, ez(u1) * BORDER_IN);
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
