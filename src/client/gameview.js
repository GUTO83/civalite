// Spelvyn: visar partiet ur spelarens perspektiv, så som servern skickar det, och låter
// spelaren välja och flytta sina enheter när det är hens tur. Själva draget görs av servern;
// här visas bara vart enheten kan gå (samma regler som servern använder).
import * as THREE from "three";
import { createScene } from "./render/scene.js";
import { buildTerrain, makeSelectionRing, standHeight, surfaceHeight, LAND_TOP } from "./render/terrain.js";
import { makeUnit, makeSettlement, makeNamePlate, animateWorker, addHealthBar, PLAYER_COLORS } from "./render/models.js";
import { reachableTiles, movesLeft, maxMoves, UNIT_TYPES, tileYields, tileMoveCost, hasRiver, hasFreshWater,
  foundCityProblem, cityYields, cityTerritory, citySize, CITY_NAME_MAX, buildTurnsLeft, speedFactor,
  improveProblem, IMPROVE_ROUNDS, researchPerRound, maxHp, unitHp } from "../shared/game.js";
import { DIRS, toWorld } from "../shared/hex.js";
import { attackTargets, combatStrength, expectedDamage, tileDefense } from "../shared/combat.js";
import { terrainInfo, FEATURES } from "../shared/terrain.js";
import { resourceInfo, tileResources, RESOURCES } from "../shared/resources.js";
import { TECHS, techName, availableTechs } from "../shared/techs.js";
import { renderResearchWindow } from "./researchwindow.js";
import { renderCityWindow } from "./citywindow.js";
import { gridOf } from "../shared/grid.js";
import { civName } from "../shared/civs.js";

const $ = id => document.getElementById(id);
// Rutans index och läge i världen, via kartans rutnät (grid.js)
const tileIndex = (q, r) => shown.grid.index(q, r);
const tilePos = (q, r) => shown.grid.pos(q, r);
let view = null, shown = null, actions = null;
let selectedId = null;     // vald egen enhet
let selectedTile = null;   // vald ruta (rutinfo), när ingen enhet är vald
let foundingAt = null;     // ruta där spelaren just anlägger en boning: visa den när servern svarat
let renamingId = null;     // egen boning vars namn spelaren håller på att ändra
let cityPanelId = null;    // egen boning vars fönster är öppet (dubbelklick på boningen)
let cityTab = "overview";  // fliken i boningens fönster: "overview" eller "production"
let researchOpen = false;  // forskningsfönstret är öppet
let alertOpen = false;     // listan med det som väntar på spelaren (utropstecknet under timglaset) är öppen

