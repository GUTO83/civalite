// Spelets tillstånd och regler. Körs på servern (supabase/functions/game); webbläsaren
// får bara det playerView() ger. Delas så att webbläsaren kan använda samma regler för visning.

import { generateMap, findStartPositions, indexMap, isPassable, MAP_SHAPES, MAP_SIZES, PLAYER_COUNTS } from "./mapgen.js";
import { hexesInRadius, hexDist, neighborCoords, key } from "./hex.js";

export const RULES_VERSION = 1;
export const SIGHT = 2;   // hur många rutor enheter ser
export const PLAYER_COLORS = ["#d8453d", "#3a7bd5", "#e9b824", "#8e5cc9"];

// Skapar ett nytt parti. Provar nya kartor tills alla spelare får en bra startplats.
// `seed` styr kartan och får aldrig skickas till spelarna (då kan de räkna fram hela världen).
// `decoSalt` är ett separat slumptal för utseendet (träd, stenar) som får skickas.
export function createGame({ settings, seed, decoSalt = 1 }) {
  const { shape, size, players } = settings;
  if (!MAP_SHAPES[shape] || !MAP_SIZES[size] || !PLAYER_COUNTS.includes(players)) throw new Error("Ogiltiga inställningar");

  let map = null, starts = null;
  for (let attempt = 0; attempt < 40 && !starts; attempt++) {
    map = generateMap({ seed: ((seed >>> 0) + attempt * 104729) >>> 0, shape, size });
    starts = findStartPositions(map, players);
  }
  if (!starts) throw new Error("Kunde inte placera spelarna på kartan");

  const idx = indexMap(map.radius);
  const units = [];
  let nextId = 1;
  starts.forEach((s, seat) => {
    // nybyggaren på startrutan, krigaren på bästa grannrutan (helst fält)
    units.push({ id: nextId++, owner: seat, type: "settler", q: s.q, r: s.r });
    const rank = t => ({ field: 0, hill: 1, forest: 2 })[t] ?? 9;
    const next = neighborCoords(s.q, s.r)
      .map(n => ({ ...n, t: map.terrain[idx.get(key(n.q, n.r))] }))
      .filter(n => n.t && isPassable(n.t))
      .sort((a, b) => rank(a.t) - rank(b.t))[0];
    units.push({ id: nextId++, owner: seat, type: "warrior", q: next.q, r: next.r });
  });

  const state = {
    rulesVersion: RULES_VERSION,
    settings: { shape, size, players },
    map,
    decoSalt: decoSalt >>> 0,
    turn: 1,
    currentSeat: 0,
    nextId,
    units,
    cities: [],
    explored: starts.map(() => []),   // per spelare: index för rutor man sett
  };
  starts.forEach((_, seat) => { state.explored[seat] = [...visibleTiles(state, seat)].sort((a, b) => a - b); });
  return state;
}

// Startar partiet med de spelare som gått med (platserna 0 … count-1). Lediga platsers
// enheter tas bort; spelare 1 har första turen. Ger ett nytt tillstånd.
export function startGame(state, count) {
  if (count < 2 || count > state.settings.players) throw new Error("Ogiltigt antal spelare");
  return {
    ...state,
    settings: { ...state.settings, players: count },
    units: state.units.filter(u => u.owner < count),
    explored: state.explored.slice(0, count),
    turn: 1,
    currentSeat: 0,
  };
}

// Rutor som spelaren ser just nu (index i kartans terrain-lista)
export function visibleTiles(state, seat) {
  const { radius } = state.map;
  const hexes = hexesInRadius(radius);
  const seen = new Set();
  const eyes = [...state.units, ...state.cities].filter(o => o.owner === seat);
  hexes.forEach((h, i) => { if (eyes.some(e => hexDist(e, h) <= SIGHT)) seen.add(i); });
  return seen;
}

// Det en spelare får se av partiet: utforskad terräng (övrigt är null), enheter och
// städer inom synhåll. Ingen seed. Det här är vad servern skickar till webbläsaren.
export function playerView(state, seat) {
  const visible = visibleTiles(state, seat);
  const explored = new Set(state.explored[seat]);
  for (const i of visible) explored.add(i);
  const idx = indexMap(state.map.radius);
  const seen = o => visible.has(idx.get(key(o.q, o.r)));
  return {
    rulesVersion: state.rulesVersion,
    seat,
    turn: state.turn,
    currentSeat: state.currentSeat,
    settings: state.settings,
    map: {
      radius: state.map.radius,
      terrain: state.map.terrain.map((t, i) => (explored.has(i) ? t : null)),
    },
    decoSalt: state.decoSalt,
    visible: [...visible].sort((a, b) => a - b),
    units: state.units.filter(seen),
    cities: state.cities.filter(seen),
  };
}
