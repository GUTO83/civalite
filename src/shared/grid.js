// Kartans rutnät: vilka rutor som finns, i vilken ordning (index i kartans terrain-lista),
// grannar, avstånd och läge i världen. Allt som räknar med grannar eller avstånd går hit,
// så att kartans form bara finns på ett ställe.
//
// Två former:
//   rektangel: { width, height, wrapX } – rader av rutor; med wrapX går kartan runt
//              öster–väster som en jordglob i Civilization (rutan längst till höger är
//              granne med rutan längst till vänster). Norr och söder tar slut.
//   sexhörning: { radius } – den äldre kartformen, för spel som startades innan.
//
// Rutor anges med axiella koordinater (q, r) som i hex.js. På rektangeln är r raden och
// udda rader är förskjutna ett halvt steg åt höger. Koordinaterna i spelet är alltid de
// "riktiga" (inom kartan); index() tar även emot koordinater utanför kanten öster/väster
// och räknar om dem.

import { DIRS, hexDist, hexesInRadius, key, toWorld } from "./hex.js";

const SQ3 = Math.sqrt(3);
const cache = new Map();

// Rutnätet för en karta (eller spelarens vy av den), sparat så att det bara byggs en gång
export function gridOf(map) {
  const id = map.width ? `rect:${map.width}x${map.height}:${map.wrapX ? 1 : 0}` : `hex:${map.radius}`;
  if (!cache.has(id)) cache.set(id, map.width ? rectGrid(map.width, map.height, !!map.wrapX) : hexGrid(map.radius));
  return cache.get(id);
}

// Gemensamt för båda formerna: grannar per ruta, räknade en gång
function finish(grid) {
  const nbs = [];
  for (let i = 0; i < grid.count; i++) {
    const { q, r } = grid.coord(i);
    nbs.push(DIRS.map(([dq, dr], d) => ({ d, j: grid.index(q + dq, r + dr) })));
  }
  // Grannar till ruta i: [{ d, j }] med riktning d (index i DIRS) och grannens index j
  // (undefined utanför kartan)
  grid.neighbors = i => nbs[i];
  grid.indices = () => Array.from({ length: grid.count }, (_, i) => i);
  return grid;
}

function rectGrid(width, height, wrapX) {
  const toAxial = (col, row) => ({ q: col - Math.floor(row / 2), r: row });
  const cx = SQ3 * (width - 0.5) / 2, cz = 1.5 * (height - 1) / 2;
  return finish({
    kind: "rect", width, height, wrapX,
    count: width * height,
    coord: i => toAxial(i % width, Math.floor(i / width)),
    index(q, r) {
      if (r < 0 || r >= height) return undefined;
      let col = q + Math.floor(r / 2);
      if (wrapX) col = ((col % width) + width) % width;
      else if (col < 0 || col >= width) return undefined;
      return r * width + col;
    },
    // Avstånd i rutor; runt jorden räknas den kortaste vägen
    dist(a, b) {
      if (!wrapX) return hexDist(a, b);
      return Math.min(hexDist(a, b), hexDist(a, { q: b.q + width, r: b.r }), hexDist(a, { q: b.q - width, r: b.r }));
    },
    // Läge i världen, med kartans mitt i (0, 0)
    pos(q, r) { const w = toWorld(q, r); return { x: w.x - cx, z: w.z - cz }; },
    // Hur långt det är till kartans kant (norr/söder, och öster/väster om kartan inte går runt)
    edgeDist(i) {
      const row = Math.floor(i / width), col = i % width;
      const ns = Math.min(row, height - 1 - row);
      return wrapX ? ns : Math.min(ns, col, width - 1 - col);
    },
    // Halva kartans bredd och höjd i världen
    half: { x: SQ3 * width / 2, z: 1.5 * height / 2 },
    // Rutor utanför kartan, ut till `margin` rutor (för molnen runt den). Går kartan runt
    // finns bara norr och söder om den; öster och väster om kanten fortsätter kartan.
    outside(margin) {
      const out = [];
      const [c0, c1] = wrapX ? [0, width] : [-margin, width + margin];
      for (let row = -margin; row < height + margin; row++)
        for (let col = c0; col < c1; col++)
          if (row < 0 || row >= height || col < 0 || col >= width) out.push(toAxial(col, row));
      return out;
    },
    // Ett varv runt jorden i världen (0 om kartan inte går runt)
    wrapWidth: wrapX ? SQ3 * width : 0,
  });
}

function hexGrid(radius) {
  const hexes = hexesInRadius(radius);
  const idx = new Map(hexes.map((h, i) => [key(h.q, h.r), i]));
  const center = { q: 0, r: 0 };
  return finish({
    kind: "hex", radius, wrapX: false,
    count: hexes.length,
    coord: i => hexes[i],
    index: (q, r) => idx.get(key(q, r)),
    dist: hexDist,
    pos: (q, r) => toWorld(q, r),
    edgeDist: i => radius - hexDist(hexes[i], center),
    half: { x: SQ3 * radius + 1, z: SQ3 * radius + 1 },
    outside: margin => hexesInRadius(radius + margin).filter(h => !idx.has(key(h.q, h.r))),
    wrapWidth: 0,
  });
}