// Rutor enheten kan gå till: svag ljus fyllning och en tydlig ljus ram, under enheterna
const hexShape = (rad, holeRad = 0) => {
  const pts = r => Array.from({ length: 7 }, (_, k) => { const a = Math.PI / 2 + k * Math.PI / 3; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const shape = new THREE.Shape();
  pts(rad).forEach(([x, z], k) => (k ? shape.lineTo(x, z) : shape.moveTo(x, z)));
  if (holeRad) { const hole = new THREE.Path(); pts(holeRad).forEach(([x, z], k) => (k ? hole.lineTo(x, z) : hole.moveTo(x, z))); shape.holes.push(hole); }
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(Math.PI / 2);
  return g;
};
const reachFillGeo = hexShape(0.94), reachEdgeGeo = hexShape(0.94, 0.84);
const reachFillMat = new THREE.MeshBasicMaterial({ color: 0xfffbe0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const reachEdgeMat = new THREE.MeshBasicMaterial({ color: 0xfffbe0, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// rutor man kan anfalla: röd ram
const attackFillMat = new THREE.MeshBasicMaterial({ color: 0xe0412f, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const attackEdgeMat = new THREE.MeshBasicMaterial({ color: 0xe0412f, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let pendingAttack = null;   // { unitId, q, r } – anfall som väntar på att spelaren bekräftar

let replaying = null;   // pågående uppspelning: { stopped }
let walking = null;     // egen enhet som går: { pending } – ny vy från servern väntar tills den gått klart

// actions: { onMove(unitId, q, r), onFoundCity(unitId), onRenameCity(cityId, name), onSetBuild(cityId, build),
//            onImprove(unitId, resource), onSetResearch(tech) }
// – anropas när spelaren gör något
export function setActions(a) { actions = a; }

// data: { game, seat, view }. keepCamera: uppdatering efter ett drag (kameran står kvar).
export function showGame(data, { keepCamera = false } = {}) {
  if (walking) { walking.pending = [data, { keepCamera }]; return; }   // visas när enheten gått klart
  const { game, seat, view: pv } = data;
  if (!view) {
    view = createScene($("gameCanvas"));
    setupPicking();
    // arbetare som förädlar svingar hackan, ringen runt den markerade pjäsen pulserar, och
    // boningarnas produktionsknappar följer kameran
    view.onFrame((dt, t) => {
      placeCityBadges();
      for (const w of shown?.workers ?? []) animateWorker(w.model, t, w.seed);
      if (shown?.lit) {
        const k = 0.5 + 0.5 * Math.sin(t * 3.2);
        shown.lit.ring.scale.setScalar(1 + 0.07 * k);
        footRingMat.opacity = 0.55 + 0.4 * k;
      }
    });
  }
  stopReplay();
  const fresh = shown?.code !== game.code;   // första gången spelet visas: kameran till egna enheter

  // kartan ritas om när man utforskat nya rutor, och när resurser (ny teknologi) eller förädlade
  // rutor ändrats
  const exploredKey = pv.map.terrain.map(t => (t == null ? 0 : 1)).join("")
    + JSON.stringify(pv.map.resources ?? {}) + JSON.stringify(pv.map.improvements ?? {});
  if (!shown || shown.exploredKey !== exploredKey || shown.code !== game.code) {
    if (shown?.terrain) { view.scene.remove(shown.terrain.group); shown.terrain.dispose(); }
    const revealed = new Set(pv.map.terrain.map((t, i) => (t == null ? -1 : i)).filter(i => i >= 0));
    const terrain = buildTerrain(pv.map, { revealed, decoSalt: pv.decoSalt });
    view.scene.add(terrain.group);
    view.fitToMap(terrain.extent);
    view.controls.maxDistance = 18;   // inte så långt ut att molnens kant syns
    const grid = gridOf(pv.map);
    view.setWrap(grid.wrapWidth ? { width: grid.wrapWidth, halfZ: grid.half.z } : null);
    shown = { ...(shown ?? {}), terrain, exploredKey };
  }
  if (shown.code !== game.code) { selectedId = null; selectedTile = null; researchOpen = false; }
  // ny teknologi sedan förra gången spelet visades: säg till
  if (shown.code === game.code && shown.techs) {
    const learned = (pv.techs ?? []).filter(t => !shown.techs.includes(t));
    if (learned.length) showToast(learned.map(t => {
      const unlocks = Object.keys(RESOURCES).filter(r => RESOURCES[r].revealedBy === t).map(r => RESOURCES[r].name.toLowerCase());
      return `Ny teknologi: ${techName(t)}` + (unlocks.length ? ` – nu syns ${unlocks.join(" och ")} på kartan` : "");
    }).join(". "));
  }
  shown.techs = [...(pv.techs ?? [])];
  // resultatet av ett eget anfall
  if (shown.attackFrom && shown.code === game.code) {
    const a = shown.attackFrom;
    shown.attackFrom = null;
    const me = pv.units.find(u => u.id === a.unitId);
    const parts = [];
    if (!me) parts.push("Din figur föll i striden");
    else if (a.enemy != null) parts.push(`Din figur tog ${a.hp - unitHp(me)} i skada`);
    if (a.enemy != null) parts.push(pv.units.some(u => u.id === a.enemy) ? "fienden står kvar" : `fiendens ${UNIT_TYPES[a.enemyType]?.name.toLowerCase() ?? "figur"} föll`);
    else parts.push("fiendens civila figurer förstördes");
    showToast(parts.join(", ") + ".");
  }
  shown.code = game.code;
  shown.data = data;
  shown.grid = gridOf(pv.map);
  shown.terrain.setFog(new Set(pv.visible ?? []));   // det man inte ser just nu ligger i dunkel

  drawUnits();
  if (selectedId && !pv.units.some(u => u.id === selectedId && u.owner === seat)) selectedId = null;
  if (foundingAt != null) {
    const founded = pv.cities.find(c => c.owner === seat && tileIndex(c.q, c.r) === foundingAt);
    if (!selectedId && founded) { selectedTile = foundingAt; cityPanelId = renamingId = founded.id; cityTab = "overview"; }   // ny boning: döp den
    foundingAt = null;
  }
  drawSelection();

  if (!keepCamera || fresh) {
    const mine = pv.units.find(u => u.owner === seat && u.type === "settler") ?? pv.cities.find(c => c.owner === seat)
      ?? pv.units.find(u => u.owner === seat);
    if (mine) { const p = tilePos(mine.q, mine.r); view.lookAt(p.x, p.z, 9); }
  }
  drawHud();

  // Ny tur med drag som inte spelats upp: spela upp dem
  const last = data.replay?.at(-1)?.id;
  if (myTurn() && last && last > seenReplay(game.code)) playReplay();
}

const myTurn = () => {
  const { game, seat } = shown.data;
  return game.status === "active" && game.currentSeat === seat;
};

// Tal med decimalkomma (produktionen kan få en decimal av spelets hastighet)
const num = n => String(n).replace(".", ",");
// Spelets hastighetsfaktor, som produktionen multipliceras med
const speed = () => speedFactor(shown.data.view.settings);

// Boningen på en ruta, om det finns någon
const cityAt = (q, r) => shown.data.view.cities.find(c => tileIndex(c.q, c.r) === tileIndex(q, r));

// Boningen med namnskylten under sig
function placeSettlement(c) {
  const root = new THREE.Group();
  const huts = makeSettlement(PLAYER_COLORS[c.owner]);
  huts.rotation.y = (c.id % 6) * Math.PI / 3;
  const plate = makeNamePlate(c.name, citySize(c), PLAYER_COLORS[c.owner]);
  plate.position.set(0, 0.1, 0.86);
  root.add(huts, plate);
  const { x, z } = tilePos(c.q, c.r);
  root.position.set(x, standHeight(shown.data.view.map.terrain[tileIndex(c.q, c.r)] ?? "field"), z);
  root.traverse(o => { o.userData.tileIndex = tileIndex(c.q, c.r); });
  return root;
}

// Gränsen runt boningarnas områden: ett band i ägarens färg längs områdets ytterkanter,
// på insidan. Ritas bara på rutor man känner till.
const BORDER_IN = 0.86;
const edgeCorners = DIRS.map(([dq, dr]) => {
  const w = toWorld(dq, dr), a = Math.atan2(w.z, w.x);
  return [a - Math.PI / 6, a + Math.PI / 6].map(b => [Math.cos(b), Math.sin(b)]);
});
const borderMats = new Map();
const borderMat = color => {
  if (!borderMats.has(color)) borderMats.set(color, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  return borderMats.get(color);
};
function drawBorders(hiddenCities = null) {
  const { view: pv } = shown.data;
  if (shown.borders) { view.scene.remove(shown.borders); shown.borders.traverse(o => o.geometry?.dispose()); }
  const group = new THREE.Group();
  for (const c of pv.cities) {
    if (hiddenCities?.has(c.id)) continue;
    const area = new Set(cityTerritory(pv.map, c));
    const pts = [];
    for (const i of area) {
      const t = pv.map.terrain[i];
      if (t == null) continue;
      const { q, r } = shown.grid.coord(i);
      const { x, z } = tilePos(q, r), y = surfaceHeight(t) + 0.014;
      for (const { d, j } of shown.grid.neighbors(i)) {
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
    const band = new THREE.Mesh(geo, borderMat(PLAYER_COLORS[c.owner]));
    band.renderOrder = 2;   // efter den genomskinliga havsytan, så att gränsen inte dämpas av vattnet
    group.add(band);
  }
  view.scene.add(group);
  shown.borders = group;
}

// Enheter och boningar. hidden: enheter som inte ska ritas (de som spelas upp);
// hiddenCities: boningar som anläggs i uppspelningen och visas först då.
function drawUnits(hidden = null, hiddenCities = null) {
  const { view: pv } = shown.data;
  if (shown.pieces) view.scene.remove(shown.pieces);
  const pieces = new THREE.Group();
  for (const c of pv.cities) if (!hiddenCities?.has(c.id)) pieces.add(placeSettlement(c));
  drawBorders(hiddenCities);
  drawCityBadges();
  // på en ruta kan det stå en militär och en civil enhet: ställ dem bredvid varandra
  const byTile = new Map();
  for (const u of pv.units) {
    if (hidden?.has(u.id)) continue; const k = tileIndex(u.q, u.r); byTile.set(k, [...(byTile.get(k) ?? []), u]); }
  shown.workers = [];   // arbetare som förädlar: animeras varje bildruta (se workAnimation)
  for (const [, list] of byTile) {
    list.forEach((u, n) => {
      const model = makeUnit(u.type, PLAYER_COLORS[u.owner]);
      if (u.work || u.working) shown.workers.push({ model, seed: u.id });
      if (maxHp(u) && u.owner === shown.data.seat) addHealthBar(model, unitHp(u), maxHp(u));   // egen hälsa (inte för civila)
      const { x, z } = tilePos(u.q, u.r);
      const shared = list.length > 1;
      const dx = shared ? (n === 0 ? -0.34 : 0.34) : 0;
      model.position.set(x + dx, standHeight(pv.map.terrain[tileIndex(u.q, u.r)]), z + (shared ? 0.1 : 0));
      if (shared) model.scale.multiplyScalar(0.8);
      model.rotation.y = Math.PI + (u.id % 5 - 2) * 0.15;   // mot kameran, lite olika
      model.traverse(o => { o.userData.unitId = u.id; o.userData.tileIndex = tileIndex(u.q, u.r); });
      pieces.add(model);
    });
  }
  view.scene.add(pieces);
  shown.pieces = pieces;
}

// Markerad pjäs: en pulserande guldring ligger på marken runt dess fot. Ringen sitter på
// modellen, så den följer med när pjäsen går.
const footRingGeo = new THREE.RingGeometry(0.31, 0.39, 40).rotateX(-Math.PI / 2);
const footRingMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.85, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
function highlightPiece(unitId) {
  if (shown.lit) { shown.lit.ring.removeFromParent(); shown.lit = null; }
  const model = unitId == null ? null : shown.pieces?.children.find(m => m.userData.unitId === unitId && m.userData.type);
  if (!model) return;
  const ring = new THREE.Mesh(footRingGeo, footRingMat);
  ring.position.y = 0.012;
  ring.renderOrder = 3;
  model.add(ring);
  shown.lit = { ring };
}

function drawSelection() {
  if (shown.marks) view.scene.remove(shown.marks);
  const marks = new THREE.Group();
  shown.reach = new Map();
  shown.attacks = new Set();
  const { view: pv } = shown.data;
  const unit = pv.units.find(u => u.id === selectedId);
  if (!unit && selectedTile != null) {
    const ring = makeSelectionRing();
    const { q, r } = shown.grid.coord(selectedTile);
    const { x, z } = tilePos(q, r);
    ring.position.set(x, LAND_TOP + 0.02, z);
    ring.visible = true;
    marks.add(ring);
  }
  highlightPiece(unit?.id);   // ring runt den markerade pjäsens fot, i stället för att rutan ramas in
  if (unit) {
    if (myTurn()) {
      shown.reach = reachableTiles({ map: pv.map, units: pv.units, cities: pv.cities }, unit);
      for (const t of shown.reach.values()) {
        const p = tilePos(t.q, t.r);
        for (const [geo, mat] of [[reachFillGeo, reachFillMat], [reachEdgeGeo, reachEdgeMat]]) {
          const m = new THREE.Mesh(geo, mat);
          m.position.set(p.x, LAND_TOP + 0.012, p.z);
          marks.add(m);
        }
      }
      // fiender på granne-rutor som figuren kan anfalla: röd ram
      shown.attacks = attackTargets({ map: pv.map, units: pv.units, cities: pv.cities }, unit);
      for (const i of shown.attacks) {
        const { q, r } = shown.grid.coord(i), p = tilePos(q, r);
        for (const [geo, mat] of [[reachFillGeo, attackFillMat], [reachEdgeGeo, attackEdgeMat]]) {
          const m = new THREE.Mesh(geo, mat);
          m.position.set(p.x, LAND_TOP + 0.014, p.z);
          marks.add(m);
        }
      }
    }
  }
  view.scene.add(marks);
  shown.marks = marks;
}

function drawHud() {
  const { game, seat, view: pv } = shown.data;

  // Turknappen: timglas på ens egen tur, annars en klocka och vem man väntar på
  $("turnBox").hidden = game.status !== "active" || !!replaying;
  $("endTurn").hidden = !myTurn();
  $("endTurn").classList.remove("busy");
  $("waiting").hidden = myTurn();
  if (!myTurn()) {
    $("waitName").textContent = playerLabel(game.currentSeat);
    $("waiting").style.setProperty("--who", PLAYER_COLORS[game.currentSeat]);
  }
  $("replayBar").hidden = !replaying;
  $("replayAgain").hidden = !myTurn() || !!replaying || !shown.data.replay?.length;
  const unit = replaying ? null : pv.units.find(u => u.id === selectedId);
  const panel = $("unitPanel");
  // Forskningen: knappen uppe till vänster (lyser när man kan välja något), och fönstret
  const rwin = $("researchWindow");
  const perRound = researchPerRound(pv.cities, seat, speed());
  const research = pv.research ?? { tech: null, points: 0 };
  const canChoose = availableTechs(pv.techs ?? []).length > 0;
  const rbtn = $("researchBtn");
  rbtn.hidden = game.status !== "active";
  rbtn.classList.toggle("alert", !research.tech && canChoose);   // rött utropstecken
  // forskar man på något: teknologins symbol, och en ring som sluts i takt med forskningen
  const researching = research.tech && TECHS[research.tech];
  rbtn.classList.toggle("researching", !!researching);
  if (researching) {
    const cost = TECHS[research.tech].cost || 1, done = Math.min(1, (research.points ?? 0) / cost);
    if (rbtn.dataset.tech !== research.tech) { $("researchIcon").innerHTML = TECHS[research.tech].icon ?? ""; rbtn.dataset.tech = research.tech; }
    $("researchRing").setAttribute("stroke-dashoffset", String(100 - done * 100));
    rbtn.title = `Forskar på ${techName(research.tech).toLowerCase()} – ${String(Math.min(research.points ?? 0, cost)).replace(".", ",")} av ${cost}`;
  } else {
    rbtn.dataset.tech = "";
    rbtn.title = "Forskning";
  }

  // Det som väntar på spelaren: rött utropstecken under timglaset, och trycket visar skälen
  const warnings = [];
  if (!research.tech && canChoose)
    warnings.push({ text: "Du forskar inte på någon teknologi", open: () => { researchOpen = true; cityPanelId = null; } });
  for (const c of pv.cities.filter(c => c.owner === seat && !c.build))
    warnings.push({ text: `${c.name} producerar inget`, open: () => { openCityProduction(c, true); } });
  const showAlert = game.status === "active" && myTurn() && !replaying && warnings.length > 0;
  if (!showAlert) alertOpen = false;
  $("turnAlert").hidden = !showAlert;
  $("turnAlert").setAttribute("aria-expanded", String(alertOpen));
  const alertList = $("turnAlertList");
  alertList.hidden = !alertOpen;
  if (alertOpen) alertList.replaceChildren(...warnings.map(w => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: w.text });
    b.addEventListener("click", () => { alertOpen = false; w.open(); drawHud(); });
    return b;
  }));
  if (researchOpen && !replaying) {
    renderResearchWindow(rwin, { research, techs: pv.techs ?? [], perRound, myTurn: myTurn(),
      onChoose: tech => { if (actions) { rwin.querySelectorAll(".cw-choice").forEach(b => { b.disabled = true; }); actions.onSetResearch(tech); } },
      onClose: closeResearchWindow });
    panel.hidden = true;
    $("cityWindow").hidden = true;
    return;
  }
  rwin.hidden = true;

  // Boningens fönster
  const win = $("cityWindow");
  const openCity = !unit && !replaying && cityPanelId != null ? pv.cities.find(c => c.id === cityPanelId && c.owner === seat) : null;
  if (cityPanelId != null && !openCity && !replaying) cityPanelId = null;
  if (openCity) {
    panel.hidden = true;
    renderCityWindow(win, {
      city: openCity, map: pv.map, speed: speed(), techs: pv.techs, color: PLAYER_COLORS[seat], myTurn: myTurn(), tab: cityTab,
      renameForm: renamingId === openCity.id && myTurn() ? renameForm(openCity) : null,
      onTab: t => { cityTab = t; renamingId = null; drawHud(); },
      onClose: closeCityWindow,
      onBuild: type => { if (actions) { win.querySelectorAll(".cw-choice").forEach(b => { b.disabled = true; }); actions.onSetBuild(openCity.id, type); } },
      onRename: () => { renamingId = openCity.id; drawHud(); },
    });
    return;
  }
  win.hidden = true;
  if (!unit && !replaying && selectedTile != null) { showTileInfo(panel, selectedTile); return; }
  if (!unit) { panel.hidden = true; return; }
  const left = movesLeft(unit), max = maxMoves(unit);
  const title = document.createElement("b");
  title.textContent = UNIT_TYPES[unit.type]?.name ?? unit.type;
  const mp = document.createElement("span");
  mp.textContent = `Förflyttning ${left} av ${max}`;
  const hint = document.createElement("span");
  hint.className = "hint";
  hint.textContent = !myTurn() ? "Du kan flytta när det är din tur."
    : left <= 0 ? "Har gått klart den här rundan."
    : shown.reach.size ? "Tryck på en markerad ruta för att gå dit." : "Kan inte gå någonstans härifrån.";
  const kids = [title, mp];
  if (maxHp(unit)) kids.push(Object.assign(document.createElement("span"), { textContent: `Hälsa ${unitHp(unit)} av ${maxHp(unit)} · styrka ${UNIT_TYPES[unit.type].strength}` }));
  if (pendingAttack?.unitId === unit.id) { kids.push(...attackConfirm(unit)); panel.replaceChildren(...kids); panel.hidden = false; return; }
  kids.push(hint);
  if (myTurn() && shown.attacks?.size) kids.push(Object.assign(document.createElement("span"), { className: "hint", textContent: "Tryck på en röd ruta för att anfalla." }));
  if (unit.type === "settler" && myTurn() && left > 0) kids.push(...foundCityControls(unit));
  if (unit.type === "worker") kids.push(...workerControls(unit));
  panel.replaceChildren(...kids);
  panel.hidden = false;
}

// Bekräfta ett anfall: vem som anfalls och ungefär vilken skada båda tar (fiendens hälsa syns
// inte, så uppskattningen räknar med att fienden är oskadd)
function attackConfirm(unit) {
  const { view: pv } = shown.data;
  const { q, r } = pendingAttack;
  const i = tileIndex(q, r);
  const enemies = pv.units.filter(u => u.owner !== unit.owner && tileIndex(u.q, u.r) === i);
  const military = enemies.find(u => UNIT_TYPES[u.type]?.strength);
  const span = (text, cls = "") => Object.assign(document.createElement("span"), { textContent: text, className: cls });
  const out = [];
  if (military) {
    const def = { ...military, hp: maxHp(military) };   // antar full hälsa
    const e = expectedDamage(combatStrength(unit, pv.map, false), combatStrength(def, pv.map, true));
    const bonus = Math.round(tileDefense(pv.map, i) * 100);
    out.push(span(`Anfall ${UNIT_TYPES[military.type].name.toLowerCase()}, ${playerLabel(military.owner)}?`));
    out.push(span(`Uppskattat: du tar cirka ${Math.round(e.toAttacker)}, fienden cirka ${Math.round(e.toDefender)}`));
    out.push(span((bonus ? `Fienden försvarar sig med +${bonus} % från terrängen. ` : "") + "Räknar med att fienden är oskadd.", "hint"));
  } else {
    out.push(span(`Förstör ${enemies.map(u => UNIT_TYPES[u.type].name.toLowerCase()).join(" och ")}, ${playerLabel(enemies[0].owner)}?`));
    out.push(span("Civila figurer kan inte försvara sig. Din figur går in på rutan.", "hint"));
  }
  const row = document.createElement("div");
  row.className = "choices";
  const go = Object.assign(document.createElement("button"), { type: "button", className: "primary attack", textContent: military ? "Anfall" : "Förstör" });
  const cancel = Object.assign(document.createElement("button"), { type: "button", className: "secondary", textContent: "Avbryt" });
  go.addEventListener("click", () => {
    const a = pendingAttack;
    pendingAttack = null;
    if (!a || !actions || replaying || walking) return;
    go.disabled = cancel.disabled = true;
    shown.attackFrom = { unitId: a.unitId, hp: unitHp(unit), enemy: military?.id ?? null, enemyType: military?.type };
    lungeOwn(a.unitId, a.q, a.r);
    actions.onAttack(a.unitId, a.q, a.r);
  });
  cancel.addEventListener("click", () => { pendingAttack = null; drawHud(); });
  row.append(go, cancel);
  out.push(row);
  return out;
}

// Arbetaren: vad den förädlar, och knappar för att förädla rutan för en resurs på den
function workerControls(unit) {
  const { view: pv } = shown.data;
  const out = [];
  const span = (text, cls = "") => Object.assign(document.createElement("span"), { textContent: text, className: cls });
  if (unit.work) {
    const name = resourceInfo(unit.work.resource)?.name ?? unit.work.resource;
    out.push(span(`Förädlar rutan för ${name.toLowerCase()}: ${unit.work.left === 1 ? "klar när du avslutar turen" : `klar om ${unit.work.left} rundor`}`));
    out.push(span("Går arbetaren härifrån avbryts arbetet.", "hint"));
  }
  if (!myTurn() || movesLeft(unit) <= 0) return out;
  const i = tileIndex(unit.q, unit.r);
  const res = tileResources(pv.map, i, pv.techs);
  if (!res.length) { out.push(span("Ställ arbetaren på en ruta med en resurs inom en egen boningsgräns för att förädla den.", "hint")); return out; }
  const world = { map: pv.map, cities: pv.cities };
  let shownProblem = false;
  for (const r of res) {
    const problem = improveProblem(world, unit, r, pv.techs);
    const btn = Object.assign(document.createElement("button"), { type: "button", className: "primary",
      textContent: `Förädla för ${(resourceInfo(r)?.name ?? r).toLowerCase()}`, disabled: !!problem });
    btn.addEventListener("click", () => {
      if (!actions || replaying || walking) return;
      btn.disabled = true;
      btn.textContent = "Börjar…";
      actions.onImprove(unit.id, r);
    });
    out.push(btn);
    if (problem && !shownProblem) { out.push(span(problem, "hint")); shownProblem = true; }
  }
  if (!res.some(r => improveProblem(world, unit, r, pv.techs))) out.push(span(`Tar ${IMPROVE_ROUNDS} rundor; sedan ger rutan 1 per runda till boningens förråd.`, "hint"));
  return out;
}

// Nybyggaren: vad en boning här skulle samla, och knappen för att anlägga den
function foundCityControls(unit) {
  const { view: pv } = shown.data;
  const problem = foundCityProblem({ map: pv.map, units: pv.units, cities: pv.cities }, unit);
  const y = cityYields(pv.map, unit, speed());
  const here = Object.assign(document.createElement("span"), { className: "hint",
    textContent: problem ?? `En boning här samlar ${y.food} mat och ${num(y.production)} produktion per runda` + (hasFreshWater(pv.map, tileIndex(unit.q, unit.r)) ? " · färskvatten" : "") });
  const btn = Object.assign(document.createElement("button"), { type: "button", className: "primary", textContent: "Anlägg boning", disabled: !!problem });
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.textContent = "Anlägger…";
    foundingAt = tileIndex(unit.q, unit.r);
    actions.onFoundCity(unit.id);
  });
  return [here, btn];
}

// Vad boningen bygger, kort: "bygger Krigare, klar om 2 rundor"
function buildStatus(city) {
  if (!city.build) return "bygger inget";
  const n = buildTurnsLeft(shown.data.view.map, city, speed());
  const when = n == null ? "ingen produktion" : n === 1 ? "klar när du avslutar turen" : `klar om ${n} rundor`;
  return `bygger ${(UNIT_TYPES[city.build]?.name ?? city.build).toLowerCase()}, ${when}`;
}

// Öppnar boningens fönster på fliken Produktion (pan: flytta kameran dit, samma zoom)
function openCityProduction(c, pan = false) {
  researchOpen = false; alertOpen = false; selectedId = null; selectedTile = tileIndex(c.q, c.r);
  cityPanelId = c.id; cityTab = "production"; renamingId = null;
  if (pan) { const p = tilePos(c.q, c.r); view.panTo(p.x, p.z); }
  drawSelection();
  drawHud();
}

// Produktionsknappar: en rund knapp ovanför varje egen boning. Hammare och rött utropstecken när
// den inte bygger något, annars enhetens symbol med en ring som sluts i takt med produktionen.
// Knapparna är HTML ovanpå kartan och flyttas varje bildruta dit boningen syns.
function drawCityBadges() {
  const box = $("cityBadges");
  const { seat, view: pv } = shown.data;
  shown.badges = [];
  const els = [];
  for (const c of pv.cities.filter(c => c.owner === seat)) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "citybadge" + (c.build ? " building" : " idle");
    const cost = c.build ? UNIT_TYPES[c.build]?.cost || 1 : 1;
    const done = c.build ? Math.min(1, (c.production ?? 0) / cost) : 0;
    b.innerHTML = `<svg class="ring" viewBox="0 0 48 48" aria-hidden="true"><circle class="track" cx="24" cy="24" r="21"/>`
      + `<circle class="fill" cx="24" cy="24" r="21" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - done * 100}"/></svg>`
      + `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${c.build ? UNIT_TYPES[c.build]?.icon ?? "" : HAMMER_ICON}</svg>`
      + `<span class="alertdot" aria-hidden="true">!</span>`;
    b.title = c.build ? `${c.name} bygger ${UNIT_TYPES[c.build].name.toLowerCase()} – ${buildStatus(c).split(", ")[1]}` : `${c.name} producerar inget`;
    b.setAttribute("aria-label", b.title);
    b.addEventListener("click", () => { if (!replaying && !walking) openCityProduction(c); });
    const { x, z } = tilePos(c.q, c.r);
    shown.badges.push({ el: b, x, y: standHeight(pv.map.terrain[tileIndex(c.q, c.r)] ?? "field") + 1.0, z });   // ovanför hyddor och pjäser
    els.push(b);
  }
  box.replaceChildren(...els);
}
const HAMMER_ICON = `<path d="M5 20.5l8.5-8.5" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
  <path d="M10.2 6.6l4.6-3.3 6.4 6.4-3.3 4.6-2.2-2.2-1.3 1.3-2.9-2.9 1.3-1.3z" fill="currentColor"/>`;
const badgeVec = new THREE.Vector3();
function placeCityBadges() {
  if (!shown?.badges) return;
  const hide = !!replaying || $("gameView").hidden;
  $("cityBadges").hidden = hide;
  if (hide) return;
  const canvas = view.renderer.domElement, w = canvas.clientWidth, h = canvas.clientHeight;
  for (const b of shown.badges) {
    const p = nearX({ x: b.x, z: b.z }, view.controls.target.x);
    badgeVec.set(p.x, b.y, b.z).project(view.camera);
    const off = badgeVec.z > 1 || Math.abs(badgeVec.x) > 1.2 || Math.abs(badgeVec.y) > 1.2;
    b.el.style.display = off ? "none" : "";
    if (!off) b.el.style.transform = `translate(${((badgeVec.x + 1) / 2) * w}px, ${((1 - badgeVec.y) / 2) * h}px) translate(-50%, -50%)`;
  }
}

function closeResearchWindow() {
  researchOpen = false;
  drawHud();
}
$("researchBtn").addEventListener("click", () => {
  if (!shown || replaying) return;
  researchOpen = !researchOpen;
  if (researchOpen) { cityPanelId = null; renamingId = null; }
  drawHud();
});
$("researchWindow").addEventListener("click", e => { if (e.target === e.currentTarget) closeResearchWindow(); });
$("turnAlert").addEventListener("click", () => { if (!shown) return; alertOpen = !alertOpen; drawHud(); });
addEventListener("keydown", e => { if (e.key === "Escape" && researchOpen) closeResearchWindow(); });

// Kort meddelande i några sekunder (t.ex. ny teknologi)
let toastTimer = null;
function showToast(text) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 6000);
}

function closeCityWindow() {
  cityPanelId = null;
  renamingId = null;
  drawHud();
}
// Esc eller ett tryck utanför fönstret stänger det
$("cityWindow").addEventListener("click", e => { if (e.target === e.currentTarget) closeCityWindow(); });
addEventListener("keydown", e => { if (e.key === "Escape" && cityPanelId != null && !$("cityWindow").hidden) closeCityWindow(); });

// Fält för att döpa en egen boning. Enter sparar, Esc ångrar.
function renameForm(city) {
  const form = Object.assign(document.createElement("form"), { className: "rename" });
  const input = Object.assign(document.createElement("input"), { type: "text", value: city.name, maxLength: CITY_NAME_MAX,
    autocomplete: "off", spellcheck: false, ariaLabel: "Boningens namn" });
  const save = Object.assign(document.createElement("button"), { type: "submit", textContent: "Spara" });
  const cancel = Object.assign(document.createElement("button"), { type: "button", className: "secondary", textContent: "Avbryt" });
  const close = () => { renamingId = null; drawHud(); };
  cancel.addEventListener("click", close);
  input.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
  form.addEventListener("submit", e => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name || name === city.name || !actions) return close();
    renamingId = null;
    save.disabled = cancel.disabled = input.disabled = true;
    actions.onRenameCity(city.id, name);
  });
  form.append(input, save, cancel);
  requestAnimationFrame(() => { if (input.isConnected) { input.focus(); input.select(); } });
  return form;
}

// Vem en spelare är: "Spelare 2 (Rom)"
function playerLabel(owner) {
  const { game, view: pv } = shown.data;
  const who = game.players.find(p => p.seat === owner);
  const civ = pv.civs?.[owner] ? ` (${civName(pv.civs[owner])})` : "";
  return `${who?.name ?? "Spelare " + (owner + 1)}${civ}`;
}

// Rutinfo: boningen på rutan, terräng, flod, vad rutan ger och vad det kostar att gå dit
function showTileInfo(panel, i) {
  const { view: pv } = shown.data;
  const t = pv.map.terrain[i];
  if (t == null) { panel.hidden = true; return; }
  const river = hasRiver(pv.map, i);
  const line = (text, cls = "") => Object.assign(document.createElement("span"), { textContent: text, className: cls });
  const kids = [];
  const { q: cq, r: cr } = shown.grid.coord(i);
  const city = cityAt(cq, cr);
  if (city) {
    const own = city.owner === shown.data.seat;
    kids.push(Object.assign(document.createElement("b"), { textContent: city.name }));
    if (own) {
      kids.push(line(`Boning · storlek ${citySize(city)} · ${buildStatus(city)}`));
      kids.push(line("Dubbelklicka på boningen för produktion och namn.", "hint"));
    } else {
      kids.push(line(`Boning, ${playerLabel(city.owner)} · storlek ${citySize(city)}`));
    }
  }
  const title = Object.assign(document.createElement(city ? "span" : "b"), { textContent: terrainInfo(t).name + (river ? " med flod" : "") });
  kids.push(title);
  const y = tileYields(pv.map, i);
  kids.push(line(`${y.food} mat · ${y.production} produktion`));
  const res = tileResources(pv.map, i, pv.techs);
  if (res.length) {
    const improved = pv.map.improvements?.[i];
    kids.push(line(`${res.length > 1 ? "Resurser" : "Resurs"}: ${res.map(r => resourceInfo(r).name + (improved === r ? " (förädlad)" : "")).join(", ")}`));
    if (!improved) kids.push(line("En arbetare kan förädla rutan för en resurs; då ger den 1 per runda till boningens förråd.", "hint"));
  }
  const cost = tileMoveCost(pv.map, i);
  kids.push(line(cost == null ? "Går inte att gå på" : `Rörelse ${cost}`));
  if (terrainInfo(t).freshWater) kids.push(line("Ger färskvatten åt rutorna runt omkring", "hint"));
  else if (river) kids.push(line(`Färskvatten (bra för en boning) · floden ger +${Math.round((FEATURES.river.defense ?? 0) * 100)} % försvar`, "hint"));
  else if (cost != null && hasFreshWater(pv.map, i)) kids.push(line("Färskvatten (bra för en boning)", "hint"));
  // andras enheter som syns på rutan
  const { q, r } = shown.grid.coord(i);
  for (const u of pv.units.filter(u => u.q === q && u.r === r && u.owner !== shown.data.seat))
    kids.push(line(`${UNIT_TYPES[u.type]?.name ?? "Enhet"}, ${playerLabel(u.owner)}`, "hint"));
  if (!pv.visible.includes(i)) kids.push(line("Utom synhåll just nu", "hint"));
  panel.replaceChildren(...kids);
  panel.hidden = false;
}

// ---- Klick på kartan ----
function setupPicking() {
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const canvas = view.renderer.domElement;
  let down = null, lastTap = null;
  canvas.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener("pointerup", e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7 || performance.now() - down.t > 450) return;
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, view.camera);
    // Runt jorden syns kartan även ett varv åt sidan: pröva klicket mot varje kopia och ta
    // det som ligger närmast kameran
    const origin = ray.ray.origin.clone();
    let unitHit = null, tileHit = null;
    for (const off of view.wrapWidth ? [0, view.wrapWidth, -view.wrapWidth] : [0]) {
      ray.ray.origin.set(origin.x + off, origin.y, origin.z);
      const u = shown.pieces ? ray.intersectObjects(shown.pieces.children, true)[0] : null;
      const t = ray.intersectObject(shown.terrain.pickMesh)[0];
      if (u && (!unitHit || u.distance < unitHit.distance)) unitHit = u;
      if (t && (!tileHit || t.distance < tileHit.distance)) tileHit = t;
    }
    let tile = tileHit ? shown.terrain.tileAt(tileHit.instanceId) : null;
    // en träff på en enhet eller boning gäller rutan den står på
    const hitIndex = unitHit?.object.userData.tileIndex;
    if (hitIndex != null) tile = { ...shown.grid.coord(hitIndex), index: hitIndex };
    // två tryck på samma ruta i snabb följd: dubbelklick
    const now = performance.now();
    const double = tile && lastTap?.index === tile.index && now - lastTap.t < 400;
    lastTap = double ? null : { index: tile?.index, t: now };
    if (double) onDoubleTile(tile); else onTile(tile);
  });
}

