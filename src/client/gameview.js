// Spelvyn: visar partiet ur spelarens perspektiv, så som servern skickar det.
// Okänd terräng är null och ligger under moln; andra spelares enheter syns bara inom synhåll.
import { createScene } from "./render/scene.js";
import { buildTerrain, standHeight } from "./render/terrain.js";
import { makeUnit, PLAYER_COLORS } from "./render/models.js";
import { indexMap } from "../shared/mapgen.js";
import { key, toWorld } from "../shared/hex.js";

const $ = id => document.getElementById(id);
let view = null, shown = null;

// data: { game: { code, status, turn, players, … }, seat, view }
export function showGame({ game, seat, view: pv }) {
  if (!view) view = createScene($("gameCanvas"));
  if (shown) { view.scene.remove(shown.terrain.group, shown.pieces); shown.terrain.dispose(); }

  const idx = indexMap(pv.map.radius);
  const visible = new Set(pv.visible);
  const revealed = new Set(pv.map.terrain.map((t, i) => (t == null ? -1 : i)).filter(i => i >= 0));
  const terrain = buildTerrain(pv.map, { revealed, decoSalt: pv.decoSalt });
  view.scene.add(terrain.group);
  view.fitToMap(terrain.extent);
  view.controls.maxDistance = 18;   // inte så långt ut att molnens kant syns

  const pieces = new view.THREE.Group();
  for (const u of pv.units) {
    const i = idx.get(key(u.q, u.r));
    if (!visible.has(i)) continue;
    const model = makeUnit(u.type, PLAYER_COLORS[u.owner]);
    const { x, z } = toWorld(u.q, u.r);
    model.position.set(x, standHeight(pv.map.terrain[i]), z);
    model.rotation.y = Math.PI + (u.id % 5 - 2) * 0.15;   // mot kameran, lite olika
    pieces.add(model);
  }
  view.scene.add(pieces);
  shown = { terrain, pieces };

  const mine = pv.units.find(u => u.owner === seat && u.type === "settler") ?? pv.units.find(u => u.owner === seat);
  if (mine) { const p = toWorld(mine.q, mine.r); view.lookAt(p.x, p.z, 9); }

  const dot = document.createElement("i");
  dot.style.background = PLAYER_COLORS[seat];
  let whose = "";
  if (game.status === "active") {
    const current = game.players.find(p => p.seat === game.currentSeat);
    whose = game.currentSeat === seat ? " · Din tur" : ` · ${current?.name ?? "Spelare " + (game.currentSeat + 1)}:s tur`;
  }
  $("turnChip").replaceChildren(dot, `Spel ${game.code} · Tur ${pv.turn}${whose}`);
}
