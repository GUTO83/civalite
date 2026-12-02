// Spelvyn: visar partiet ur en spelares perspektiv. Bara utforskade rutor syns;
// resten ligger under moln. (När servern finns skickar den bara det spelaren får se.)
import { createScene } from "./render/scene.js";
import { buildTerrain, standHeight } from "./render/terrain.js";
import { makeUnit, PLAYER_COLORS } from "./render/models.js";
import { visibleTiles } from "../shared/game.js";
import { indexMap } from "../shared/mapgen.js";
import { key, toWorld } from "../shared/hex.js";

const $ = id => document.getElementById(id);
let view = null, shown = null;

export function showGame(state, seat) {
  if (!view) view = createScene($("gameCanvas"));
  if (shown) { view.scene.remove(shown.terrain.group, shown.pieces); shown.terrain.dispose(); }

  const idx = indexMap(state.map.radius);
  const visible = visibleTiles(state, seat);
  const revealed = new Set([...state.explored[seat], ...visible]);
  const terrain = buildTerrain(state.map, { revealed });
  view.scene.add(terrain.group);
  view.fitToMap(terrain.extent);
  view.controls.maxDistance = 18;   // inte så långt ut att molnens kant syns

  // Enheter som spelaren ser
  const pieces = new view.THREE.Group();
  for (const u of state.units) {
    const i = idx.get(key(u.q, u.r));
    if (!visible.has(i)) continue;
    const model = makeUnit(u.type, PLAYER_COLORS[u.owner]);
    const { x, z } = toWorld(u.q, u.r);
    model.position.set(x, standHeight(state.map.terrain[i]), z);
    model.rotation.y = Math.PI + (u.id % 5 - 2) * 0.15;   // mot kameran, lite olika
    pieces.add(model);
  }
  view.scene.add(pieces);
  shown = { terrain, pieces };

  const settler = state.units.find(u => u.owner === seat && u.type === "settler");
  const home = toWorld(settler.q, settler.r);
  view.lookAt(home.x, home.z, 9);

  $("turnChip").innerHTML = `<i style="background:${PLAYER_COLORS[seat]}"></i>Spelare ${seat + 1} · Tur ${state.turn}`;
}