// Dubbelklick på en egen boning öppnar dess panel; annars som ett vanligt klick
function onDoubleTile(tile) {
  if (!shown || replaying || walking) return;
  const city = cityAt(tile.q, tile.r);
  if (!city || city.owner !== shown.data.seat) return onTile(tile);
  selectedId = null;
  selectedTile = tile.index;
  cityPanelId = city.id;
  cityTab = "overview";
  researchOpen = false;
  renamingId = null;
  drawSelection();
  drawHud();
}

function onTile(tile) {
  if (!shown || replaying || walking) return;
  const { seat, view: pv } = shown.data;
  renamingId = null;
  cityPanelId = null;
  alertOpen = false;
  if (!tile) { selectedId = null; selectedTile = null; drawSelection(); drawHud(); return; }

  // Röd ruta: fråga om anfall (bekräftas i panelen)
  if (selectedId && shown.attacks?.has(tile.index) && actions) {
    pendingAttack = { unitId: selectedId, q: tile.q, r: tile.r };
    drawHud();
    return;
  }
  pendingAttack = null;

  // Markerad ruta: gå dit
  const target = shown.reach.get(tile.index);
  if (target && selectedId && actions) {
    const unitId = selectedId;
    shown.reach = new Map();
    walkOwn(unitId, target.path);
    actions.onMove(unitId, target.q, target.r);
    return;
  }

  // Egen enhet: välj den. Står två på samma ruta växlar man mellan dem, och i en boning
  // kommer boningens info efter enheterna.
  const mine = pv.units.filter(u => u.owner === seat && u.q === tile.q && u.r === tile.r);
  if (mine.length) {
    const order = [...mine.map(u => u.id), ...(cityAt(tile.q, tile.r) ? [null] : [])];
    const cur = selectedId != null ? order.indexOf(selectedId) : selectedTile === tile.index ? order.length - 1 : -1;
    selectedId = order[(cur + 1) % order.length];
    selectedTile = selectedId == null ? tile.index : null;
  } else {
    // annan ruta: visa rutinfo (ett nytt tryck på samma ruta stänger den)
    selectedId = null;
    selectedTile = selectedTile === tile.index || pv.map.terrain[tile.index] == null ? null : tile.index;
  }
  drawSelection();
  drawHud();
}

