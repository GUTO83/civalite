// Spelets tillstånd och regler. Körs på servern (supabase/functions/game); webbläsaren
// får bara det playerView() ger. Delas så att webbläsaren kan använda samma regler för visning.
// Reglerna ligger i moduler (uppdelade 2026-12-25) och hämtas härifrån av servern, webbläsaren och testerna. Här finns bara att skapa ett spel.
// Listan nedan går från grunden och uppåt: en modul använder bara dem som står före den, aldrig game.js (tests/moduler.mjs).
import { CIVS } from "./civs.js";
import { gridOf } from "./grid.js";
import { generateMap, findStartPositions, MAP_SHAPES, MAP_SIZES, PLAYER_COUNTS, shapeFits } from "./mapgen.js";
import { GAME_TEMPOS } from "./players.js";
import { makeRng } from "./rng.js";
import { START_TECHS } from "./techs.js";
import { isPassable, moveCost, terrainInfo } from "./terrain.js";
import { START_SETTLER, START_GUARD } from "./units.js";
import { DEFAULT_SPEED, RULES_VERSION, GAME_SPEEDS } from "./rules.js";
import { visibleTiles } from "./sight.js";
import { newUnit } from "./unitstate.js";

export * from "./units.js";         // enheterna
export * from "./rules.js";         // regelversionen, hastigheten, grundvärden
export * from "./unitnames.js";     // enhetens sort och namn
export * from "./buildings.js";     // byggnader, murar, projekt
export * from "./tiles.js";         // rutan: floder, kostnad, avkastning
export * from "./territory.js";     // boningens område, gränser, säte
export * from "./sight.js";         // vad en spelare ser just nu
export * from "./structures.js";    // vägar, broar, fästningar, hamnar
export * from "./equipment.js";     // utrustning och styrka
export * from "./unitstate.js";     // hälsa, poäng kvar, förskansning, vila
export * from "./connections.js";   // förbindelser och byråkrati
export * from "./cityresources.js"; // boningens resurser
export * from "./trade.js";         // handelsvägar
export * from "./relations.js";     // relationer, rykte, diplomati, passage
export * from "./raze.js";          // att förstöra
export * from "./claims.js";        // att utrusta, resursanspråk
export * from "./research.js";      // forskning
export * from "./cities.js";        // mat, produktion, tillväxt
export * from "./production.js";    // boningens bygge
export * from "./founding.js";      // anlägga boning, utöka gränsen, säte, namn
export * from "./workers.js";       // arbetarens arbeten, överlåta enhet
export * from "./conquest.js";      // erövrade boningar, ute ur spelet
export * from "./movement.js";      // förflyttning
export * from "./turn.js";          // avsluta turen
export * from "./leaving.js";       // ge upp, kicka
export * from "./view.js";          // spelarens vy
export * from "./replay.js";        // uppspelningen

