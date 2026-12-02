// Hexmatematik med axiella koordinater (q, r), spetsen uppåt i z-led.
// Delas mellan webbläsaren och servern (Supabase Edge Function), så inga webbläsar-API:er här.

// Grannarnas riktningar. Ordningen är fast: floder sparar riktningar som index i den här listan.
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export const key = (q, r) => q + "," + r;

export const hexDist = (a, b) =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

export const neighborCoords = (q, r) => DIRS.map(([dq, dr]) => ({ q: q + dq, r: r + dr }));

// Alla rutor inom radien, i en fast ordning. Kartans terräng lagras i den här ordningen.
export function hexesInRadius(radius) {
  const out = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius), r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) out.push({ q, r });
  }
  return out;
}

// Ruta -> position i världen (rutans omkrets-radie är `size`)
export const toWorld = (q, r, size = 1) => ({
  x: size * Math.sqrt(3) * (q + r / 2),
  z: size * 1.5 * r,
});