// ---- Uppspelning av andras drag ----
// Servern skickar de drag spelaren kunde se sedan förra turen (steg utanför synhåll är null).
// Enheterna i dragen döljs, och en kopia går stegen; sedan visas läget som det är nu.

const replayKey = code => "civalite-replay-" + code;
function seenReplay(code) {
  try { return Number(localStorage.getItem(replayKey(code))) || 0; } catch { return 0; }
}
function markReplaySeen(code, id) {
  try { localStorage.setItem(replayKey(code), String(id)); } catch { /* utan lagring spelas det upp igen nästa gång */ }
}

const sleep = (ms, token) => new Promise(res => {
  const t = setTimeout(res, ms);
  token.wake = () => { clearTimeout(t); res(); };
});
// Rör en enhet från a till b. hop: hur högt den hoppar på vägen; follow: kameran följer med.
function glide(model, a, b, ms, token, { hop = 0, follow = true } = {}) {
  return new Promise(res => {
    const t0 = performance.now();
    token.wake = res;
    const step = now => {
      if (token.stopped) return res();
      const k = Math.min(1, (now - t0) / ms), e = k * k * (3 - 2 * k);
      model.position.lerpVectors(a, b, e);
      model.position.y += Math.sin(Math.PI * k) * hop;
      if (follow) view.panTo(model.position.x, model.position.z);
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}

// Runt jorden: flytta punkten ett varv åt sidan om det gör den närmare x (så att en enhet
// som går över kartans kant tar det korta steget, inte hela vägen tillbaka över kartan)
function nearX(p, x) {
  const w = view.wrapWidth;
  if (w) while (Math.abs(p.x - x) > w / 2) p.x += p.x > x ? -w : w;
  return p;
}

// Ett steg till en grannruta: vänd sig dit och hoppa fram
const STEP_MS = 300, STEP_HOP = 0.22;
function stepTo(model, to, token, follow) {
  const from = model.position.clone();
  to = nearX(to.clone(), from.x);
  model.rotation.y = Math.atan2(-(to.x - from.x), -(to.z - from.z));
  return glide(model, from, to, STEP_MS, token, { hop: STEP_HOP, follow });
}

// Rutans mitt, i den höjd en enhet står
function standPoint([q, r]) {
  const { x, z } = tilePos(q, r);
  return new THREE.Vector3(x, standHeight(shown.data.view.map.terrain[tileIndex(q, r)] ?? "field"), z);
}

// Egen enhet går vägen den valt, medan servern tar emot draget. Svaret från servern
// visas när enheten gått klart (eller direkt om något gick fel och den står kvar).
async function walkOwn(unitId, path) {
  const model = shown.pieces?.children.find(m => m.userData.unitId === unitId);
  selectedId = unitId;
  if (shown.marks) view.scene.remove(shown.marks);   // ta bort markeringarna medan den går
  $("unitPanel").hidden = true;
  if (!model || path.length < 2) return;
  const token = {};
  walking = { pending: null };
  model.scale.setScalar(1.3);   // full storlek om den delade ruta
  for (const step of path.slice(1)) await stepTo(model, standPoint(step), token, false);
  const pending = walking.pending;
  walking = null;
  if (pending) showGame(...pending);
}

// Anfall: figuren gör ett utfall mot fienden och tillbaka medan servern räknar ut striden
async function lungeOwn(unitId, q, r) {
  const model = shown.pieces?.children.find(m => m.userData.unitId === unitId);
  if (shown.marks) view.scene.remove(shown.marks);
  $("unitPanel").hidden = true;
  if (!model) return;
  walking = { pending: null };
  const from = model.position.clone();
  const to = nearX(standPoint([q, r]), from.x);
  const mid = from.clone().lerp(to, 0.45);
  await new Promise(res => {
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / 520);
      const out = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55;   // fram snabbt, tillbaka lugnt
      model.position.lerpVectors(from, mid, out * out * (3 - 2 * out));
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  const pending = walking.pending;
  walking = null;
  if (pending) showGame(...pending);
}

async function playReplay() {
  const list = shown?.data?.replay;
  if (!list?.length) return;
  stopReplay();
  const token = { stopped: false };
  replaying = token;
  const { game } = shown.data;
  markReplaySeen(game.code, list.at(-1).id);
  selectedId = null;
  drawSelection();
  token.hiddenCities = new Set(list.filter(e => e.type === "found_city").map(e => e.city.id));
  drawUnits(new Set(list.filter(e => e.type === "move").map(e => e.unit.id)), token.hiddenCities);
  drawHud();

  const at = standPoint;
  for (const [n, ev] of list.entries()) {
    if (token.stopped) break;
    const count = list.length > 1 ? ` · ${n + 1} av ${list.length}` : "";
    if (ev.type === "attack") {
      // anfall: kameran till rutan och vad som hände (skadan bara på egna figurer)
      const mine = (ev.defender?.owner ?? ev.civilians?.[0]?.owner) === shown.data.seat;
      const name = t => UNIT_TYPES[t]?.name.toLowerCase() ?? "figur";
      const target = ev.defender ? name(ev.defender.type) : (ev.civilians ?? []).map(u => name(u.type)).join(" och ");
      let text = `${playerLabel(ev.seat)} anföll ${mine ? "din" : "en"} ${target}`;
      if (!ev.defender) text += " – den förstördes";
      else if (ev.defenderDied) text += " – den föll";
      else if (ev.yourDamage != null) text += ` – den tog ${ev.yourDamage} i skada`;
      if (ev.attackerDied) text += ", och anfallaren föll";
      $("replayText").textContent = text + count;
      const to = nearX(standPoint(ev.at), view.controls.target.x);
      await glide({ position: new THREE.Vector3() }, view.controls.target.clone(), to, 500, token);
      await sleep(1600, token);
      continue;
    }
    if (ev.type === "found_city") {
      $("replayText").textContent = `${playerLabel(ev.seat)} anlägger boningen ${ev.city.name}${count}`;
      await showFounding(ev.city, token);
      continue;
    }
    $("replayText").textContent = `${playerLabel(ev.seat)} flyttar ${(UNIT_TYPES[ev.unit.type]?.name ?? "enhet").toLowerCase()}${count}`;
    const model = makeUnit(ev.unit.type, PLAYER_COLORS[ev.unit.owner]);
    model.visible = false;
    model.rotation.y = Math.PI;
    view.scene.add(model);
    token.model = model;
    let prev = null;
    for (const step of ev.path) {
      if (token.stopped) break;
      if (!step) { model.visible = false; prev = null; await sleep(250, token); continue; }   // utom synhåll
      const to = at(step);
      if (!prev) {
        nearX(to, view.controls.target.x);   // den kopia av rutan som ligger närmast kameran
        model.position.copy(to);
        model.visible = true;
        await glide({ position: new THREE.Vector3() }, view.controls.target.clone(), to, 500, token);   // kameran dit
        await sleep(300, token);
      } else {
        await stepTo(model, to, token, true);
      }
      prev = to;
    }
    await sleep(450, token);
    view.scene.remove(model);
  }
  if (replaying === token) endReplay();
}

// Uppspelning: kameran till rutan och boningen växer fram där
async function showFounding(city, token) {
  const to = nearX(standPoint([city.q, city.r]), view.controls.target.x);
  await glide({ position: new THREE.Vector3() }, view.controls.target.clone(), to, 500, token);
  if (token.stopped) return;
  const model = placeSettlement(city);
  shown.pieces.add(model);   // står kvar resten av uppspelningen, med sin gräns
  token.hiddenCities?.delete(city.id);
  drawBorders(token.hiddenCities);
  model.scale.setScalar(0.05);
  await new Promise(res => {
    const t0 = performance.now();
    token.wake = res;
    const step = now => {
      if (token.stopped) return res();
      const k = Math.min(1, (now - t0) / 600);
      model.scale.setScalar(0.05 + 0.95 * k * k * (3 - 2 * k));
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  await sleep(900, token);
}

function endReplay() {
  if (replaying?.model) view.scene.remove(replaying.model);
  replaying = null;
  drawUnits();
  drawSelection();
  drawHud();
}

// Avbryter en pågående uppspelning (Hoppa över, eller när vyn ritas om)
function stopReplay() {
  if (!replaying) return;
  replaying.stopped = true;
  replaying.wake?.();
  endReplay();
}

$("replaySkip").addEventListener("click", stopReplay);
$("replayAgain").addEventListener("click", () => playReplay());
addEventListener("hashchange", () => { if (replaying) stopReplay(); });

// För tester: var på skärmen en ruta syns
export function _screenPos(q, r) {
  const { x, z } = tilePos(q, r);
  const v = new THREE.Vector3(x, LAND_TOP, z).project(view.camera);
  const rect = view.renderer.domElement.getBoundingClientRect();
  return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height };
}

// För tester: scenen (kamera och kontroller)
export const _view = () => view;