// Skapar världen när spelet startar, för de spelare som tagit plats i lobbyn.
// Provar nya kartor tills alla får en bra startplats, och lottar vem som får vilken plats.
// `seed` styr kartan och lottningen och får aldrig skickas till spelarna (då kan de räkna
// fram hela världen). `decoSalt` är ett separat slumptal för utseendet (träd, stenar) som får skickas.
// civs: vald civilisation per plats (unika), eller tom.
/** @param {{ settings: { shape: string, size: string, players: number }, seed: number, decoSalt?: number, civs?: string[] }} opts */
export function createGame({ settings, seed, decoSalt = 1, civs = [], bots = [] }) {
  checkSettings(settings);
  const { shape, size, players, speed = DEFAULT_SPEED, tempo } = settings;
  if (civs.length && (civs.length !== players || civs.some(c => !CIVS[c]) || new Set(civs).size !== players))
    throw new Error("Alla spelare måste ha var sin civilisation");

  let map = null, starts = null;
  for (let attempt = 0; attempt < 60 && !starts; attempt++) {
    map = generateMap({ seed: ((seed >>> 0) + attempt * 104729) >>> 0, shape, size });
    // räcker inte avståndet efter 30 kartor godtas en ruta mindre, och sedan ännu en var sjätte karta: ett spel ska alltid gå att starta
    starts = findStartPositions(map, players, map.seed, Math.max(0, Math.ceil((attempt - 29) / 6)));
  }
  if (!starts) throw new Error("Kunde inte placera spelarna på kartan");

  // Slumpa vilken startplats varje spelare får
  const rng = makeRng((seed ^ 0x2f6b1d3) >>> 0);
  for (let i = starts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [starts[i], starts[j]] = [starts[j], starts[i]];
  }

  const grid = gridOf(map);
  const units = [];
  let nextId = 1;
  starts.forEach((s, seat) => {
    // bosättaren på startrutan, två krigare på de två bästa grannrutorna (lättast att gå på, sedan bäst mark)
    // (Gustafs önskemål 2026-12-12: två krigare; förut en). Bara en passerbar granne: båda krigarna där.
    units.push(newUnit(nextId++, seat, START_SETTLER, s.q, s.r));
    const best = grid.neighbors(grid.index(s.q, s.r))
      .filter(n => n.j !== undefined && isPassable(map.terrain[n.j]))
      .map(n => ({ ...grid.coord(n.j), t: map.terrain[n.j] }))
      .sort((a, b) => moveCost(a.t) - moveCost(b.t) || terrainInfo(b.t).startValue - terrainInfo(a.t).startValue);
    for (const k of [0, 1]) { const at = best[k] ?? best[0]; units.push(newUnit(nextId++, seat, START_GUARD, at.q, at.r)); }
  });

  const state = {
    rulesVersion: RULES_VERSION,
    // speltempot följer med in i spelet (rättat 2026-12-18: det försvann när spelet startade)
    settings: { shape, size, players, speed, ...(tempo ? { tempo } : {}) },
    map,
    decoSalt: decoSalt >>> 0,
    researchSalt: Math.floor(rng() * 4294967296) >>> 0,   // slumpen för forskningsvalen (hemlig, researchOffer)
    amountSalt: Math.floor(makeRng((seed ^ 0x51ed27a3) >>> 0)() * 4294967296) >>> 0,   // resursmängderna (hemlig, resourceAmount)
    civs: civs.length ? [...civs] : undefined,
    ...(bots.length ? { bots: [...bots] } : {}),
    turn: 1,
    currentSeat: 0,
    nextId,
    units,
    cities: [],
    improvements: {},                 // { rutindex: resurs } – rutor som en arbetare förädlat (för en resurs)
    improvedFor: {},                  // { rutindex: boningens id } – boningen som får resursen (arbetarens hemboning)
    roads: {},                        // { rutindex: 1 } – rutor med väg
    techs: starts.map(() => [...START_TECHS]),   // per spelare: teknologier (techs.js)
    research: starts.map(() => ({ tech: null, points: 0 })),   // per spelare: vad man forskar på och insamlad forskning
    explored: starts.map(() => []),   // per spelare: index för rutor man sett
  };
  starts.forEach((_, seat) => { state.explored[seat] = [...visibleTiles(state, seat)].sort((a, b) => a - b); });
  return state;
}

// Inställningar från "Nytt spel": form, storlek, antal platser i lobbyn och hastighet
export function checkSettings({ shape, size, players, speed = DEFAULT_SPEED, tempo }) {
  if (tempo !== undefined && !GAME_TEMPOS[tempo]) throw new Error("Ogiltigt turtempo");
  if (!MAP_SHAPES[shape] || !MAP_SIZES[size] || !PLAYER_COUNTS.includes(players) || !GAME_SPEEDS[speed]) throw new Error("Ogiltiga inställningar");
  if (!shapeFits(shape, size)) throw new Error("Kontinenter kräver kartstorleken mellan eller stor");
  if (players > MAP_SIZES[size].maxPlayers) throw new Error(`Kartan rymmer högst ${MAP_SIZES[size].maxPlayers} spelare`);
  if (!GAME_SPEEDS[speed].available) throw new Error(`Hastigheten ${GAME_SPEEDS[speed].name} går inte att välja än`);
}
