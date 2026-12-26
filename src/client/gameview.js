// Spelvyn: visar partiet ur spelarens perspektiv, så som servern skickar det, och låter
// spelaren välja och flytta sina enheter när det är hens tur. Själva draget görs av servern;
// här visas bara vart enheten kan gå (samma regler som servern använder).
import { notifyControl } from "./notify.js";
import { shortTurnTime, formatTurnTime, turnSeconds, mergeSeen } from "../shared/players.js";
import { RESOURCE_ICONS } from "./resourceicons.js";
import { ACTION_ICONS, ACTION_KINDS, improveIcon, equipIcon } from "./actionicons.js";
import * as THREE from "three";
import { DIRS as HEX_DIRS } from "../shared/hex.js";
import { createScene, startRenderer } from "./render/scene.js";
import { buildTerrain, surfaceHeight } from "./render/terrain.js";
import { createTraffic } from "./render/traffic.js";
import { makeLane } from "./render/lanes.js";
import { setStanding, makeUnit, unitSize, setAfloat, putAboard, makeDust, addTorch, makeCityPiece, makePalisade, makeStoneWall, makeHarbor, makeHarborWreck, makePillageRuins, makeFlag, makeNamePlate, PLATE_OUT, addHealthBar, addCargoHealthBar, addWallBar, addStrengthBadge, addFortifyShield, animateShields, onModelsLoaded, makeArrow, PLAYER_COLORS } from "./render/models.js";
import { makeTileMark, makeLandingArrow, makeFootRing, pulseFootRing, makeTileGlow, makeMoveGlow, pulseMoveGlow } from "./render/markers.js";
import { buildBorders, disposeBorders } from "./render/borders.js";
import { setLoop, playOnce, updateMotions } from "./render/motions.js";
import { sleep, glide, stepTo, lunge, shoot, growIn, point, tween, resize } from "./render/animate.js";
import { extractableTiles, reachableTiles, movesLeft, maxMoves, moveStatus, newUnit, UNIT_TYPES, tileYields, tileMoveCost, hasRiver, hasFreshWater,
  foundCityProblem, cityYields, cityTerritory, borderOwners, citySize, CITY_NAME_MAX, buildTurnsLeft, buildWaitsFor, buildWaitsForRoom, speedFactor,
  improveProblem, IMPROVE_ROUNDS, researchPerRound, researchTurnsLeft, maxHp, unitHp, isFortified, isResting, onlyRests, fortifyProblem, fortifiesAtOnce, canAct, FORTIFY_BONUS, EQUIPMENT, equipTech, equipProblem, resourceSource, rulesAtLeast, transferTargets, unitStrength, unitRangedStrength, resourcesOnTile,
  buildCost, isWorker, isSettler, isSiege, desertHurts, seaHurts, DESERT_DAMAGE, keptAfterSwitch, fights, buildExists, theUnit as theUnitIn, theUnitCap as theUnitCapIn, unitName as unitNameIn, ownKind, ownUnitFor, wallOf, wallHp, wallMax, wallStrength, BUILDINGS as WALL_INFO, REPAIRS, freshWaterFood, BUREAUCRACY, BUREAUCRACY_OUTPUT, roadProblem, laneProblem, lanesOf, hasRoad, unitBusy, enemyZocTiles, ROAD_ROUNDS, BUILDABLE, buildIcon, buildRequires, borderCandidates, ROAD_TECH, BRIDGE_NEEDED, buildInfo, fortProblem, FORT_ROUNDS, destroyProblem, razeRelationRisks, improvementOwner, moveRelationRisks, attackRelationRisks, pillageProblem, pillageRelationRisks, isRanged, RELATIONS, RELATION_NAMES, REPUTATIONS, REPUTATION_WHY, diplomacyChoices, diplomacyChoice, diplomacyDelayed, hasPassage, enemyOccupied, isCapital, foundRelationRisks, expandRelationRisks, improvementCity, bonusResources, cityFood, harborProblem, HARBOR_ROUNDS, harborShore, harborShores, harborOwner, replacedWall, BUILDINGS, FORT_KINDS, fortKind, fortWall, repairProblem, repairRounds, BRIDGE_KINDS, bridgeKind } from "../shared/game.js";
import { attackTargets, predictAttack, predictWall, shooterAt, landerAt, deckArcher, deckFighter, deckChoice, DECK_ATTACK } from "../shared/combat.js";
import { renderAttackWindow, renderWallAttack } from "./attackwindow.js";
import { terrainInfo, FEATURES, isSea } from "../shared/terrain.js";
import { resourceInfo, RESOURCES, resourceVisible } from "../shared/resources.js";
import { TECHS, techName, availableTechs, techCost, techEffect, ERA_GATE } from "../shared/techs.js";
import { useCityWords, placeText } from "./words.js";
import { renderResearchWindow, unlocksText } from "./researchwindow.js";
import { renderCityWindow } from "./citywindow.js";
import { openGlobe, closeGlobe, leaveGlobe } from "./globewindow.js";
import { drawMiniGlobe } from "./miniglobe.js";
import { tradeOverview } from "./trades.js";
import { relationsRing } from "./relations.js";
import { unitInfoLines, buildingInfoLines } from "./unitinfo.js";
import { CIV_UNITS } from "../shared/civunits.js";
import { gridOf } from "../shared/grid.js";
import { civName, CIVS } from "../shared/civs.js";

const $ = id => document.getElementById(id);
// Rutans index och läge i världen, via kartans rutnät (grid.js)
const tileIndex = (q, r) => shown.grid.index(q, r);
const tilePos = (q, r) => shown.grid.pos(q, r);
// Höjden där en pjäs står på rutan (markens verkliga höjd på kullar, t.ex. i en dalgång)
const standY = (q, r) => shown.terrain.standAt(tileIndex(q, r));
// figurerna: på kullar med flod står de uppe på kullen, inte nere i dalgången (Gustafs önskemål 2026-12-14)
const unitY = (q, r, lx = 0, lz = 0) => shown.terrain.unitStandAt(tileIndex(q, r), lx, lz);
let view = null, shown = null, actions = null;
let selectedId = null;     // vald egen enhet
let selectedTile = null;   // vald ruta (rutinfo), när ingen enhet är vald
let foundingAt = null;     // ruta där spelaren just anlägger en boning: visa den när servern svarat
let renamingId = null;     // egen boning vars namn spelaren håller på att ändra
let cityPanelId = null;    // egen boning vars fönster är öppet (ett tryck på boningen)
let cityOpenedAt = -1e9;   // när fönstret öppnades med ett tryck på kartan
let cityTab = "overview";  // fliken i boningens fönster: "overview", "food", "units", "production", "research", "resources" eller "trade"
let cityMin = null;        // minimerat boningsfönster: { code, id }, bara översta raden syns (Gustafs önskemål 2026-12-23)
let researchOpen = false;  // forskningsfönstret är öppet
let globeOpen = false;   // jordgloben är öppen
let alertOpen = false;     // listan med det som väntar på spelaren (utropstecknet under timglaset) är öppen

let pendingAttack = null;   // { unitId, q, r, shoot } – anfall som väntar på att spelaren bekräftar

// Åt vilket håll figurerna står vända efter att ha gått eller anfallit ("spel:enhet" -> vinkel).
// Bara i den här webbläsarfliken; nya figurer och efter omladdning står de vända mot kameran.
const headings = new Map();
const headingKey = unitId => `${shown?.code}:${unitId}`;
// Boning som spelaren väljer en ny gränsruta åt (vita rutor). När en boning får utöka sin gräns
// måste spelaren välja direkt när det blir dennes tur (Gustafs beslut 2026-12-03): valläget startar
// av sig självt och går inte att lämna förrän en ruta är vald (utom när ingen ruta finns).
let expandingCity = null;
// den egna boning som måste välja en gränsruta och har en ruta att välja, eller undefined
function pendingExpand() {
  if (!shown || !myTurn()) return undefined;
  const pv = shown.data.view;
  return pv.cities.find(c => c.owner === shown.data.seat && c.expand > 0
    && borderCandidates({ map: pv.map, cities: pv.cities, rulesVersion: pv.rulesVersion }, c).size > 0);
}
// Hamn som just blivit klar: spelaren väljer vilken landruta bryggan ska gå ut från (vita rutor, som gränsrutan ovan;
// Gustafs önskemål 2026-12-19). Hamnens rutindex, eller null.
let shoringHarbor = null;
const shoresOf = i => harborShores(shown.data.view, i, shown.data.seat);
function pendingHarbor() {
  if (!shown || !myTurn()) return undefined;
  return Object.entries(shown.data.view.map.harbors ?? {}).filter(([i, h]) => h.pick && h.owner === shown.data.seat && shoresOf(Number(i)).size > 1).map(([i]) => Number(i))[0];
}
// Game over (Gustafs beslut 2026-12-04): spelaren har förlorat alla sina boningar. Visas en gång per spel och fönster.
const gameOverShown = new Set();
function announceGameOver() {
  if (!shown?.data?.view?.eliminated?.includes(shown.data.seat) || gameOverShown.has(shown.code)) return;
  gameOverShown.add(shown.code);
  // bara datorspelare kvar (Gustafs beslut 2026-12-25): spelet är slut, och OK tar bort det som efter en vinst
  const ended = shown.data.game.status === "finished" && !!shown.data.view.bots?.length;
  showNotice("Game over", "Du har förlorat alla dina boningar.", null, ended ? () => actions?.onCloseGame?.() : null);
}
// Kugghjulet uppe till vänster (Gustafs önskemål 2026-12-09, ersätter pilen): inställningar i en ruta med
// "Gå till huvudmenyn", notiser av/på och "Ge upp" (bara under ett pågående spel där spelaren är kvar; frågar först).
// Ge upp = ute (som när sista boningen går förlorad). Ger true om rutan visas.
export function openSettings() {
  const d = shown?.data;
  if (!d) return false;
  const win = $("expandNotice");
  const box = Object.assign(document.createElement("div"), { className: "cw-box info settings" });
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Inställningar");
  const body = Object.assign(document.createElement("div"), { className: "cw-body" });
  const btn = (label, cls, fn) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: cls, textContent: label });
    b.addEventListener("click", fn);
    return b;
  };
  const close = () => { closeOverlay(); };
  const title = Object.assign(document.createElement("h3"), { textContent: "Inställningar" });
  const menu = btn("Huvudmeny", "primary", () => { close(); location.hash = ""; });
  const canResign = d.game.status === "active" && !d.view.eliminated?.includes(d.seat) && !replaying && !d.watching;
  const main = () => {
    // när rundan får avslutas (Gustafs önskemål 2026-12-12); trycket växlar läget
    const endLabel = () => endTurnWhenDone() ? "Allt som kan göras har gåtts igenom" : "Oavsett om det finns saker att göra";
    // blå, med en pil längst till höger som på en rullgardinsmeny (Gustafs önskemål 2026-12-12)
    const endBtn = btn(endLabel(), "endmode", () => { setEndTurnWhenDone(!endTurnWhenDone()); endBtn.textContent = endLabel(); });
    const endNote = Object.assign(document.createElement("p"), { className: "hint", textContent: "Avsluta runda kan göras när:" });
    endNote.style.margin = "4px 0 0";
    const mapLabel = () => `Karta: ${curvedMap() ? "välvd" : "platt"}`;
    const mapBtn = btn(mapLabel(), "endmode", () => { setCurvedMap(!curvedMap()); mapBtn.textContent = mapLabel(); });
    body.replaceChildren(title, menu, notifyControl({ allGames: true }), endNote, endBtn, mapBtn,
      ...(d.watching ? [btn("Visa min karta", "", () => { close(); actions?.onWatch?.(null); })] : []),
      ...(!canWatch ? [] : bots.length === 1 ? (d.watching ? [] : [watchBtn(bots[0])]) : [btn("Visa AI-spelarens karta", "", watchList)]),
      ...(canKick ? [btn("Kicka spelare", "", kickList)] : []), ...(canResign ? [btn("Ge upp", "danger", confirmResign)] : []), btn("Stäng", "secondary", close));
    menu.focus();
  };
  // kicka en spelare genom omröstning (Gustafs önskemål 2026-12-18): mer än två spelare kvar
  const rivals = d.game.players.filter(p => p.seat !== d.seat && !p.bot && !d.view.eliminated?.includes(p.seat));
  const canKick = canResign && rivals.length >= 2;
  const para = (text, cls = "") => { const p = Object.assign(document.createElement("p"), { className: cls, textContent: text }); p.style.margin = "0"; return p; };
  const kickList = () => {
    const rows = rivals.map(p => {
      const vote = d.view.kick?.votes?.find(v => v.seat === p.seat), kept = d.view.kick?.kept?.find(k => k.seat === p.seat);
      const label = `${playerLabel(p.seat)}${p.turnTime ? ` – ${formatTurnTime(p.turnTime.seconds)} per drag` : ""}`;
      if (vote?.mine == null) {
        const b = btn(vote ? `${label}. Omröstning pågår: rösta` : label, "", () => { if (vote) { close(); askKickVote(vote); } else confirmKick(p); });
        return kept && !vote ? [b, para(`Senaste omröstningen: kvar (${kept.yes} ja, ${kept.no} nej).`, "hint")] : [b];
      }
      return [para(`${label}. Omröstning pågår: ${vote.voted} av ${vote.voters} har röstat.`, "hint")];
    }).flat();
    const back = btn("Tillbaka", "secondary", main);
    body.replaceChildren(Object.assign(document.createElement("h3"), { textContent: "Kicka spelare" }),
      para("Alla utom den det gäller måste rösta. Röstar mer än hälften ja är spelaren ute ur spelet.", "hint"), ...rows, back);
    back.focus();
  };
  // datorspelarnas kartor, för att prova dem (Gustafs önskemål 2026-12-25): bara när man är ensam människa i spelet
  const bots = d.game.players.filter(p => p.bot), canWatch = bots.length > 0 && d.game.players.length === bots.length + 1 && !replaying;
  const watchBtn = p => btn(`Visa karta: ${p.name}`, "", () => { close(); actions?.onWatch?.(p.seat); });
  const watchList = () => {
    const back = btn("Tillbaka", "secondary", main);
    body.replaceChildren(Object.assign(document.createElement("h3"), { textContent: "Visa AI-spelarens karta" }), ...bots.filter(p => !d.watching || p.seat !== d.seat).map(watchBtn), back);
    back.focus();
  };
  const confirmKick = p => {
    const text = para(`Vill du starta en omröstning om att kicka ${playerLabel(p.seat)}?`);
    text.append(document.createElement("br"), placeText("Din röst blir ja. Kickas spelaren blir hens boningar ruiner, som när någon ger upp.", p.seat));
    const no = btn("Avbryt", "secondary", kickList);
    body.replaceChildren(text, buttonRow(btn("Starta", "danger", () => { close(); castKickVote(p.seat, true); }), no));
    no.focus();
  };
  const confirmResign = () => {
    const text = Object.assign(document.createElement("p"), { textContent: "Vill du verkligen ge upp?" });
    text.style.margin = "0";
    text.append(document.createElement("br"), "Du är ute ur spelet och dina boningar blir ruiner.");
    const no = btn("Avbryt", "secondary", main);
    body.replaceChildren(text, buttonRow(btn("Ge upp", "danger", () => { close(); actions?.onResign?.(); }), no));
    no.focus();
  };
  box.append(body);
  win.replaceChildren(box);
  win.hidden = false;
  main();
  return true;
}
// Omröstning om att kicka en spelare (Gustafs önskemål 2026-12-18): den som inte röstat får frågan, även utanför sin tur
const askedKicks = new Set();
function announceKickVotes() {
  const votes = shown?.data?.view?.kick?.votes ?? [];
  const key = v => `${shown.code}:${shown.data.seat}:${v.seat}`;
  const open = new Set(votes.map(key));
  for (const k of [...askedKicks]) if (!open.has(k)) askedKicks.delete(k);   // en ny omröstning senare frågar igen
  for (const v of votes) {
    if (v.mine != null || askedKicks.has(key(v))) continue;
    askedKicks.add(key(v));
    askKickVote(v);
  }
}
function askKickVote(v) {
  const t = shown.data.game.players.find(p => p.seat === v.seat)?.turnTime;
  showNotice(`${playerLabel(v.by)} vill kicka ${playerLabel(v.seat)} på grund av inaktivitet.`,
    `${t ? `Snitt per drag i spelet: ${formatTurnTime(t.seconds)}. ` : ""}Ska spelaren kickas?`, null, null,
    { yesText: "Ja, kicka", noText: "Nej", yes: () => castKickVote(v.seat, true), no: () => castKickVote(v.seat, false) });
}
async function castKickVote(seat, yes) {
  const name = playerLabel(seat);
  if (!(await actions?.onVoteKick?.(seat, yes))) return;   // felet visas av play
  const pv = shown.data.view, vote = pv.kick?.votes?.find(v => v.seat === seat);
  if (pv.eliminated?.includes(seat)) showNotice(`${name} har blivit kickad.`);
  else if (vote) showNotice("Din röst är registrerad.", `${vote.voted} av ${vote.voters} har röstat om ${name}.`);
  else showNotice(`${name} är kvar i spelet.`, "Det blev ingen majoritet för att kicka.");
}
// Vinst (Gustafs beslut 2026-12-05): bara en spelare kvar. OK avslutar och tar spelaren till startsidan.
function announceVictory() {
  if (shown?.data?.view?.winner !== shown?.data?.seat) return false;
  notices.length = 0;   // inga andra rutor efter vinsten
  // OK: spelet raderas och spelaren kommer till startsidan
  // alla andra har gett upp (Gustafs önskemål 2026-12-09), eller förlorat sina boningar, eller en blandning
  const pv = shown.data.view, others = [...Array(pv.settings.players).keys()].filter(s => s !== shown.data.seat);
  const gaveUp = others.filter(s => pv.resigned?.includes(s)).length;
  const why = gaveUp === others.length ? "Alla andra har gett upp."
    : gaveUp ? "Alla andra civilisationer har gett upp eller förlorat sina boningar."
    : "Alla andra civilisationer har förlorat sina boningar.";
  // är någon av de andra i antiken eller senare: städer
  showNotice("Du har vunnit!", placeText(why, others.find(s => (pv.eras?.[s] ?? "stone") !== "stone") ?? others[0]), null, () => {
    if (actions?.onCloseGame) actions.onCloseGame(); else location.hash = "";
  });
  return true;
}
function promptExpand() {
  if (replaying) return;
  if (announceVictory()) return;
  announceGameOver();
  announceKickVotes();
  announceDiplomacy();
  announceProposals();
  announceCalls();
  announceTechs();
  if (pendingCaptureChoice()) { askCaptureChoice(); return; }
  if (expandingCity != null || shoringHarbor != null) return;
  const c = pendingExpand();
  if (!c) {
    const i = pendingHarbor();
    if (i == null) return;
    startShore(i);
    showNotice("Hamnen är klar! Klicka på en ruta för att välja var den ska ligga.", "", null, null, null, { city: shown.grid.coord(i) });
    focusNotice();   // visas en annan ruta först (ett färdigt bygge) hör kameran till den
    return;
  }
  startExpand(c);
  showNotice(`${c.name} växer! Klicka på en ruta för att expandera gränsen.`, "", null, null, null, { city: c });
  focusNotice();
}
// Vad spelaren redan fått visat delas mellan enheterna (Gustafs önskemål 2026-12-19): servern minns det per spelare. Webbläsarens
// eget minne fylls på från servern när spelet hämtas, och det som visas här skickas dit (samlat, en gång per nyhet).
const techsKey = (code, seat) => `civalite:techs:${code}:${seat}`, diplomacyKey = (code, seat) => `civalite:diplomacy:${code}:${seat}`;
const onServer = new Map();   // spel och plats → det servern känner till
let unsent = null;
function takeSeen({ game, seat, seen }) {
  if (seen === undefined) return;   // svar på ett drag: inget nytt från servern
  const id = `${game.code}:${seat}`, known = mergeSeen(onServer.get(id), seen);
  onServer.set(id, known);
  try {
    const read = key => JSON.parse(localStorage.getItem(key));
    if (known.techs) localStorage.setItem(techsKey(game.code, seat), JSON.stringify([...new Set([...(read(techsKey(game.code, seat)) ?? []), ...known.techs])]));
    if (known.diplomacy > (read(diplomacyKey(game.code, seat)) ?? 0)) localStorage.setItem(diplomacyKey(game.code, seat), String(known.diplomacy));
    if (known.replay > seenReplay(game.code)) markReplaySeen(game.code, known.replay);
  } catch { /* inget minne i webbläsaren */ }
}
function reportSeen(part) {
  if (!shown || shown.data?.watching) return;
  const code = shown.code, id = `${code}:${shown.data.seat}`, before = onServer.get(id) ?? {}, after = mergeSeen(before, part);
  if (JSON.stringify(mergeSeen(before, null)) === JSON.stringify(after)) return;
  onServer.set(id, after);
  if (unsent && unsent.id !== id) sendSeen();
  unsent ??= { id, code, timer: setTimeout(sendSeen, 400) };
}
function sendSeen() {
  if (!unsent) return;
  const { id, code, timer } = unsent;
  clearTimeout(timer);
  unsent = null;
  actions?.onSeen?.(code, onServer.get(id));
}
// Färdigforskad teknologi (Gustafs beslut 2026-12-04): en ruta som förklarar vad den innebär, stängs med OK.
// Vilka teknologier spelaren redan sett sparas i webbläsaren per spel; första gången ett spel öppnas
// visas inget för det som redan fanns.
function announceTechs() {
  if (!shown || shown.data.game.status !== "active") return;
  const key = techsKey(shown.code, shown.data.seat);
  const now = shown.data.view.techs ?? [];
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(key)); } catch { /* inget sparat */ }
  try { localStorage.setItem(key, JSON.stringify(now)); } catch { /* går inte att spara */ }
  reportSeen({ techs: now });
  if (!Array.isArray(seen)) return;
  for (const t of now.filter(t => !seen.includes(t))) {
    const what = unlocksText(t, shown.data?.view?.rulesVersion ?? 1);
    showNotice(`${TECHS[t]?.name ?? t} är färdigforskad!`, what ? `Den låser upp: ${what}.` : "");
    // inträdet i en ny era (Bronssmide; Gustafs önskemål 2026-12-18)
    if (t === ERA_GATE.ancient) showNotice("Välkommen till bronsåldern – den tidiga antiken!",
      "Din civilisation har förändrats med nya byggnader, enheter och resurser. Flinta är inte längre en resurs, men det är nu koppar.");
    if (t === ERA_GATE.iron) showNotice("Välkommen till järnåldern – den sena antiken!", "Din civilisation har gått in i en ny era.");
    if (t === ERA_GATE.medieval) showNotice("Välkommen till medeltiden!", "Din civilisation har gått in i en ny era.");
    if (t === ERA_GATE.renaissance) showNotice("Välkommen till renässansen!", "Din civilisation har gått in i en ny era.");
  }
}
// Diplomati som andra riktat mot spelaren sedan förra turen (Gustafs beslut 2026-12-04): en ruta per val,
// t.ex. "England har förklarat krig mot dig!". Vilka som visats sparas i webbläsaren per spel.
// Spelarens färg: vald i lobbyn (game_players.color, Gustafs önskemål 2026-12-12), annars platsens färg
const colorOf = seat => shown?.data?.game?.players?.find(p => p.seat === seat)?.color ?? PLAYER_COLORS[seat];

const DIPLOMACY_NOTICE = {
  insult: who => [`${who} har förolämpat dig!`],
  compliment: who => [`${who} har gett dig en komplimang!`],
  endAlliance: who => [`${who} har avslutat er allians.`],
  endFriendship: who => [`${who} har avbrutit er vänlighet.`],   // relationen står på raden under
  revokePassage: who => [`${who} har återkallat din fria passage. Dina enheter inom deras gräns har flyttats ut.`],
  declineCall: who => [`${who} har valt att inte hedra er allians i kriget. Alliansen har upphört.`],   // relationen står på raden under
  declareWar: who => [`${who} har förklarat krig mot dig!`],
  "requestPeace:accepted": who => [`${who} har accepterat att upphöra med fientligheterna!`],
  "requestPeace:declined": who => [`${who} har avböjt att upphöra med fientligheterna.`],
  "makePeace:accepted": who => [`${who} har accepterat fred!`],
  "makePeace:declined": who => [`${who} har avböjt fred.`],
  "requestPassage:accepted": who => [`${who} har gett dig fri passage!`],
  "requestAlliance:accepted": who => [`${who} har accepterat en allians!`],
  "requestAlliance:declined": who => [`${who} har avböjt en allians.`],
  "requestWar:accepted": (who, e) => [`${who} har gått med på att förklara ${playerLabel(e.third)} krig tillsammans med dig!`, `Ni är nu båda i krig med ${playerLabel(e.third)}.`],
  "requestWar:declined": (who, e) => [`${who} har avböjt att förklara ${playerLabel(e.third)} krig tillsammans med dig.`, "Er relation är oförändrad."],
  jointWar: (who, e) => [`${who} och ${playerLabel(e.with)} har gått ihop i krig mot dig!`, "Du är nu i krig med båda."],
  "requestPassage:declined": who => [`${who} har avböjt att ge dig fri passage.`],
};
// Begäran till spelaren som väntar på svar: en ruta med Acceptera och Avböj när turen börjar (en gång per
// begäran och fönster; finns kvar i dialogrutan tills den besvarats)
const askedProposals = new Set();
function announceProposals() {
  if (!shown) return;
  // en besvarad begäran försvinner ur vyn och dess nummer kan användas igen av nästa begäran (servern räknar från de
  // öppna): glöm den, annars visas nästa begäran med samma nummer aldrig (fel rättat 2026-12-13)
  const open = new Set((shown.data.view.proposals ?? []).map(x => `${shown.code}:${x.id}`));
  for (const key of [...askedProposals]) if (key.startsWith(`${shown.code}:`) && !open.has(key)) askedProposals.delete(key);
  if (!myTurn()) return;
  for (const pr of (shown.data.view.proposals ?? []).filter(x => x.to === shown.data.seat)) {
    const key = `${shown.code}:${pr.id}`;
    if (askedProposals.has(key)) continue;
    askedProposals.add(key);
    const who = playerLabel(pr.from);   // civilisationen (spelaren)
    const ASK = { requestPeace: "begär att ni upphör med fientligheterna", makePeace: "begär fred", requestPassage: "begär fri passage", requestAlliance: "begär allians" };
    if (pr.third != null) { showNotice(`${who} vill att ni tillsammans förklarar ${playerLabel(pr.third)} krig.`, jointText(pr.from, pr.third), pr); continue; }
    showNotice(`${who} ${ASK[pr.choice] ?? diplomacyChoice(pr.choice)?.name.toLowerCase()}.`, acceptText(pr.choice, pr.from), pr);
  }
}
// vad det innebär att gå med i ett krig tillsammans; den som frågar kan redan vara i krig med den tredje
function jointText(from, third) {
  const already = shown.data.view.contacts?.find(x => x.seat === from)?.others?.find(o => o.seat === third)?.relation === "war";
  return `${already ? `${playerLabel(from)} är redan i krig med ${playerLabel(third)}. Accepterar du är du det också, direkt.` : `Accepterar du är ni båda i krig med ${playerLabel(third)} direkt.`} Avböjer du ändras ingenting.`;
}
// vad det innebär att acceptera en begäran
function acceptText(choiceId, from) {
  const c = diplomacyChoice(choiceId);
  if (c?.passage) return `Accepterar du får ${playerLabel(from)} flytta sina enheter inom din gräns utan att det blir krig`
    + ((shown.data.view.contacts ?? []).find(x => x.seat === from)?.relation === "neutral" ? ", och relationen blir vänlig." : ".")
    + " Du måste fortfarande själv begära fri passage för att få gå inom dennes gräns."
    + ((shown.data.view.contacts ?? []).find(x => x.seat === from)?.relation === "friendly"
      ? " Avböjer du blir relationen neutral." : "");
  if (c?.alliance) return "Accepterar du blir ni allierade och får fri passage genom varandras gränser.";
  return `Accepterar du blir relationen ${(RELATION_NAMES[c?.to] ?? "").toLowerCase()}.`;
}
// Allianskallelse (Gustafs önskemål 2026-12-11): när turen börjar frågas spelaren om hen ska hedra alliansen och förklara
// krig mot den allierades fiende (en gång per fråga och fönster)
const askedCalls = new Set();
function announceCalls() {
  if (!shown || !myTurn()) return;
  for (const c of shown.data.view.calls ?? []) {
    const key = `${shown.code}:call:${c.id}`;
    if (askedCalls.has(key)) continue;
    askedCalls.add(key);
    const name = s => civName(shown.data.view.civs?.[s]) || playerLabel(s);
    showNotice(`Din allierade ${name(c.ally)} är i krig med ${name(c.enemy)}.`,
      `Vill du hedra alliansen och också förklara ${name(c.enemy)} krig? Avstår du upphör alliansen och ni blir vänliga.`, null, null,
      { yes: () => actions?.onAnswerCall(c.id, true), no: () => actions?.onAnswerCall(c.id, false), yesText: "Förklara krig", noText: "Avstå" });
  }
}
function announceDiplomacy() {
  if (!shown?.data?.diplomacy?.length) return;
  const key = diplomacyKey(shown.code, shown.data.seat);
  let seen = 0;
  try { seen = Number(localStorage.getItem(key)) || 0; } catch { /* inget sparat */ }
  const list = shown.data.diplomacy.filter(e => e.id > seen);
  if (!list.length) return;
  try { localStorage.setItem(key, String(list.at(-1).id)); } catch { /* går inte att spara */ }
  reportSeen({ diplomacy: list.at(-1).id });
  for (const e of list) {
    const who = playerLabel(e.seat);   // civilisationen (spelaren)
    if (e.type === "improved") {   // egen arbetare har förädlat klart en ruta
      const res = (resourceInfo(e.resource)?.name ?? e.resource ?? "").toLowerCase();
      // boningen som får resursen: den vars gräns rutan ligger inom (som i reglerna), inte arbetarens hemboning
      // (fel rättat 2026-12-13); utan rutan i händelsen: arbetarens boning som förut
      const pv = shown.data.view;
      const owner = e.tile != null ? improvementCity(pv, e.tile) : null;
      const city = pv.cities.find(c => c.id === (owner ?? e.city));
      showNotice(`Utvinningen av ${res} är klar${city ? ` åt ${city.name}` : ""}.`);
      continue;
    }
    if (e.type === "built") {   // bygget klart: kameran till boningen och rutan ovanför den (Gustafs önskemål 2026-12-26)
      const city = shown.data.view.cities.find(c => c.id === e.city && c.owner === shown.data.seat);
      if (city) showNotice(`${city.name} har ${e.repaired ? "reparerat" : "byggt"} klart!`, buildInfo(e.build)?.name ?? "", null, null, null, { city, above: true });
      continue;
    }
    // anfallen eller intrång (Gustafs önskemål 2026-12-12): civilisationen, spelaren inom parentes
    if (e.type === "attacked" || e.type === "intruded") {
      const civ = civName(shown.data.view.civs?.[e.seat]), name = shown.data.game.players.find(p => p.seat === e.seat)?.name;
      const them = civ && name ? `${civ} (${name})` : civ || name || playerLabel(e.seat);
      if (e.type === "intruded") showNotice(`${them} har gått in inom din gräns.`, "Relationen är nu krig.");
      else if (e.war) showNotice(`Du har blivit anfallen av ${them} inom din gräns.`, "Relationen är nu krig.");
      else showNotice(`Du har blivit anfallen av ${them}.`, "Relationen är nu fientlig.");
      continue;
    }
    if (e.type === "resigned") { showNotice(e.kicked ? `${who} har blivit kickad på grund av inaktivitet.` : `${who} har gett upp.`); continue; }
    if (e.type === "cancelled") {   // bygget avbrutet när förutsättningen försvann
      const what = UNIT_TYPES[e.build]?.name ?? WALL_INFO[e.build]?.name ?? e.build;
      showNotice(`${e.name} har slutat bygga ${what.toLowerCase()}`, `Bygget avbröts eftersom ${e.why}. ${e.lost ? "Produktionen gick förlorad. Välj" : "Produktionen finns kvar till nästa bygge, så välj"} något nytt.`);
      continue;
    }
    if (e.type === "stalled") {   // bygget står still (Gustafs önskemål 2026-12-22)
      const what = (buildInfo(e.build)?.name ?? e.build).toLowerCase(), res = (resourceInfo(e.resource)?.name ?? e.resource ?? "").toLowerCase();
      if (e.attacked) showNotice(`${e.name} har anfallits`, REPAIRS[e.build] ? "Reparationen av muren står still den här rundan. Den fortsätter nästa runda, om boningen inte anfalls igen."
        : `Bygget av ${what} står still den här rundan. Det fortsätter nästa runda, om boningen inte anfalls igen.`);
      else if (e.full) showNotice(`${e.name} har inte plats för fler enheter`, `Bygget av ${what} blir klart först när boningen har plats: när den har vuxit, eller när en av dess enheter upplöses, förbrukas eller överlåts. Produktionen sparas så länge, men går förlorad om du byter bygge.`);
      else showNotice(`Bygget i ${e.name} väntar på ${res}`, `Boningen har inte längre någon ledig resurs av den sort som ${what} kräver (${res}). Bygget blir klart först när boningen får 1 ${res} igen. Produktionen sparas så länge, men går förlorad om du byter bygge.`);
      continue;
    }
    if (e.type === "starved") {   // matbrist (Gustafs beslut 2026-12-06)
      showNotice(e.shrank ? `${e.name} har krympt av brist på mat.${e.unitType ? ` Den har inte längre plats för alla sina enheter: en ${(unitName(e.unitType) ?? "enhet").toLowerCase()} har försvunnit.` : ""}` : `Brist på mat i ${e.name}: en ${(unitName(e.unitType) ?? "enhet").toLowerCase()} har försvunnit.`);
      continue;
    }
    if (e.type === "razing" && (e.kind === "bridge" || e.kind === "fort" || e.kind === "harbor")) {   // din bro, träfästning eller hamn
      showNotice(`${who} har börjat bränna ${e.kind === "fort" ? "en fästning" : e.kind === "harbor" ? "en hamn" : "en bro"} hos dig!`,
        `Den försvinner när deras nästa tur börjar. Anfall ${theUnit(e.unitType)} innan dess så avbryts det.`);
      continue;
    }
    if (e.type === "razing") {   // en figur har börjat bränna (Gustafs önskemål 2026-12-07)
      showNotice(`${who} har börjat bränna en utvinning (${(resourceInfo(e.resource)?.name ?? e.resource ?? "").toLowerCase()}) hos dig!`,
        `Den försvinner när deras nästa tur börjar. Anfall ${theUnit(e.unitType)} innan dess så avbryts det.`);
      continue;
    }
    if (e.type === "pillaged") { showNotice(`${who} har förstört en utvinning (${(resourceInfo(e.resource)?.name ?? e.resource ?? "").toLowerCase()}) hos dig!`); continue; }
    if (e.type === "captured") { showNotice(e.choice === "take" ? `${who} har tagit över ${e.name}!` : `${who} har raserat ${e.name}!`,
      [e.improvements ? `Boningens utvinningar förstördes också (${e.improvements}).` : "",
        e.revoked ? "Utrustning, broar och träfästningar som fick sina resurser därifrån försvinner om 3 rundor; bygge av bro eller träfästning med dess trä avbröts." : ""].filter(Boolean).join(" ")); continue; }
    const [title, more] = DIPLOMACY_NOTICE[e.answer ? `${e.choice}:${e.answer}` : e.choice]?.(who, e) ?? [`${who} har ändrat er relation.`];
    showNotice(title, more ?? (e.pending ? `Relationen blir ${(RELATION_NAMES[e.relation] ?? e.relation).toLowerCase()} när deras nästa tur börjar.`
      : `Relationen är nu ${(RELATION_NAMES[e.relation] ?? e.relation).toLowerCase()}.`));
  }
}
// Ruta mitt på skärmen med en text och OK (växande boning, färdig teknologi); flera visas efter varandra
const notices = [];
// onOk: körs när rutan stängs med OK. confirm: Ja/Nej i stället för OK; confirm körs vid Ja. focus: { city, above } – kameran glider till
// boningen (något med q och r) när rutan visas; above: rutan ligger ovanför den i stället för mitt på skärmen
function showNotice(title, more = "", proposal = null, onOk = null, confirm = null, focus = null) {
  notices.push([title, more, proposal, onOk, confirm, focus]);
  if (notices.length === 1 && !overlayOpen()) showNextNotice();
}
// Samma fönster används av inställningarna, varningen och valet ta över/rasera. Är en sådan ruta öppen väntar rutorna i
// kön, och när den stängs visas kön igen – så att en begäran aldrig försvinner (Gustafs önskemål 2026-12-12).
const overlayOpen = () => { const win = $("expandNotice"); return !win.hidden && !win.querySelector("[data-notice]"); };
function focusNotice() {
  const city = notices[0]?.[5]?.city;
  if (!city || !view || overlayOpen()) return;
  const p = tilePos(city.q, city.r);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) view.panTo(p.x, p.z); else view.travel(p.x, p.z);
}
function closeOverlay() { $("expandNotice").hidden = true; if (notices.length) showNextNotice(); }
function showNextNotice() {
  const win = $("expandNotice");
  win.classList.toggle("above", !!notices[0]?.[5]?.above);
  if (!notices.length) { win.hidden = true; return; }
  const [title, more, proposal, onOk, confirm] = notices[0];
  const box = document.createElement("div");
  box.className = "cw-box info";
  box.dataset.notice = "1";   // en ruta ur kön (overlayOpen)
  box.setAttribute("role", "alertdialog");
  const body = Object.assign(document.createElement("div"), { className: "cw-body" });
  const text = Object.assign(document.createElement("p"), { textContent: title });
  text.style.margin = "0";
  if (more) text.append(document.createElement("br"), more);
  const ok = Object.assign(document.createElement("button"), { type: "button", textContent: "OK" });
  ok.addEventListener("click", () => { notices.shift(); showNextNotice(); onOk?.(); });
  // en begäran besvaras med Acceptera eller Avböj i stället för OK
  let buttons = proposal ? answerButtons(proposal, () => { notices.shift(); showNextNotice(); }) : [ok];
  if (confirm) {
    // confirm: funktion (Ja/Nej) eller { yes, no, yesText, noText } med egna knapptexter och en åtgärd för Nej
    // eller { choices: [[text, åtgärd], …] }: en knapp per val, och Avbryt
    const c = typeof confirm === "function" ? { yes: confirm } : confirm.choices ? { noText: "Avbryt" } : confirm;
    const yes = Object.assign(document.createElement("button"), { type: "button", textContent: c.yesText ?? "Ja" });
    const no = Object.assign(document.createElement("button"), { type: "button", className: "secondary", textContent: c.noText ?? "Nej" });
    yes.addEventListener("click", () => { notices.shift(); showNextNotice(); c.yes(); });
    no.addEventListener("click", () => { notices.shift(); showNextNotice(); c.no?.(); });
    buttons = [yes, no];
    if (confirm.choices) buttons = [...confirm.choices.map(([label, run]) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "primary", textContent: label });
      b.addEventListener("click", () => { notices.shift(); showNextNotice(); run(); });
      return b;
    }), no];
  }
  const row = buttonRow(...buttons);
  if (confirm?.choices) row.classList.add("choices");   // en kolumn, så att långa namn får plats
  body.append(text, row);
  box.append(body);
  win.replaceChildren(box);
  win.hidden = false;
  focusNotice();
  (confirm ? buttons.at(-1) : buttons[0]).focus();   // vid Ja/Nej ligger fokus på Nej
}
// Före turslut (main.js): måste en gränsruta väljas startas valläget i stället, och då ger den true
export function mustExpand() {
  if (pendingCaptureChoice()) { askCaptureChoice(); return true; }   // först valet för en intagen boning
  // obesvarad allianskallelse: visa frågan igen (måste besvaras under turen)
  if ((shown?.data?.view?.calls ?? []).length) { askedCalls.clear(); announceCalls(); return true; }
  const c = pendingExpand();
  if (c) { startExpand(c); return true; }   // även om valläget redan är igång: kameran tillbaka till boningen
  const i = pendingHarbor();
  if (i == null) return false;
  if (shoringHarbor == null) startShore(i);
  return true;
}
let replaying = null;   // pågående uppspelning: { stopped }
let walking = null;     // egen enhet som går: { pending } – ny vy från servern väntar tills den gått klart

// actions: { onMove(unitId, q, r), onFoundCity(unitId), onRenameCity(cityId, name), onSetBuild(cityId, build), onSetCapital(cityId), onCancelWork(unitId), onDisband(unitId),
//            onImprove(unitId, resource), onSetResearch(tech) }
// – anropas när spelaren gör något
export function setActions(a) { actions = a; }
// Får sidan laddas om (update.js)? Inte under en uppspelning, en gående enhet, ett val av gränsruta eller med en ruta öppen
export const canReload = () => !replaying && !walking && expandingCity == null && shoringHarbor == null && !notices.length && $("expandNotice").hidden;

// data: { game, seat, view }. keepCamera: uppdatering efter ett drag (kameran står kvar).
// Startar 3D-grafiken (med flera försök) innan spelet visas första gången
let renderer = null, starting = null;
export async function prepareView() {
  if (renderer) return;
  starting ??= startRenderer().finally(() => { starting = null; });   // öppnas spelet två gånger samtidigt: en och samma start
  renderer = await starting;
}
export function showGame(data, { keepCamera = false } = {}) {
  if (walking) { walking.pending = [data, { keepCamera }]; return; }   // visas när enheten gått klart
  // diplomati spelas inte upp utan visas som rutor när turen börjar (Gustafs beslut 2026-12-04)
  const note = e => ["diplomacy", "captured", "pillaged", "razing", "resigned", "improved", "built", "starved", "cancelled", "stalled", "attacked", "intruded"].includes(e.type);   // förlorad boning och förstörd förädling visas också som ruta
  if (data.replay?.some(note)) data = { ...data, diplomacy: data.replay.filter(note), replay: data.replay.filter(e => !note(e)) };
  const { game, seat, view: pv } = data;
  // boningar heter städer när ägaren är i tidiga antiken eller senare (words.js)
  useCityWords(pv.eras, seat, [...pv.cities.map(c => c.name), ...game.players.map(p => p.name)]);
  if (!data.watching) takeSeen(data);   // före allt som visar rutor eller spelar upp drag
  if (!view) {
    view = createScene($("gameCanvas"), renderer);
    view.setCurved(curvedMap());
    setupPicking();
    // arbetare som förädlar svingar hackan, ringen runt den markerade pjäsen pulserar, och
    // boningarnas produktionsknappar följer kameran
    onModelsLoaded(() => { if (shown) shown.fixedKey = null; if (shown && !replaying && !walking) { drawUnits(); drawSelection(); } });   // looks.js: modellfil klar
    setupCamDials();
    view.onFrame((dt, t) => {
      if (shown?.terrain) view.facePoles(shown.terrain);
      if (shown?.data && !$("globeBtn").hidden) drawMiniGlobe($("miniGlobe"), { renderer, map: shown.data.view.map, visible: shown.data.view.visible, cities: shown.data.view.cities, colorOf }, mapSpot());
      traffic?.update(dt, t);
      placeNamePlates();
      placeCityBadges();
      syncCamDials();
      updateMotions(dt, t);   // figurernas rörelser (render/motions.js)
      animateShields(t);      // förskansade figurers sköldar
      pulseFootRing(t);
      pulseMoveGlow(t);
    });
  }
  stopReplay();
  // första gången spelet visas, eller en annan spelares karta (datorspelarens, data.watching): kameran till egna enheter
  const fresh = shown?.code !== game.code || shown?.data?.seat !== seat;

  // kartan ritas om när man utforskat nya rutor, och när resurser (ny teknologi), förädlade rutor,
  // vägar eller boningar (vägarna går in i dem) ändrats
  const cityTiles = pv.cities.map(c => gridOf(pv.map).index(c.q, c.r)).sort((a, b) => a - b);
  const exploredKey = pv.map.terrain.map(t => (t == null ? 0 : 1)).join("")
    + JSON.stringify(pv.map.resources ?? {}) + JSON.stringify(pv.map.improvements ?? {})
    + JSON.stringify(pv.map.roads ?? {}) + Object.entries(pv.map.harbors ?? {}).map(([k, h]) => `${k}:${h.pick ? "?" : h.shore ?? ""}`).join(",") + cityTiles.join(",")
    + "p" + Object.keys(pv.map.pillaged ?? {}).join(",")   // förstörda utvinningar ritas som utbrända byggnader
    + "f" + Object.keys(pv.map.forts ?? {}).join(",")   // vägen går genom fästningens port
    + "w" + Object.entries(pv.map.wrecks ?? {}).filter(([, w]) => w.bridge || w.harbor != null).map(([k, w]) => `${k}${w.bridge ?? ""}${w.harbor ?? ""}`).join(",")   // förstörda broar och hamnar
    + Object.entries(pv.map.bridges ?? {}).filter(([, b]) => b?.kind === "stone").map(([k]) => k).join(",");   // stenbroar ritas i stenfärg
  if (!shown || shown.exploredKey !== exploredKey || shown.code !== game.code) {
    if (shown?.terrain) { view.scene.remove(shown.terrain.group); shown.terrain.dispose(); }
    const revealed = new Set(pv.map.terrain.map((t, i) => (t == null ? -1 : i)).filter(i => i >= 0));
    const terrain = buildTerrain(pv.map, { revealed, decoSalt: pv.decoSalt, cityTiles: new Set(cityTiles) });
    view.scene.add(terrain.group);
    view.fitToMap(terrain.extent, gridOf(pv.map).half);
    // längre ut än förut (Gustafs önskemål 2026-12-07: 18 → 28); molnbandet runt kartan är bredare och dimman
    // tonar det bortersta mot himlen, så att molnens kant inte syns
    view.controls.maxDistance = 28;
    view.scene.fog.near = 34;
    view.scene.fog.far = 66;
    const grid = gridOf(pv.map);
    view.setWrap(grid.wrapWidth ? { width: grid.wrapWidth, halfZ: grid.half.z } : null);
    shown = { ...(shown ?? {}), terrain, exploredKey, grid };   // rutnätet måste finnas före drawYields (fel rättat 2026-12-19)
    drawYields(pv);
  }
  if (fresh) { selectedId = null; selectedTile = null; cityPanelId = null; researchOpen = globeOpen = false; }
  // ny teknologi sedan förra gången spelet visades: säg till
  if (!fresh && shown.techs) {
    const learned = (pv.techs ?? []).filter(t => !shown.techs.includes(t));
    if (learned.length) drawYields(pv);   // t.ex. trä syns först nu (kartan själv ändras inte)
    if (learned.length) showToast(learned.map(t => {
      const unlocks = Object.keys(RESOURCES).filter(r => RESOURCES[r].revealedBy === t).map(r => RESOURCES[r].name.toLowerCase());
      return `Ny teknologi: ${techName(t)}` + (unlocks.length ? ` – nu syns ${unlocks.join(" och ")} på kartan` : "")
        + (techEffect(t) ? ` – ${techEffect(t)}` : "")
        + (BUILDABLE.filter(u => buildExists(u, pv) && buildRequires(u) === t).map(u => ` – nu kan du bygga ${UNIT_TYPES[u].name.toLowerCase()}`).join(""));
    }).join(". "));
  }
  shown.techs = [...(pv.techs ?? [])];
  // resultatet av ett eget anfall
  if (shown.attackFrom && !fresh) {
    const a = shown.attackFrom;
    shown.attackFrom = null;
    const me = pv.units.find(u => u.id === a.unitId);
    // enhetens sort, även när den fallit: då finns den bara i den förra vyn (Gustafs önskemål 2026-12-19)
    const myUnit = me ?? shown.data?.view?.units?.find(u => u.id === a.unitId);
    const mine = `Din ${(unitNameIn(myUnit, pv) ?? "enhet").toLowerCase()}`, parts = [];
    const out = data.attackOutcome;
    const w = out?.wall;   // muren anfölls också
    if (!me) parts.push(`${mine} föll i striden`);
    else if (out?.ranged || isRanged(me)) parts.push(`${mine} sköt utan att skadas`);
    else if (a.enemy != null) parts.push(`${mine} tog ${a.hp - unitHp(me)} i skada`);
    else if (w) parts.push(`${mine} anföll utan att skadas`);
    // skadan fienden tog (Gustafs önskemål 2026-12-15; servern skickar attackOutcome med svaret), i samma besked
    if (out?.defender && !isSiege(myUnit)) parts.push(`fiendens ${(unitName(out.defender) ?? "enhet").toLowerCase()} tog ${out.toDefender} i skada${out.defenderDied ? " och föll" : " och står kvar"}`);
    else if (a.enemy != null && pv.units.some(u => u.id === a.enemy)) parts.push("fienden står kvar");
    if (w) parts.push(`${wallThe(w)} tog ${w.damage} i skada${w.hp ? ` och har ${w.hp} av ${w.max} kvar` : " och är nedslagen"}`);
    const killed = (a.targets ?? []).filter(t => !pv.units.some(u => u.id === t.id));
    showToast([...(parts.length ? [parts.join(", ") + "."] : []), ...killed.map(t => destroyedText(unitName(t) ?? "en enhet", t.owner,
      shown.data.view.cities.find(c => c.id === t.home)?.name))].join(" "));
  }
  if (shown.data && shown.code === game.code && shown.data.seat === seat) razedToast(shown.data.view, pv, seat);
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
    expandingCity = shoringHarbor = null;   // promptExpand börjar om valet och centrerar där (rättat 2026-12-22)
    const mine = pv.units.find(u => u.owner === seat && isSettler(u)) ?? pv.cities.find(c => c.owner === seat)
      ?? pv.units.find(u => u.owner === seat);
    if (mine) { const p = tilePos(mine.q, mine.r); view.lookAt(p.x, p.z, 9); }
  }
  drawHud();

  if (data.watching) return;   // datorspelarens karta: inga rutor och ingen uppspelning
  // Ny tur med drag som inte spelats upp: spela upp dem
  const last = data.replay?.at(-1)?.id;
  if (myTurn() && last && last > seenReplay(game.code)) playReplay();
  // en boning har vuxit så att den får utöka sin gräns: spelaren måste välja en ruta direkt
  else promptExpand();
}

const myTurn = () => {
  const { game, seat } = shown.data;
  return game.status === "active" && game.currentSeat === seat;
};

// Tal med decimalkomma (produktionen kan få en decimal av spelets hastighet)
const num = n => String(n).replace(".", ",");
// Spelets hastighetsfaktor, som produktionen multipliceras med
const speed = () => speedFactor(shown.data.view.settings);

// Muren eller fästningen i ett anfall: namnet, och "ringmuren i Rom" eller "träfästningen"
const wallNameOf = w => (w.fort != null ? FORT_KINDS[w.building === "stonewall" ? "stone" : "wood"] : WALL_INFO[w.building]).name;
const wallThe = w => `${wallNameOf(w).toLowerCase()}en${w.fort != null ? "" : ` i ${w.city}`}`;
// Boningen på en ruta, om det finns någon
const cityAt = (q, r) => shown.data.view.cities.find(c => tileIndex(c.q, c.r) === tileIndex(q, r));

// Boningen med namnskylten under sig (pjäsen byggs i render/models.js)
let traffic = null;   // kärrorna och båtarna mellan boningarna (render/traffic.js)
const plateRoots = new Set();   // boningar vars namnskyltar följer kameran
function placeSettlement(c) {
  // pallisaden ritas runt boningen och följer kullens yta (Gustafs beslut 2026-12-05)
  const i = tileIndex(c.q, c.r), base = shown.terrain.standAt(i);
  const groundAt = (lx, lz) => { const h = shown.terrain.hillHeight(i, lx, lz); return h == null ? 0 : h - base; };
  // flod genom boningsrutan: byn håller sig borta från floden så att den syns rinna igenom (Gustafs önskemål 2026-12-14)
  const river = shown.data.view.map.rivers?.[i]?.length ? (lx, lz) => shown.terrain.riverDistance(i, lx, lz) : null;
  const hasWall = !!wallOf(c);   // murens hälsa
  const root = makeCityPiece({ id: c.id, name: c.name, size: citySize(c), capital: showsCapital(c), palisade: !!c.buildings?.includes("palisade"), stonewall: !!c.buildings?.includes("stonewall"), gates: roadGates(i),
    era: shown.data.view.eras?.[c.owner], wallDown: hasWall && wallHp(c) === 0 },
    colorOf(c.owner), civOf(c.owner), groundAt, river);
  if (hasWall) addWallBar(root, wallHp(c), wallMax(c));
  const { x, z } = tilePos(c.q, c.r);
  root.position.set(x, standY(c.q, c.r), z);
  root.traverse(o => { o.userData.tileIndex = tileIndex(c.q, c.r); });
  if (root.userData.plate) plateRoots.add(root);
  return root;
}

// Kärror och båtar mellan egna boningar med förbindelse (render/traffic.js, Gustafs önskemål 2026-12-26); inte under uppspelningen.
// Bara utsmyckning: går något fel ritas de inte, men spelet fungerar
function drawTraffic() {
  const { view: pv, seat } = shown.data;
  if (!traffic) { traffic = createTraffic(matchMedia("(prefers-reduced-motion: reduce)").matches); view.scene.add(traffic.group); }
  try {
    traffic.setRoutes({ world: pv, seat, grid: shown.grid, terrain: shown.terrain, color: colorOf(seat), units: pv.units.filter(u => u.aboard == null) });
    traffic.setHidden(!!replaying);
  } catch (e) { traffic.setHidden(true); console.warn("trafiken ritades inte:", e); }
}
// Gränsen runt boningarnas områden (byggs i render/borders.js)
function drawBorders(hiddenCities = null) {
  const { view: pv } = shown.data;
  if (shown.borders) { view.scene.remove(shown.borders); disposeBorders(shown.borders); }
  const areas = pv.cities.filter(c => !hiddenCities?.has(c.id)).map(c => ({ tiles: cityTerritory(pv.map, c), color: colorOf(c.owner), owner: c.owner }));
  // andras gränser där boningen själv inte är utforskad
  for (const b of pv.foreignBorders ?? []) areas.push({ tiles: b.tiles, color: colorOf(b.owner), owner: b.owner });
  shown.borders = buildBorders(pv.map, shown.grid, areas, (i, lx, lz) => shown.terrain.borderHeight(i, lx, lz), shown.terrain.hasDetail);
  view.scene.add(shown.borders);
}

// Spelarens civilisation (för civilisationsspecifikt utseende, render/looks.js)
const civOf = owner => shown?.data?.view?.civs?.[owner] ?? null;

// Färdig utrustning som syns på figuren (yxa, häst)
const readyGear = u => ({ ...Object.fromEntries(Object.entries(u?.gear ?? {}).filter(([, v]) => v?.ready).map(([g]) => [g, true])), kind: ownKind(u, shown?.data?.view) });
// Enhetens namn i texter, med spelarens vy så att en egen enhet (civunits.js) får sitt namn. u: en enhet eller dess typ
const theUnit = u => theUnitIn(u, shown?.data?.view), theUnitCap = u => theUnitCapIn(u, shown?.data?.view), unitName = u => unitNameIn(u, shown?.data?.view);

// Enheter och boningar. hidden: enheter som inte ska ritas (de som spelas upp);
// hiddenCities: boningar som anläggs i uppspelningen och visas först då.
function drawUnits(hidden = null, hiddenCities = null) {
  const { view: pv } = shown.data;
  // släpp de gamla pjäsernas former ur grafikminnet, annars växer det för varje omritning (rättat 2026-12-22). Former som delas
  // med något som fortfarande syns laddas upp igen av three när de ritas nästa gång
  if (shown.pieces) {
    view.scene.remove(shown.pieces);
    shown.pieces.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); });
  }
  const pieces = new THREE.Group();
  for (const c of pv.cities) if (!hiddenCities?.has(c.id)) pieces.add(placeSettlement(c));
  // ruiner efter raserade boningar: boningen som den såg ut, men utbränd (Gustafs önskemål 2026-12-21; äldre ruiner saknar
  // storlek och era: storlek 1 och ägarens era nu)
  for (const [k, ru] of Object.entries(pv.ruins ?? {})) {
    const i = Number(k), { q, r } = gridOf(pv.map).coord(i), { x, z } = tilePos(q, r), base = standY(q, r);
    const groundAt = (lx, lz) => { const h = shown.terrain.hillHeight(i, lx, lz); return h == null ? 0 : h - base; };
    const river = pv.map.rivers?.[i]?.length ? (lx, lz) => shown.terrain.riverDistance(i, lx, lz) : null;
    const ruin = makeCityPiece({ id: ru.id ?? i, name: ru.name, size: ru.size ?? 1, era: ru.era ?? pv.eras?.[ru.owner], ruined: true,
      palisade: ru.wall === "wood", stonewall: ru.wall === "stone", gates: roadGates(i) }, colorOf(ru.owner), civOf(ru.owner), groundAt, river);
    ruin.position.set(x, base, z);
    ruin.traverse(o => { o.userData.tileIndex = i; });
    pieces.add(ruin);
  }
  // en liten flagga i ägarens färg över varje förädlad ruta, bredvid förädlingens byggnad (Gustafs beslut 2026-12-05)
  const owners = { map: pv.map, cities: pv.cities, improvedFor: pv.map.improvedFor };
  for (const k of Object.keys(pv.map.improvements ?? {})) {
    const i = Number(k), owner = improvementOwner(owners, i);
    // på vattnet bara fiskebåten (Gustafs önskemål 2026-12-09)
    if (owner == null || pv.map.terrain[i] == null || (terrainInfo(pv.map.terrain[i])?.sea && resourceInfo(pv.map.improvements[k])?.improvement !== "boat")) continue;
    if (shown.terrain.paintBoat(i, colorOf(owner))) continue;   // fiskebåten: randen i seglet i stället för en flagga (Gustafs önskemål 2026-12-22)
    const { q, r } = gridOf(pv.map).coord(i), { x, z } = tilePos(q, r), lx = 0.36, lz = -0.42;
    const camp = shown.terrain.campFlag(i), h = shown.terrain.hillHeight(i, lx, lz), flag = makeFlag(colorOf(owner));
    flag.position.set(x + (camp?.x ?? lx), camp?.y ?? h ?? standY(q, r), z + (camp?.z ?? lz));
    flag.traverse(o => { o.userData.tileIndex = i; });
    pieces.add(flag);
  }
  // ruiner efter förstörda förädlingar: byggnaden står kvar utbränd (terrain.js, Gustafs önskemål 2026-12-21) och det ryker ur
  // den; ser spelaren inte resursen (okänd byggnad) blir det som förut utbrända stockar och rök (Gustafs beslut 2026-12-05)
  for (const k of Object.keys(pv.map.pillaged ?? {})) {
    if (pv.map.improvements?.[k]) continue;
    const i = Number(k), { q, r } = gridOf(pv.map).coord(i), { x, z } = tilePos(q, r), base = standY(q, r);
    const camp = shown.terrain.campFlag(i), building = pv.map.resources?.[k] ? { ox: camp?.x ?? 0.22, oz: camp?.z ?? -0.34 } : null;
    if (building && terrainInfo(pv.map.terrain[i])?.sea) continue;   // fiskebåten har sjunkit: vraket räcker, ingen rök (Gustafs önskemål 2026-12-22)
    const ruin = makePillageRuins(i, (lx, lz) => { const h = shown.terrain.hillHeight(i, lx, lz); return h == null ? 0 : h - base; }, building);
    ruin.position.set(x, base, z);
    ruin.traverse(o => { o.userData.tileIndex = i; });
    pieces.add(ruin);
  }
  // förstörda hamnar (map.wrecks, Gustafs önskemål 2026-12-20): på samma ställe och åt samma håll som hamnen stod
  for (const [k, w] of Object.entries(pv.map.wrecks ?? {})) {
    if (w.harbor == null || pv.map.harbors?.[k]) continue;
    const i = Number(k), grid = gridOf(pv.map), a = grid.coord(i), b = grid.coord(w.harbor), at = tilePos(a.q, a.r), to = tilePos(b.q, b.r), wreck = makeHarborWreck();
    wreck.position.set(at.x, 0.24, at.z);
    wreck.rotation.y = Math.atan2(to.x - at.x, to.z - at.z);
    wreck.traverse(o => { o.userData.tileIndex = i; });
    pieces.add(wreck);
  }
  // sjövägar: ljus farled med bojar, och en brygga där den når en väg eller boning i land (Gustafs val C 2026-12-26)
  for (const k of Object.keys(lanesOf(pv))) pieces.add(placeLane(Number(k)));
  // hamnar: en träbrygga ut från stranden (Gustafs beslut 2026-12-16)
  // syns först när ägaren valt vilken landruta den ligger mot (Gustafs önskemål 2026-12-20)
  for (const k of Object.keys(pv.map.harbors ?? {}).filter(k => !pv.map.harbors[k].pick)) {
    const i = Number(k), grid = gridOf(pv.map), { q, r } = grid.coord(i), { x, z } = tilePos(q, r);
    // bryggan pekar från närmaste landgranne ut mot rutans mitt
    const shore = harborShore(pv.map, i);
    const lc = shore != null ? grid.coord(shore) : null, toward = lc ? tilePos(lc.q, lc.r) : { x, z: z - 1 };
    const pier = makeHarbor(colorOf(pv.map.harbors[k].owner));
    pier.position.set(x, 0.24, z);   // vattenytan (WATER_TOP i terrain.js)
    pier.rotation.y = Math.atan2(toward.x - x, toward.z - z);
    pier.traverse(o => { o.userData.tileIndex = i; });
    pieces.add(pier);
  }
  // träfästningar: en trämur runt rutan, med portar där vägar går ut (Gustafs beslut 2026-12-05)
  // Muren står på en låg jordvall, på samma ställe som förut (Gustafs önskemål 2026-12-06; muren en bit in ångrades)
  for (const k of Object.keys(pv.map.forts ?? {})) {
    const i = Number(k), { q, r } = gridOf(pv.map).coord(i), { x, z } = tilePos(q, r), base = standY(q, r);
    const ground = (lx, lz) => { const h = shown.terrain.hillHeight(i, lx, lz); return h == null ? 0 : h - base; };
    // stenfästning: exakt som stenmuren i en boning (Gustafs beslut 2026-12-18); hälsan och ruinen (0) som murens
    const wall = fortWall(pv, i), ruined = !!wall && wallHp(wall) === 0;
    const fort = fortKind(pv.map.forts[k]) === "stone" ? makeStoneWall(ground, roadGates(i), null, { ruined, seed: i }) : makePalisade(ground, i, roadGates(i), { rampart: true, ruined });
    if (wall) addWallBar(fort, wallHp(wall), wallMax(wall));
    fort.position.set(x, base, z);
    fort.traverse(o => { o.userData.tileIndex = i; });
    pieces.add(fort);
  }
  // lämningar efter förstörda fästningar (Gustafs önskemål 2026-12-19); förstörda broar ritas i terrain.js
  for (const [k, w] of Object.entries(pv.map.wrecks ?? {})) {
    const i = Number(k);
    if (!w.fort || pv.map.forts?.[i]) continue;
    const { q, r } = gridOf(pv.map).coord(i), { x, z } = tilePos(q, r), base = standY(q, r);
    const ground = (lx, lz) => { const h = shown.terrain.hillHeight(i, lx, lz); return h == null ? 0 : h - base; };
    const ruin = w.fort === "stone" ? makeStoneWall(ground, roadGates(i), null, { ruined: true, seed: i }) : makePalisade(ground, i, roadGates(i), { rampart: true, ruined: true });
    ruin.position.set(x, base, z);
    ruin.traverse(o => { o.userData.tileIndex = i; });
    pieces.add(ruin);
  }
  for (const p of pieces.children) shown.terrain.shadePiece(p, p.userData.tileIndex);   // byggnader på rutor man inte ser just nu ligger i dunkel
  drawBorders(hiddenCities);
  drawCityBadges();
  // på en ruta kan det stå en militär och en civil enhet: ställ dem bredvid varandra
  const byTile = new Map();
  for (const u of pv.units) {
    if (u.aboard != null && pv.units.some(g => g.id === u.aboard)) continue;   // står på galärens däck (ritas med den)
    if (hidden?.has(u.id)) continue; const k = tileIndex(u.q, u.r); byTile.set(k, [...(byTile.get(k) ?? []), u]); }
  for (const [, list] of byTile) {
    list.forEach((u, n) => {
      const model = makeUnit(u.type, colorOf(u.owner), readyGear(u), civOf(u.owner), shown.data.view.eras?.[u.owner], u.id);
      // bränner något: fackla i handen som figuren vevar med, syns för alla som ser figuren (Gustafs önskemål 2026-12-07)
      if (u.raze || u.razing) addTorch(model);
      setLoop(model, u.raze || u.razing ? "raze" : u.work || u.working ? "work" : "idle", u.id);   // arbetare som utvinner svingar hackan
      if (maxHp(u)) addHealthBar(model, unitHp(u), maxHp(u));   // hälsa, egna och andras (inte för civila)
      // styrkan vid foten (med utrustning); distansfigurer visar distansstyrkan (Gustafs önskemål 2026-12-11)
      if (fights(u)) addStrengthBadge(model, isRanged(u) ? unitRangedStrength(u, pv) : unitStrength(u, pv));
      if (isFortified(u)) addFortifyShield(model, colorOf(u.owner));   // förskansad: sköld, syns för alla
      // arbetar eller förskansar sig: dammoln runt foten, syns för alla som ser figuren (Gustafs önskemål 2026-12-06)
      if (u.work || u.working || ((u.fortify === "pending" || u.fortifying) && !onlyRests(u))) model.add(makeDust(Number(String(u.id).replace(/\D/g, "")) || 0));
      const { x, z } = tilePos(u.q, u.r);
      const shared = list.length > 1;
      const dx = shared ? (n === 0 ? -0.34 : 0.34) : 0;
      model.position.set(x + dx, unitY(u.q, u.r, dx, shared ? 0.1 : 0), z + (shared ? 0.1 : 0));
      if (onWater([u.q, u.r])) setAfloat(model, true);   // arbetare på kustvattnet står i en liten båt
      if (shared) model.scale.multiplyScalar(0.8);   // landenheter på vatten: samma storlek som förut (0,72 × 1,3 ≈ 0,8 × 1,17)
      else afloatSize(model, onWater([u.q, u.r]));
      // dit den senast gick eller anföll (unit.facing från servern), annars framsidan (+z) mot kameran
      model.rotation.y = u.facing ?? headings.get(headingKey(u.id)) ?? (u.id % 5 - 2) * 0.15;
      model.userData.groundAt = unitGroundAt(model, tileIndex(u.q, u.r), x, z);   // på en kulle: skenet och guldringen följer marken
      if (u.owner === shown.data.seat && myTurn() && movesLeft(u) > 0) model.add(makeMoveGlow(model.userData.groundAt));   // egna med poäng kvar: grönt sken (andras syns inte)
      model.traverse(o => { o.userData.unitId = u.id; o.userData.tileIndex = tileIndex(u.q, u.r); });
      addCargo(model, u.id);
      setStanding(model, true);   // står stilla: fast skugga, även från båten, facklan och lasten
      pieces.add(model);
    });
  }
  view.scene.add(pieces);
  shown.pieces = pieces;
  drawTraffic();
  // skuggorna ritas om bara när det som står fast har ändrats (terrängen: fitToMap)
  const fixed = JSON.stringify([shown.code, pv.cities.filter(c => !hiddenCities?.has(c.id)).map(c => [c.id, citySize(c), c.buildings, wallHp(c) === 0, pv.eras?.[c.owner]]),
    pv.ruins, pv.map.forts, pv.map.wrecks, pv.map.improvements,
    pv.units.filter(u => !hidden?.has(u.id)).map(u => [u.id, u.q, u.r, u.facing ?? headings.get(headingKey(u.id)), u.type, u.aboard, Object.keys(readyGear(u)), !!(u.work || u.working), !!(u.raze || u.razing)])]);
  if (fixed !== shown.fixedKey) { shown.fixedKey = fixed; view.shadowsChanged(); }
}

function placeLane(i) {
  const pv = shown.data.view, lanes = lanesOf(pv), { q, r } = shown.grid.coord(i), { x, z } = tilePos(q, r), towns = new Set(pv.cities.map(c => tileIndex(c.q, c.r)));
  const arms = shown.grid.neighbors(i).filter(({ j }) => j !== undefined && (lanes[j] || pv.map.roads?.[j] || towns.has(j))).map(({ j, d }) => {
    const [dq, dr] = HEX_DIRS[d], a = [Math.sqrt(3) * (dq + dr / 2), 1.5 * dr], l = Math.hypot(...a);
    return { x: a[0] / l, z: a[1] / l, shore: !lanes[j] };
  });
  const lane = makeLane(arms, { jetty: !pv.map.harbors?.[i] });
  lane.position.set(x, shown.terrain.borderHeight(i, 0, 0) ?? 0.24, z);
  lane.userData.tileIndex = i;
  lane.traverse(o => { o.userData.tileIndex = i; });
  return lane;
}
// Sidorna (0–5, som i makePalisade) där en väg går ut ur rutan: mot grannar med väg, och från en vägruta även
// mot en boning. Sida k ligger i riktningen 120° + 60°·k.
function roadGates(i) {
  const pv = shown.data.view, harbors = pv.map.harbors ?? {};
  const roads = { ...Object.fromEntries(Object.entries(pv.map.wrecks ?? {}).filter(([, w]) => w.bridge).map(([k]) => [k, 1])), ...(pv.map.roads ?? {}) };   // även vägen till en förstörd bro
  const cityTiles = new Set(pv.cities.map(c => tileIndex(c.q, c.r))), isCity = cityTiles.has(i);
  if (!roads[i] && !isCity) return [];
  // en väg på rutan hamnens brygga går ut från fortsätter fram till bryggan (Gustafs önskemål 2026-12-17)
  const toHarbor = j => roads[i] && harbors[j] && !harbors[j].pick && harborShore(pv.map, j) === i;
  return shown.grid.neighbors(i).filter(({ j }) => j !== undefined && (roads[j] || (!isCity && cityTiles.has(j)) || toHarbor(j))).map(({ d }) => {
    const [dq, dr] = HEX_DIRS[d], a = Math.atan2(1.5 * dr, Math.sqrt(3) * (dq + dr / 2)) * 180 / Math.PI;
    return ((Math.round((a - 120) / 60) % 6) + 6) % 6;
  });
}
// Markens höjd under en figur på en kulle, i figurens egna koordinater (med dess plats, vridning och storlek),
// så att det gröna skenet och guldringen ligger på kullen och inte sjunker in i den (Gustafs beslut 2026-12-05).
// null om rutan inte är en kulle.
const UP = new THREE.Vector3(0, 1, 0);
function unitGroundAt(model, i, cx, cz) {
  if (shown.terrain.hillHeight(i, 0, 0) == null) return null;
  const s = model.scale.x, rot = model.rotation.y, { x: mx, y: base, z: mz } = model.position, v = new THREE.Vector3();
  return (lx, lz) => {
    v.set(lx * s, 0, lz * s).applyAxisAngle(UP, rot);
    const h = shown.terrain.hillHeight(i, mx - cx + v.x, mz - cz + v.z);
    return h == null ? null : (h - base) / s;
  };
}
// Valt bygge i boningsfönstret: byter man ett pågående bygge går produktionen förlorad, så fråga först (Gustafs önskemål
// 2026-12-06); go: välj bygget. Hälften ligger kvar (Gustafs beslut 2026-12-25)
function buildChosen(c, type, go) {
  if (c.build != null && c.build !== (type ?? null) && (c.production ?? 0) > 0) {
    const now = (buildInfo(c.build)?.name ?? c.build).toLowerCase();
    const amountText = `${c.name} har ${String(c.production).replace(".", ",")} produktion på ${now}.`;
    showNotice(type == null ? `Avbryta bygget i ${c.name}?` : `Byta produktion i ${c.name}?`,
      `${amountText} ${type == null ? "Avbryter" : "Byter"} du försvinner hälften, och ${String(keptAfterSwitch(c.production)).replace(".", ",")} ligger kvar till nästa gång du väljer det bygget. Vill du fortsätta?`, null, null, go);
  } else go();
}
// En landenhet ensam på en vattenruta sitter i båten och ser därför mindre ut: den görs 20 % större där
// (Gustafs önskemål 2026-12-18), sedan 10 % mindre, 1,08 (Gustafs önskemål 2026-12-20).
// Nu 1,2 av den mindre storleken på land (LAND_SIZE): i kanot, eka och flotte är enheten lika stor som förut (Gustafs beslut 2026-12-22). Skeppens storlek: GALLEY_SCALE i models.js.
const AFLOAT_SCALE = 1.2;
// token: under ett steg ändras storleken mjukt i stället för med ett hopp (v0.943)
function afloatSize(model, water, token = null) {
  if (model.userData.naval) return;
  const size = unitSize(model) * (water ? AFLOAT_SCALE : 1);
  if (token) resize(model, size, token); else model.scale.setScalar(size);
}
// Stjärnan på skylten. Andras säte: bara det servern säger – reglernas reserv (äldsta boningen) gissade fel när man inte sett
// alla den andras boningar (rättat 2026-12-20)
const showsCapital = c => (c.owner === shown.data.seat ? isCapital(shown.data.view.cities, c) : !!c.capital);
// Rutorna där enheten ombord kan landsättas: landrutor intill galären som den når (inte längre in i land)
function landingTiles(ship, cargo, world) {
  const pv = shown.data.view, reach = reachableTiles(world, cargo), at = tileIndex(ship.q, ship.r);
  return shown.grid.neighbors(at).map(({ j }) => j).filter(j => j !== undefined && reach.get(j) && !isSea(pv.map.terrain[j])
    && !pv.units.some(u => u.owner === shown.data.seat && tileIndex(u.q, u.r) === j && !!UNIT_TYPES[u.type]?.civilian === !!UNIT_TYPES[cargo.type]?.civilian));
}
// Rutmarkeringar på en kulle följer marken (null på annan terräng)
const tileGroundAt = i => (shown.terrain.hillHeight(i, 0, 0) == null ? null : (lx, lz) => shown.terrain.hillHeight(i, lx, lz));
// Markens höjd i varje punkt på rutan (som gränslinjerna: kullar, sandvågor, flodfåror, vatten). Strax utanför kanten gäller grannens mark, utom vid ett
// högt steg (outforskat, klippa): där fortsätter rutans egen höjd
function tileSurface(i) {
  const map = shown.data.view.map, on = (j, lx, lz) => {
    const t = map.terrain[j];   // på ett berg ligger skenet runt foten; på vatten en bit över vågorna
    return t === "mountain" ? surfaceHeight(t) : (shown.terrain.borderHeight(j, lx, lz) ?? surfaceHeight(t)) + (terrainInfo(t).sea ? 0.03 : 0);
  };
  const c = shown.grid.coord(i), p = shown.grid.pos(c.q, c.r), wrap = shown.grid.wrapWidth || 0;
  const near = shown.grid.neighbors(i).filter(({ j }) => j !== undefined && map.terrain[j] != null).map(({ j }) => {
    const n = shown.grid.coord(j), o = shown.grid.pos(n.q, n.r), dx = o.x - p.x;
    return { j, dx: wrap ? dx - wrap * Math.round(dx / wrap) : dx, dz: o.z - p.z };
  });
  return (lx, lz) => {
    const own = on(i, lx, lz), n = near.find(o => Math.hypot(lx - o.dx, lz - o.dz) < Math.hypot(lx, lz) - 1e-6);
    if (!n) return own;
    const other = on(n.j, lx - n.dx, lz - n.dz);
    return Math.abs(other - own) < 0.12 ? Math.max(own, other) : own;
  };
}
// Markerad pjäs: ett guldljus som löper runt dess fot (render/markers.js). Ringen sitter på
// modellen, så den följer med när pjäsen går.
function highlightPiece(unitId) {
  if (shown.lit) { shown.lit.ring.removeFromParent(); shown.lit = null; }
  const model = unitId == null ? null : shown.pieces?.children.find(m => m.userData.unitId === unitId && m.userData.type);
  if (!model) return;
  const ring = makeFootRing(model.userData.groundAt);
  Object.assign(ring.userData, { unitId: model.userData.unitId, tileIndex: model.userData.tileIndex });   // klick på ringen = klick på figuren
  model.add(ring);
  shown.lit = { ring };
}

function drawSelection() {
  if (shown.marks) view.scene.remove(shown.marks);
  // en enhet ombord styrs inte själv: är den vald (t.ex. just gått ombord) väljs galären (Gustafs beslut 2026-12-17)
  const sel = selectedId != null ? shown.data.view.units.find(u => u.id === selectedId) : null;
  if (sel?.aboard != null && shown.data.view.units.some(u => u.id === sel.aboard)) selectedId = sel.aboard;
  const marks = new THREE.Group();
  shown.reach = new Map();
  shown.attacks = new Set();
  const { view: pv } = shown.data;
  const unit = pv.units.find(u => u.id === selectedId);
  // rutor boningen kan utöka gränsen med: gula ramar
  const expCity = expandingCity != null && myTurn() ? pv.cities.find(c => c.id === expandingCity && c.expand > 0) : null;
  shown.expandTiles = expCity ? borderCandidates({ map: pv.map, cities: pv.cities, rulesVersion: pv.rulesVersion }, expCity) : new Set();
  if (expandingCity == null && shoringHarbor != null && myTurn()) shown.expandTiles = shoresOf(shoringHarbor);   // hamnens sida: samma vita rutor
  for (const i of shown.expandTiles) { const { q, r } = shown.grid.coord(i), p = tilePos(q, r); marks.add(makeTileMark("reach", p.x, p.z, tileGroundAt(i))); }   // vita som rutorna en enhet kan gå till (Gustafs önskemål 2026-12-22; förut gula)
  if (!unit && selectedTile != null) {
    const { q, r } = shown.grid.coord(selectedTile), { x, z } = tilePos(q, r), glow = makeTileGlow(tileSurface(selectedTile));
    glow.position.set(x, 0, z);
    marks.add(glow);
  }
  highlightPiece(unit?.id);   // ring runt den markerade pjäsens fot, i stället för att rutan ramas in
  if (unit) {
    if (myTurn()) {
      // samma värld för förflyttning och anfall: utan techs kunde närstrid ut på vattnet (kräver Kanotbygge) inte markeras
      const world = { map: pv.map, units: pv.units, cities: pv.cities, techs: pv.techs, relationTo: relationNow, rulesVersion: pv.rulesVersion, civs: pv.civs,
        foreignBorders: pv.foreignBorders, passage: pv.passage };
      shown.reach = reachableTiles(world, unit);
      const zoc = enemyZocTiles({ map: pv.map, units: pv.units, relationTo: relationNow, rulesVersion: pv.rulesVersion }, unit);
      for (const [i, t] of shown.reach) { const p = tilePos(t.q, t.r); marks.add(makeTileMark(zoc.has(i) ? "zoc" : "reach", p.x, p.z, tileGroundAt(i))); }
      // vald galär med en egen enhet ombord: lys upp landrutorna där enheten kan landsättas, som galärens egna rutor
      // (Gustafs önskemål 2026-12-17); ett tryck där frågar om landsättning (onTile)
      const cargo = UNIT_TYPES[unit.type]?.naval ? pv.units.find(u => u.aboard === unit.id && u.owner === shown.data.seat) : null;
      // bara kustrutorna intill galären, med en böjd pil från galären (Gustafs önskemål 2026-12-17)
      if (cargo) for (const i of landingTiles(unit, cargo, world)) {
        const t = shown.grid.coord(i), p = tilePos(t.q, t.r), s = tilePos(unit.q, unit.r);
        marks.add(makeTileMark("reach", p.x, p.z, tileGroundAt(i)));
        marks.add(makeLandingArrow(p.x, p.z, s.x - p.x, s.z - p.z, tileGroundAt(i)));
      }
      // vald arbetare: vita symboler på rutorna i närheten där den kan utvinna en resurs (Gustafs önskemål 2026-12-23)
      for (const [i, res] of extractableTiles(pv, unit, pv.techs)) {
        const { q, r } = shown.grid.coord(i), p = tilePos(q, r), mat = extractMaterial(res), s = new THREE.Sprite(mat);
        s.scale.set(EXTRACT_SIZE * mat.userData.aspect, EXTRACT_SIZE, 1);
        s.position.set(p.x, shown.terrain.standAt(i) + 0.5, p.z);
        s.renderOrder = 7;
        s.raycast = () => {};   // ett tryck gäller rutan
        marks.add(s);
      }
      // fiender på granne-rutor som figuren kan anfalla: röd ram
      shown.attacks = attackTargets(world, unit);
      shown.world = world;
      for (const i of shown.attacks) { const { q, r } = shown.grid.coord(i), p = tilePos(q, r); marks.add(makeTileMark("attack", p.x, p.z, tileGroundAt(i))); }
    }
  }
  view.scene.add(marks);
  shown.marks = marks;
}

// Snittid per drag i spelet, ett märke uppe till höger på civilisationens knapp (Gustafs önskemål 2026-12-18).
// Null utan drag.
function turnTimeBadge(seat) {
  const t = shown.data.game.players.find(p => p.seat === seat)?.turnTime;
  if (!t) return null;
  const b = Object.assign(document.createElement("span"), { className: "turntime" });
  b.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 3.2V6l2 1.3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
  b.append(shortTurnTime(t.seconds));
  b.setAttribute("aria-label", `Snitt per drag i spelet: ${formatTurnTime(t.seconds)}`);
  return b;
}
// Upptäckta civilisationer: en rund knapp per civilisation i spelarens färg med civilisationens
// begynnelsebokstav. Knapparna ska på sikt öppna en dialog; tills vidare händer inget (Gustafs beslut 2026-12-04).
function drawContacts() {
  const box = $("contacts");
  const { game, view: pv } = shown.data;
  const active = game.status === "active" && !replaying;
  const list = active ? pv.contacts ?? [] : [];   // utslagna blir genomskinliga
  box.hidden = !active;
  // den egna civilisationen närmast turknappen, som de andra men utan smiley (Gustafs beslut 2026-12-05); ett tryck visar det egna ryktet
  const me = shown.data.seat;
  const own = Object.assign(document.createElement("button"), { type: "button", className: "contact" });
  const ownFlag = CIVS[pv.civs?.[me]]?.flag;
  if (ownFlag) own.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ownFlag}</svg>`;
  else own.textContent = (civName(pv.civs?.[me]) || playerLabel(me)).charAt(0).toUpperCase();
  own.title = `${civName(pv.civs?.[me]) || playerLabel(me)} (du)`;
  own.setAttribute("aria-label", own.title);
  own.style.setProperty("--civ", colorOf(me));
  own.addEventListener("click", () => openDialog(me));
  const ownWrap = Object.assign(document.createElement("span"), { className: "contactwrap self" });
  ownWrap.append(own, ...[turnTimeBadge(me)].filter(Boolean));
  box.replaceChildren(ownWrap, ...list.map(({ seat, relation, out }) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "contact" });
    const label = `${playerLabel(seat)} – ${RELATION_NAMES[relation] ?? relation}`;
    // flaggan fyller knappen, kanten i civilisationens gränsfärg (Gustafs beslut 2026-12-04)
    const flag = CIVS[pv.civs?.[seat]]?.flag;
    if (flag) b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${flag}</svg>`;
    else b.textContent = (civName(pv.civs?.[seat]) || playerLabel(seat)).charAt(0).toUpperCase();
    b.title = label;
    b.setAttribute("aria-label", label);
    b.style.setProperty("--civ", colorOf(seat));
    // relationen som en smiley i hörnet (Gustafs beslut 2026-12-04)
    const wrap = Object.assign(document.createElement("span"), { className: "contactwrap" + (out ? " out" : "") });
    const face = Object.assign(document.createElement("span"), { className: "mood" });
    face.innerHTML = moodFace(relation);
    face.setAttribute("aria-hidden", "true");
    wrap.append(b, face, ...[out ? null : turnTimeBadge(seat)].filter(Boolean));
    b.addEventListener("click", () => openDialog(seat));   // dialog med ett tryck (Gustafs önskemål 2026-12-07; förut dubbelklick)
    return wrap;
  }));
}
// Dialog med en annan civilisation (Gustafs beslut 2026-12-04): öppnas med ett tryck (förut dubbelklick) på civilisationens
// knapp uppe till höger. Ramen finns; vad som ska stå och gå att göra där bestäms härnäst.
let dialogSeat = null;
function openDialog(seat) {
  if (!shown || replaying) return;
  const pv = shown.data.view;
  const mine = seat === shown.data.seat;   // den egna: bara ryktet (Gustafs önskemål 2026-12-25)
  const contact = mine ? { reputation: pv.reputation } : (pv.contacts ?? []).find(c => c.seat === seat);
  if (!contact) return;
  dialogSeat = seat; relationsOpen = false;
  const win = $("dialogWindow");
  const box = Object.assign(document.createElement("div"), { className: "cw-box info dialog" });
  box.setAttribute("role", "dialog");
  const head = Object.assign(document.createElement("div"), { className: "cw-head" });
  const flag = Object.assign(document.createElement("span"), { className: "dlg-flag" });
  const f = CIVS[pv.civs?.[seat]]?.flag;
  if (f) flag.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${f}</svg>`;
  flag.style.setProperty("--civ", colorOf(seat));
  // rubriken: civilisationen och spelarens namn inom parentes (Gustafs önskemål 2026-12-11)
  const who = shown.data.game.players.find(x => x.seat === seat)?.name;
  const civ = civName(pv.civs?.[seat]);
  const h = Object.assign(document.createElement("h2"), { textContent: civ ? (who ? `${civ} (${who})` : civ) : playerLabel(seat) });
  const close = Object.assign(document.createElement("button"), { type: "button", className: "cw-close", textContent: "×" });
  close.setAttribute("aria-label", "Stäng");
  close.addEventListener("click", closeDialog);
  head.append(flag, h, close);
  const body = Object.assign(document.createElement("div"), { className: "cw-body" });
  // ryktet överst: rubrik och en ruta med titlarna i punktform, var och en med en infosymbol som säger varför (Gustafs önskemål 2026-12-25)
  const fame = Object.assign(document.createElement("div"), { className: "dlg-fame" });
  const titles = (contact.reputation ?? []).filter(id => REPUTATIONS[id]);
  const list = Object.assign(document.createElement("div"), { className: "dlg-famebox" });
  if (titles.length) {
    const ul = document.createElement("ul");
    ul.append(...titles.map(id => {
      const li = document.createElement("li"), dot = Object.assign(document.createElement("button"), { type: "button", className: "infodot", textContent: "i" });
      dot.setAttribute("aria-label", `Om ${REPUTATIONS[id]}`);
      dot.addEventListener("click", e => { e.stopPropagation(); toggleInfoPop(dot, REPUTATION_WHY[id]); });
      li.append(REPUTATIONS[id], " ", dot);
      return li;
    }));
    list.append(ul);
  } else list.append(Object.assign(document.createElement("span"), { className: "cw-muted", textContent: "Inget än" }));
  fame.append(Object.assign(document.createElement("div"), { className: "cw-sub", textContent: "Rykte" }), list);
  body.append(fame);
  const reveal = () => { box.append(head, body); win.replaceChildren(box); win.hidden = false; };
  if (mine) {   // den egna: också knappen till översikten, med alla linjer tända (Gustafs önskemål 2026-12-25)
    if (!pv.eliminated?.includes(seat)) {
      const row = Object.assign(document.createElement("div"), { className: "dlg-rel" });
      const all = Object.assign(document.createElement("button"), { type: "button", className: "dlg-all", textContent: "Se alla relationer" });
      all.addEventListener("click", () => openRelations(null));
      row.append(all);
      body.append(row);
    }
    return reveal();
  }
  // "Din relation:" med smiley och namn, och till höger en knapp till översikten över alla relationer (openRelations)
  // (Gustafs önskemål 2026-12-15; förut stod listan direkt i dialogen och bara när de hade mött fler)
  const rel = Object.assign(document.createElement("div"), { className: "dlg-rel" });
  const face = Object.assign(document.createElement("span"), { className: "dlg-mood" });
  face.innerHTML = moodFace(contact.relation);
  rel.append(Object.assign(document.createElement("span"), { className: "cw-muted", textContent: "Din relation:" }), face,
    RELATION_NAMES[contact.relation] ?? contact.relation);
  if (!contact.out) {
    const all = Object.assign(document.createElement("button"), { type: "button", className: "dlg-all", textContent: "Se alla relationer" });
    all.addEventListener("click", () => openRelations(seat));
    rel.append(all);
  }
  body.append(rel);
  // fri passage åt något håll (Gustafs önskemål 2026-12-11)
  const me = shown.data.seat;
  if (hasPassage(pv, me, seat)) body.append(Object.assign(document.createElement("p"), { className: "cw-muted", textContent: "Du har fri passage inom deras gräns." }));
  if (hasPassage(pv, seat, me)) body.append(Object.assign(document.createElement("p"), { className: "cw-muted", textContent: "De har fri passage inom din gräns." }));
  // valen beror på relationen (ingen chatt); bara på den egna turen
  const props = pv.proposals ?? [];
  const p = (text, cls = "cw-muted") => Object.assign(document.createElement("p"), { className: cls, textContent: text });
  // begäran från den andra besvaras i rutan som kommer när turen börjar, inte här (Gustafs önskemål 2026-12-12)
  // egen begäran som väntar på svar
  const waiting = new Set(props.filter(x => x.from === shown.data.seat && x.to === seat).map(x => x.choice));
  for (const c of waiting) {
    const third = props.find(x => x.from === shown.data.seat && x.to === seat && x.choice === c)?.third;
    body.append(p(`Väntar på svar: ${diplomacyChoice(c)?.name.toLowerCase() ?? c}${third != null ? ` mot ${playerLabel(third)}` : ""}.`));
  }
  // eget ensidigt val som gäller från nästa spelares tur (Gustafs beslut 2026-12-14)
  const pend = (pv.pendingDiplomacy ?? []).find(d => d.from === shown.data.seat && d.to === seat);
  if (pend) body.append(p(`${diplomacyChoice(pend.choice)?.name ?? pend.choice}: gäller från nästa spelares tur. Du ser den nya relationen när din nästa tur börjar.`));
  // utan egen Pakter syns varken allians eller gemensamt krig (Gustafs önskemål 2026-12-26)
  const noPacts = (contact.pactsMissing ?? []).includes(shown.data.seat);
  const choices = diplomacyChoices(contact.relation, pv, shown.data.seat, seat).filter(c => !waiting.has(c.id) && !(noPacts && (c.alliance || c.joint)));
  if (!choices.length) body.append(p("Inga val just nu."));
  else if (!myTurn()) body.append(p("Du kan välja något när det är din tur."));
  else {
    const row = buttonRow();
    row.classList.add("choices");   // en kolumn med lika stora knappar (Gustafs önskemål 2026-12-12)
    body.append(row);
    for (const c of choices) {
    const btn = Object.assign(document.createElement("button"), { type: "button", className: ["requestPeace", "makePeace", "compliment", "requestPassage", "requestAlliance"].includes(c.id) ? "primary peace" : c.joint ? "primary joint" : ["declareWar", "insult", "endAlliance", "revokePassage", "endFriendship"].includes(c.id) ? "primary war" : "primary", textContent: c.name });   // grön
    btn.addEventListener("click", () => {
      if (!actions) return;
      if (c.joint) { chooseJointEnemy(row, seat, contact.jointTargets ?? []); return; }
      closeDialog();
      // ensidigt val: en ruta om att det gäller först från nästa spelares tur (Gustafs beslut 2026-12-14)
      const delayed = diplomacyDelayed(c);
      Promise.resolve(actions.onDiplomacy(seat, c.id)).then(done => { if (done && delayed)
        showNotice(`${c.name}: gäller från nästa spelares tur.`, `Du ser den nya relationen med ${playerLabel(seat)} när din nästa tur börjar.`); });
    });
    // utan Pakter: varken allians eller gemensamt krig; gemensamt krig kräver också någon att förklara krig
    const lack = c.alliance || c.joint ? contact.pactsMissing ?? [] : [];
    const why = lack.length ? `Kräver att båda har teknologin Pakter. ${playerLabel(seat)} har inte forskat fram den än.`
      : c.joint && !contact.jointTargets?.length ? `Det finns ingen att förklara krig tillsammans. Ni måste båda ha mött den tredje spelaren, ingen av er får vara allierad med den och ${playerLabel(seat)} får inte redan vara i krig med den.` : "";
    if (why) { btn.disabled = true; row.append(withInfo(btn, why)); continue; }
    // allians som inte går: grå knapp som inte går att trycka på, och info-knappen säger varför (Gustafs önskemål 2026-12-11)
    const block = c.alliance ? contact.allianceBlock : null;
    if (block) {
      btn.disabled = true;
      const third = playerLabel(block.third);
      row.append(withInfo(btn, block.kind === "theirWar" ? `Allians går inte: ${playerLabel(seat)} är i krig med din allierade ${third}.`
        : `Allians går inte: du är i krig med ${third}, som är allierad med ${playerLabel(seat)}.`));
      continue;
    }
    row.append(withInfo(btn, c.joint ? `Du väljer vem. ${playerLabel(seat)} måste acceptera; då är ni båda i krig med den spelaren direkt.`
      : c.alliance ? `${playerLabel(seat)} måste acceptera; då blir ni allierade och får fri passage genom varandras gränser.`
      : c.revoke ? `${playerLabel(seat)} förlorar sin fria passage inom din gräns, och deras enheter där flyttas ${diplomacyDelayed(c) ? "från nästa spelares tur" : "direkt"} ut till närmaste ruta utanför${c.to ? ". Relationen blir " + (RELATION_NAMES[c.to] ?? c.to).toLowerCase() : ""}.`
      : c.passage ? `${playerLabel(seat)} måste acceptera; då kan du flytta dina enheter inom deras gräns utan att det blir krig${contact.relation === "neutral" ? ", och relationen blir vänlig" : ""}. De får inte samma rätt hos dig utan att själva begära det.`
      : c.ask ? `${playerLabel(seat)} måste acceptera; då blir relationen ${(RELATION_NAMES[c.to] ?? c.to).toLowerCase()}.`
      : `Relationen blir ${(RELATION_NAMES[c.to] ?? c.to).toLowerCase()}${diplomacyDelayed(c) ? " från nästa spelares tur" : ""}.`));
    }
  }
  reveal();
}
// Gemensamt krig: valen byts mot dem man kan förklara krig tillsammans med seat, och Tillbaka
function chooseJointEnemy(row, seat, targets) {
  const button = (text, cls, go) => { const b = Object.assign(document.createElement("button"), { type: "button", className: cls, textContent: text }); b.addEventListener("click", go);
    const act = Object.assign(document.createElement("span"), { className: "act" }); act.append(b); return act; };   // .act: samma storlek som valen
  row.replaceChildren(Object.assign(document.createElement("p"), { className: "cw-muted", textContent: `Vem vill du förklara krig tillsammans med ${playerLabel(seat)}?` }),
    ...targets.map(x => button(playerLabel(x), "primary war", () => { closeDialog(); actions?.onDiplomacy(seat, "requestWar", x); })),
    button("Tillbaka", "secondary", () => openDialog(seat)));
}
function closeDialog() { dialogSeat = null; relationsOpen = false; $("dialogWindow").hidden = true; }
// Översikten över alla relationer (Gustafs önskemål 2026-12-25), i samma fönster som dialogen: krysset, Esc och klick utanför går
// tillbaka till dialogen. Visar bara det spelaren vet: de man inte har mött är tomma platser, utslagna är nedtonade och utan linjer.
let relationsOpen = false;
const leaveDialog = () => {
  if (!relationsOpen) return closeDialog();
  openDialog(dialogSeat);
  if (relationsOpen) closeDialog();   // dialogen gick inte att öppna, t.ex. under en uppspelning
};
function openRelations(from) {
  const { game, seat: me, view: pv } = shown.data, n = pv.settings.players, met = new Map((pv.contacts ?? []).map(c => [c.seat, c]));
  const places = Array.from({ length: n }, (_, k) => (me + k) % n).map(seat => {
    if (seat !== me && !met.has(seat)) return { seat, empty: true };
    const player = game.players.find(p => p.seat === seat)?.name;
    return { seat, name: civName(pv.civs?.[seat]) || player || playerLabel(seat), player, flag: CIVS[pv.civs?.[seat]]?.flag, color: colorOf(seat), you: seat === me, out: !!met.get(seat)?.out };
  });
  const pairs = [];
  for (const c of met.values()) if (!c.out) {
    pairs.push({ a: me, b: c.seat, relation: c.relation });
    for (const o of c.others ?? []) if (o.relation && c.seat < o.seat) pairs.push({ a: c.seat, b: o.seat, relation: o.relation });
  }
  const box = Object.assign(document.createElement("div"), { className: "cw-box info dialog relations" });
  box.setAttribute("role", "dialog");
  const head = Object.assign(document.createElement("div"), { className: "cw-head" });
  const close = Object.assign(document.createElement("button"), { type: "button", className: "cw-close", textContent: "×" });
  close.setAttribute("aria-label", "Tillbaka");
  close.addEventListener("click", leaveDialog);
  head.append(Object.assign(document.createElement("h2"), { textContent: "Relationer" }), close);
  const key = Object.assign(document.createElement("div"), { className: "rr-key" });
  key.innerHTML = [...RELATIONS].reverse().map(r => `<span>${moodFace(r)}${RELATION_NAMES[r]}</span>`).join("");
  const body = Object.assign(document.createElement("div"), { className: "cw-body" });
  body.append(relationsRing({ places, pairs, focus: from, moodFace, moodColor: r => (MOODS[r] ?? MOODS.neutral)[0] }), key);
  box.append(head, body);
  relationsOpen = true;
  $("dialogWindow").replaceChildren(box);
}
// Knapparna Acceptera och Avböj för en begäran; done körs efter valet
function answerButtons(pr, done) {
  return [["Acceptera", true], ["Avböj", false]].map(([label, yes]) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: yes ? "primary" : "secondary", textContent: label });
    b.addEventListener("click", () => { done?.(); actions?.onRespond(pr.id, yes); });
    return b;
  });
}
// En ruta mitt på skärmen stängs av ett tryck utanför, men bara om trycket också började där. iPhone skickar ett eget klick strax
// efter dubbeltrycket som öppnade rutan, och det hamnade på bakgrunden och stängde den igen (rättat 2026-12-22)
let pressedOn = null;
addEventListener("pointerdown", e => { pressedOn = e.target; }, true);
function closeOnBackdrop(id, close) {
  const win = $(id);
  win.addEventListener("click", e => { if (e.target === win && pressedOn === win) close(); });
}

closeOnBackdrop("dialogWindow", leaveDialog);
addEventListener("keydown", e => { if (e.key === "Escape" && dialogSeat != null) leaveDialog(); });

// Smiley för relationen: färg och mun från glad (allierade) till arg (krig)
const MOODS = {
  allied: ["#2ecc40", "M7 13.5q5 5 10 0"],            // glad, klargrön
  friendly: ["#9fe08a", "M7.5 14.5q4.5 2.5 9 0"],     // lite glad, ljusgrön
  neutral: ["#f4d03f", "M7.5 15h9"],                  // rak mun, gul
  hostile: ["#e67312", "M7.5 16q4.5-2 9 0"],          // lite arg, mörkare orange (Gustafs beslut 2026-12-05)
  war: ["#e0412f", "M7 17.5q5-4.5 10 0"],             // arg, röd
};
function moodFace(relation) {
  const [color, mouth] = MOODS[relation] ?? MOODS.neutral;
  const brows = relation === "war" ? `<path d="M6.5 7.5l4 1.6M17.5 7.5l-4 1.6" stroke="#1d1a12" stroke-width="1.6" stroke-linecap="round"/>` : "";
  return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${color}" stroke="#1d1a12" stroke-width="1.4"/>
    <circle cx="8.6" cy="10" r="1.5" fill="#1d1a12"/><circle cx="15.4" cy="10" r="1.5" fill="#1d1a12"/>${brows}
    <path d="${mouth}" fill="none" stroke="#1d1a12" stroke-width="1.8" stroke-linecap="round"/></svg>`;
}

// Rutan "Väntar på": hur länge man väntat sedan det blev spelarens tur, och spelarens snitt per drag i spelet (Gustafs önskemål
// 2026-12-18). Snittet är samma som på civilisationens knapp; utan avslutade drag finns inget snitt än. Natten räknas inte i någon av dem, utom i LAN party. Räknas om var 20:e sekund.
function drawWaitTimes() {
  if (!shown || $("waiting").hidden) return;
  const { game } = shown.data, start = Date.parse(game.turnStartedAt ?? "");
  const t = game.players.find(p => p.seat === game.currentSeat)?.turnTime;
  const parts = [Number.isFinite(start) ? `Väntat ${shortTurnTime(turnSeconds(game.settings?.tempo, start, Date.now()) ?? 0)}` : null,
    t?.count ? `Snitt ${shortTurnTime(t.seconds)}` : "Inget snitt än"];
  $("waitTimes").textContent = parts.filter(Boolean).join(" · ");
}
setInterval(drawWaitTimes, 20000);

function drawHud() {
  const { game, seat, view: pv } = shown.data;

  // Turknappen: timglas på ens egen tur, annars en klocka och vem man väntar på
  $("turnBox").hidden = game.status !== "active" || !!replaying;
  $("watchBar").hidden = !shown.data.watching;
  if (shown.data.watching) $("watchText").textContent = `Karta: ${game.players.find(p => p.seat === seat)?.name ?? "AI"}`;
  $("endTurn").hidden = !myTurn();
  $("endTurn").classList.remove("busy");
  $("waiting").hidden = myTurn() || !!shown.data.watching;
  if (!myTurn()) {
    $("waitName").textContent = playerLabel(game.currentSeat);
    $("waiting").style.setProperty("--who", colorOf(game.currentSeat));
    drawWaitTimes();
  }
  $("replayBar").hidden = !replaying;
  drawContacts();
  // förra rundan kan spelas upp igen bara tills spelaren börjat flytta figurer (Gustafs beslut 2026-12-04)
  const started = shown.data.view.units.some(u => u.owner === shown.data.seat && (u.acted || movesLeft(u) < maxMoves(u)));
  $("replayAgain").hidden = !myTurn() || !!replaying || !shown.data.replay?.length || started;
  const unit = replaying ? null : pv.units.find(u => u.id === selectedId);
  const panel = $("unitPanel");
  // Forskningen: knappen uppe till vänster (lyser när man kan välja något), och fönstret
  const rwin = $("researchWindow");
  const perRound = researchPerRound(pv.cities, seat, speed(), pv.loose?.length);
  const research = pv.research ?? { tech: null, points: 0 };
  const canChoose = availableTechs(pv.techs ?? [], pv.rulesVersion ?? 1).length > 0;
  const rbtn = $("researchBtn");
  rbtn.hidden = game.status !== "active";
  rbtn.classList.toggle("alert", !research.tech && canChoose);   // rött utropstecken
  // forskar man på något: teknologins symbol, en ring med en bit per runda och rundorna kvar i siffra (Gustafs val 2026-12-26)
  const researching = research.tech && TECHS[research.tech];
  rbtn.classList.toggle("researching", !!researching);
  if (researching) {
    if (rbtn.dataset.tech !== research.tech) { $("researchIcon").innerHTML = TECHS[research.tech].icon ?? ""; rbtn.dataset.tech = research.tech; }
    // hela forskningen i rundor med dagens takt; utan takt (null) visas en tom ring utan siffra
    const left = researchTurnsLeft(research, research.tech, perRound);
    const total = left == null ? 1 : Math.max(left, Math.ceil((techCost(research.tech) || 1) / perRound));
    drawResearchRing(total, left == null ? 0 : total - left);
    $("researchLeft").textContent = left ?? "";
    rbtn.title = `Forskar på ${techName(research.tech).toLowerCase()}${left == null ? "" : ` – ${left} ${left === 1 ? "runda" : "rundor"} kvar`}`;
  } else {
    rbtn.dataset.tech = "";
    rbtn.title = "Forskning";
  }

  // Det som väntar på spelaren: rött utropstecken under timglaset, och trycket visar skälen
  const warnings = [];
  if (!research.tech && canChoose)
    warnings.push({ text: "Du forskar inte på någon teknologi", todo: true, open: () => { researchOpen = true; cityPanelId = null; } });
  for (const c of pv.cities.filter(c => c.owner === seat && !c.build))
    warnings.push({ text: `${c.name} producerar inget`, todo: true, open: () => { openCityProduction(c, true); } });
  for (const c of pv.cities.filter(c => c.owner === seat && c.expand > 0))
    warnings.push({ text: `${c.name} kan utöka sin gräns`, open: () => { startExpand(c); } });
  // brist på mat (Gustafs beslut 2026-12-06): består den krymper boningen
  for (const c of pv.cities.filter(c => c.owner === seat)) {
    const res = bonusResources({ map: pv.map, cities: pv.cities, units: pv.units, rulesVersion: pv.rulesVersion }, c, pv.techs ?? []);
    const { surplus } = cityFood(pv.map, c, speed(), res, enemyTiles(), pv.loose?.length, pv);
    // säg om förrådet räcker en tid (Gustafs önskemål 2026-12-10)
    const left = c.store != null ? Math.floor(c.store / -surplus) : 0;
    if (surplus < 0) warnings.push({ text: `${c.name} har brist på mat` + (left > 0 ? ` (förrådet räcker ${left === 1 ? "1 runda" : `${left} rundor`})` : ""), open: () => { openCityOverview(c); } });
  }
  shown.todo = warnings.filter(w => w.todo);   // för endTurnTodo
  const showAlert = game.status === "active" && myTurn() && !replaying && warnings.length > 0;
  if (!showAlert) alertOpen = false;
  $("turnAlert").hidden = !showAlert;
  $("turnAlert").setAttribute("aria-expanded", String(alertOpen));
  // guldknappen med frågetecken: syns när någon egen figur har rörelsepoäng kvar
  $("turnMoves").hidden = !(game.status === "active" && myTurn() && !replaying && unitsWithMoves().length > 0);
  // allt gjort den här rundan (inget som väntar och inga figurer med poäng kvar): lysande ring runt timglaset
  // (Gustafs önskemål 2026-12-09)
  $("endTurn").classList.toggle("ready", game.status === "active" && myTurn() && !replaying && !walking
    && warnings.length === 0 && unitsWithMoves().length === 0);
  const alertList = $("turnAlertList");
  alertList.hidden = !alertOpen;
  if (alertOpen) alertList.replaceChildren(...warnings.map(w => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: w.text });
    b.addEventListener("click", () => { alertOpen = false; w.open(); drawHud(); });
    return b;
  }));
  const trading = pv.cities.some(c => c.owner === seat);
  // Jordgloben: bara på kartor som går runt jorden
  const round = !!view.wrapWidth;
  $("globeBtn").hidden = game.status !== "active" || !!replaying || !round;
  if (globeOpen && round && !replaying) {
    openGlobe($("globeWindow"), { map: pv.map, visible: pv.visible, cities: pv.cities, units: globeUnits(pv), world: pv, colorOf, seat, trade: trading ? tradeOverview(pv, seat, pv.techs ?? []) : null, focus: view.controls.target, onPick: goFromGlobe, onCity: cityFromGlobe, onClose: closeGlobeWindow });
    view.setPaused(true);
  } else { closeGlobe(); view.setPaused(false); }
  if (researchOpen && !replaying) {
    renderResearchWindow(rwin, { research, techs: pv.techs ?? [], options: pv.researchOptions, perRound, bureaucracy: pv.loose?.length ? researchPerRound(pv.cities, seat, speed()) - perRound : 0, myTurn: myTurn(),
      // fönstret stängs direkt när man valt (Gustafs beslut 2026-12-03)
      // byter man en pågående forskning går hälften av poängen förlorade – fråga först (som för produktionen)
      onChoose: tech => {
        if (!actions) return;
        const go = () => { closeResearchWindow(); actions.onSetResearch(tech); };
        const cur = research?.tech;
        if (cur && cur !== (tech ?? null) && (research?.points ?? 0) > 0)
          showNotice(`Byta forskning?`, `Du har ${String(research.points).replace(".", ",")} forskning på ${TECHS[cur]?.name.toLowerCase() ?? cur}. `
            + `Byter du försvinner hälften, och ${String(keptAfterSwitch(research.points)).replace(".", ",")} ligger kvar till nästa gång du väljer den teknologin. Vill du fortsätta?`, null, null, go);
        else go();
      },
      rulesVersion: pv.rulesVersion,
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
  if (openCity) cityMin = null;
  drawCityMin();
  if (openCity) {
    panel.hidden = true;
    renderCityWindow(win, {
      city: openCity, map: pv.map, units: pv.units.filter(u => u.owner === seat), blocked: enemyTiles(), cities: pv.cities, harbors: pv.harbors, loose: pv.loose, links: pv.links, eras: pv.eras, civs: pv.civs,
      onTrade: (...trade) => { if (actions && !replaying && !walking) actions.onTrade(...trade); },
      onCapital: id => { if (actions && !replaying && !walking) actions.onSetCapital(id); }, speed: speed(), techs: pv.techs, rulesVersion: pv.rulesVersion, color: colorOf(seat), myTurn: myTurn(), tab: cityTab,
      renameForm: renamingId === openCity.id && myTurn() ? renameForm(openCity) : null,
      onTab: t => { cityTab = t; renamingId = null; drawHud(); },
      onClose: closeCityWindow,
      onBuild: type => {   // stängs direkt när man valt
        if (!actions) return;
        const c = openCity, go = () => { closeCityWindow(); actions.onSetBuild(c.id, type); };
        // en mur som ersätter en annan: fråga först (Gustafs beslut 2026-12-18); sedan som vanligt
        const old = replacedWall(c, type);
        if (old && c.build !== type) {
          const oldName = BUILDINGS[old].name.toLowerCase(), newName = BUILDINGS[type].name.toLowerCase();
          showNotice(`Ersätta ${oldName}en i ${c.name}?`, `När ${newName}en är klar rivs ${oldName}en. Vill du fortsätta?`, null, null, () => buildChosen(c, type, go));
          return;
        }
        buildChosen(c, type, go);
      },
      onRename: () => { renamingId = openCity.id; drawHud(); },
      onInfo: toggleInfoPop,
      // infosymbolen i Produktion: samma ruta som vid dubbelklick på enheten på kartan, och en likadan för byggnader (Gustafs önskemål 2026-12-23)
      onFacts: type => {
        hideInfoPop();
        const unit = UNIT_TYPES[type] ? { ...newUnit(0, seat, type, openCity.q, openCity.r), home: openCity.id } : null;
        infoFor = "facts:" + type;
        showInfoWindow((UNIT_TYPES[type] ?? BUILDINGS[type]).name, unit ? unitInfoLines(unit, pv) : buildingInfoLines(type, pv, seat), infoFor);
      },
      onRevoke: claim => { if (actions && !replaying && !walking) actions.onRevoke(openCity.id, claim); },
      // Se (Gustafs önskemål 2026-12-21): stäng fönstret och visa enheten eller rutan som håller resursen; där kan den återkallas
      onShow: showOnMap,
      // en enhet i fliken Enheter: visa den på kartan och minimera fönstret (Gustafs önskemål 2026-12-23)
      onUnit: unitId => { const id = openCity.id; if (showOnMap({ unitId })) { cityMin = { code: shown.code, id }; drawHud(); } },
      onMinimize: () => { cityMin = { code: shown.code, id: openCity.id }; closeCityWindow(); },
    });
    return;
  }
  win.hidden = true;
  $("infoWindow").hidden = true;   // visas igen nedan om den hör till det som är markerat
  if (expandingCity != null && !replaying) { expandPanel(panel); return; }
  if (shoringHarbor != null && !replaying && shorePanel(panel)) return;
  if (!unit && !replaying && selectedTile != null) { showTileInfo(panel, selectedTile); return; }
  if (!unit) { panel.hidden = true; return; }
  const title = document.createElement("b");
  // färdig utrustning står i namnet: "Krigare med flintyxa och häst" (Gustafs önskemål 2026-12-26)
  const worn = [["flintaxe", "flintyxa"], ["copper", "kopparvapen"], ["horse", "häst"]].filter(([g]) => unit.gear?.[g]?.ready).map(([, word]) => word);
  title.textContent = (unitName(unit) ?? unit.type) + (worn.length ? ` med ${[worn.slice(0, -1).join(", "), worn.at(-1)].filter(Boolean).join(" och ")}` : "");
  // Lilla inforutan visar bara typen (och knapparna); resten i den centrerade rutan vid dubbelklick
  // (Gustafs beslut 2026-12-03)
  const details = unitInfoLines(unit, pv);   // egenskaper och vad enheten kan göra (Gustafs önskemål 2026-12-23)
  const ut = UNIT_TYPES[unit.type];
  const deck = deckArcher(pv, unit);   // bågskytt på däck
  if (deck) details.push(Object.assign(document.createElement("span"), { textContent: `Bågskytten ombord skjuter: distans ${unitRangedStrength(deck, pv)} (räckvidd ${UNIT_TYPES[deck.type].range})` }));
  // sjöenheter: lastkapacitet (Gustafs önskemål 2026-12-17)
  if (ut?.naval) {
    const aboard = pv.units.filter(u => u.aboard === unit.id);
    details.push(Object.assign(document.createElement("span"), { textContent: `Last ${aboard.length} av ${ut.cargo ?? 0} landenhet${(ut.cargo ?? 0) === 1 ? "" : "er"}`
      + (aboard.length ? ` (${aboard.map(u => (unitName(u) ?? "enhet").toLowerCase()).join(", ")})` : "") }));
  }
  const landing = deckFighter(pv, unit);   // krigare eller spjutman på däck
  if (landing) details.push(Object.assign(document.createElement("span"), { textContent: `${theUnitCap(landing)} ombord anfaller land bredvid: styrka ${unitStrength(landing, pv)}, −${-DECK_ATTACK * 100} % från galär` }));
  if (pendingAttack?.unitId === unit.id && !replaying) showAttackWindow(unit); else if (!$("attackWindow").hidden) $("attackWindow").hidden = true;
  if (myTurn() && shown.attacks?.size) details.push(Object.assign(document.createElement("span"), { className: "hint", textContent: (usingMouse ? "Högerklicka" : "Tryck") + (isRanged(unit) ? " på en röd ruta för att skjuta – bågskytten tar ingen skada." : deck ? " på en röd ruta för att anfalla. Bågskytten skjuter utan att galären skadas; mot ett skepp eller en båt på rutan bredvid väljer du om galären eller bågskytten anfaller." : landing ? ` på en röd ruta för att anfalla. På land strider ${theUnit(landing)} och går i land om fienden faller.` : " på en röd ruta för att anfalla.") }));
  // Lilla rutan: typen och hemboningen (med en infosymbol) samt knapparna, varje knapp med sin egen
  // infosymbol (Gustafs beslut 2026-12-04). Förklaringar utan knapp hamnar i den stora rutan.
  hideInfoPop();
  panelHints.length = 0;
  const kids = [title];
  // rörelsepoängen kvar / enhetens egna, med extrasteget vid flod och väg som en till i täljaren: grönt = inget använt, gult = delvis
  // använda, rött = slut (Gustafs önskemål 2026-12-23)
  if (unit.owner === shown.data.seat) {
    const { left: now, max: all } = moveStatus(pv, unit), line = document.createElement("span"), num = document.createElement("b");
    line.className = "mpline " + (now <= 1e-6 ? "none" : movesLeft(unit) >= all - 1e-6 ? "full" : "part");
    num.textContent = `${moves(now)} / ${moves(all)}`;
    line.append("Rörelsepoäng: ", num);
    if (now > all) line.title = "Ett extra steg längs floden eller vägen är inräknat.";
    kids.push(line);
  }
  // vad enheten står på: "Står på fält med flod" (Gustafs önskemål 2026-12-23)
  const under = tileIndex(unit.q, unit.r), ground = pv.map.terrain[under];
  if (ground != null) kids.push(Object.assign(document.createElement("span"), { className: "standsline",
    textContent: `Står ${["forest", "desert"].includes(ground) ? "i" : "på"} ${terrainWithFeatures(under).toLowerCase()}` }));
  kids.push(...claimControls(unit));   // resursen den håller, med Återkalla, under raderna om enheten (Gustafs önskemål 2026-12-26; förut längst ned)
  const acts = canAct(pv, unit);   // poäng kvar eller extrasteget längs flod/väg (Gustafs önskemål 2026-12-15)
  if (isSettler(unit) && myTurn() && acts) kids.push(...foundCityControls(unit));
  if (isWorker(unit)) kids.push(...workerControls(unit));
  kids.push(...(onlyRests(unit) ? restControls(unit) : fortifyControls(unit)));
  // förskansad eller vilande: på samma rad som var enheten står, så att rutan blir lägre (Gustafs önskemål 2026-12-26)
  const status = kids.findIndex(k => k.classList?.contains("statusline")), stands = kids.find(k => k.classList?.contains("standsline"));
  if (status >= 0 && stands) stands.append(" · ", ...kids.splice(status, 1)[0].childNodes);
  if (fights(unit)) kids.push(...equipControls(unit));
  if (fights(unit)) kids.push(...pillageControls(unit));
  kids.push(...destroyControls(unit));
  kids.push(...transferControls(unit));
  if (myTurn() && unit.owner === seat && acts && !unitBusy(unit)) kids.push(skipButton(unit));
  if (myTurn() && unit.owner === seat) kids.push(disbandButton(unit));
  // hemboningen underst till vänster (Gustafs önskemål 2026-12-26; förut sist på namnraden)
  const home = pv.cities.find(c => c.id === (unit.work?.city ?? unit.home));
  if (home) {
    const row = document.createElement("span");
    row.className = "homeline";
    row.append(home.name, infoDot(isWorker(unit) ? "Resurser arbetaren utvinner går dit."
      : rulesAtLeast(pv, 112) ? "Enhetens hemboning: enheten räknas in i boningens högsta antal."
      : "Enhetens hemboning. Resurser som enheten tar i anspråk (flinta till en flintyxa, hästar till en häst) räknas från den."));
    kids.push(row);
  }
  details.push(...panelHints.map(t => Object.assign(document.createElement("span"), { className: "hint", textContent: t })));
  showInfoWindow(title.textContent, details, "unit:" + unit.id);
  panel.replaceChildren(...groupButtons(kids));
  panel.hidden = false;
}
// Resurser enheten håller (utrustning som flintyxa och häst, galärens trä), med Återkalla, som för träfästningar (Gustafs önskemål
// 2026-12-21)
function claimControls(unit) {
  const { view: pv, seat } = shown.data;
  if (unit.owner !== seat) return [];
  const rows = [];
  for (const [g, v] of Object.entries(unit.gear ?? {})) if (v?.city != null && EQUIPMENT[g]) rows.push({ kind: "gear", item: g, city: v.city, resource: EQUIPMENT[g].resource, what: EQUIPMENT[g].name, gone: "försvinner", v });
  if (unit.uses?.city != null) rows.push({ kind: "unit", city: unit.uses.city, resource: unit.uses.resource, what: unitName(unit) ?? "Enheten", gone: "försvinner", v: unit.uses });
  return rows.flatMap(c => {
    const home = pv.cities.find(x => x.id === c.city);
    if (!home) return [];
    const res = (resourceInfo(c.resource)?.name ?? c.resource).toLowerCase(), label = c.kind === "unit" ? theUnitCap(unit) : { flintaxe: "Flintyxan", horse: "Hästen", copper: "Kopparvapnen" }[c.item] ?? c.what;
    const row = document.createElement("div");
    row.className = "claimrow";
    if (c.v.revoked || c.v.lost != null) {
      row.textContent = `${label} håller 1 ${res} – ${c.v.revoked ? "återkallad" : "saknar resurs"}, ${c.gone} om ${c.v.lost} ${c.v.lost === 1 ? "runda" : "rundor"}.`;
      return [row];
    }
    row.append(Object.assign(document.createElement("span"), { textContent: `${label} håller 1 ${res}` }));
    if (myTurn()) {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "secondary mini", textContent: "Återkalla" });
      const why = `Resursen i ${home.name} blir ledig om 3 rundor; då ${c.gone} ${c.kind === "unit" ? theUnit(unit) : "utrustningen"}.`;
      b.title = why;
      b.addEventListener("click", () => {
        if (!actions || replaying || walking) return;
        b.disabled = true;
        actions.onRevoke(home.id, { kind: c.kind, unitId: unit.id, item: c.item });
      });
      row.append(withInfo(b, why));
    }
    return [row];
  });
}
// Knappar som kommer efter varandra hamnar på samma rad, så långt det får plats (Gustafs önskemål 2026-12-06)
function groupButtons(kids) {
  const out = [];
  let row = null;
  for (const k of kids) {
    const isButton = k.tagName === "BUTTON" || k.classList?.contains("act");
    if (!isButton) { row = null; out.push(k); continue; }
    if (!row) { row = Object.assign(document.createElement("div"), { className: "actrow" }); out.push(row); }
    row.append(k);
  }
  return out;
}

// Stå över (Gustafs önskemål 2026-12-12): alla förflyttningspoäng går åt, enheten gör inget mer den här turen
function skipButton(unit) {
  const btn = symBtn("over", "Stå över");
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.classList.add("busy");
    actions.onSkip(unit.id);
  });
  return withInfo(btn, "Enheten står kvar och gör inget mer den här turen; alla förflyttningspoäng går åt. Den läker som om den stått still.");
}
// Dödskalle som upplöser enheten, efter en fråga med Ja och Nej (Gustafs önskemål 2026-12-06)
function disbandButton(unit) {
  const name = unitName(unit) ?? "Enheten";
  const btn = symBtn('<i aria-hidden="true">💀</i>', `Upplös ${name.toLowerCase()}`, false, "Upplös", "gone");
  btn.classList.add("skull");
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    const lost = unit.work ? " Arbetet den håller på med går förlorat." : "";
    showNotice(`Upplösa ${name.toLowerCase()}?`, `Enheten försvinner för gott.${lost} Vill du verkligen upplösa den?`, null, null, () => {
      if (!actions || replaying || walking) return;
      btn.disabled = true;
      if (selectedId === unit.id) selectedId = null;
      actions.onDisband(unit.id);
    });
  });
  return withInfo(btn, "Enheten försvinner för gott. Du får frågan en gång till innan den upplöses.");
}
// Infosymbol: ett litet i som ger en liten ruta med förklaringen när man trycker på det
const panelHints = [];   // förklaringar som saknar knapp; visas i den stora rutan vid dubbelklick
let infoPopFor = null;
function hideInfoPop() { infoPopFor = null; $("infoPop").hidden = true; }
function toggleInfoPop(anchor, text) {
  const pop = $("infoPop");
  if (infoPopFor === anchor) { hideInfoPop(); return; }
  infoPopFor = anchor;
  if (text instanceof Node) pop.replaceChildren(text); else pop.textContent = text;   // text eller färdigt innehåll
  pop.hidden = false;
  const a = anchor.getBoundingClientRect(), w = Math.min(260, innerWidth - 16);
  pop.style.width = w + "px";
  const h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, a.right - w)) + "px";
  pop.style.top = Math.max(8, a.top - h - 8 > 8 ? a.top - h - 8 : a.bottom + 8) + "px";
}
function infoDot(text) {
  const b = Object.assign(document.createElement("button"), { type: "button", className: "infodot", textContent: "i" });
  b.setAttribute("aria-label", "Mer info");
  b.addEventListener("click", e => { e.stopPropagation(); toggleInfoPop(b, text); });
  return b;
}
// En knapp med infosymbolen uppe i högra hörnet. Har knappen en symbol i stället för text börjar rutan med vad den gör.
// Enhetens knappar har ett ord i stället för infosymbol: håll inne knappen för förklaringen, och en grå knapp säger varför den inte går (2026-12-26).
function withInfo(btn, text) {
  const wrap = document.createElement("span");
  wrap.className = "act";
  if (btn.classList.contains("sym")) {
    const body = document.createElement("div");
    body.append(Object.assign(document.createElement("b"), { className: "infotitle", textContent: btn.title }), text);
    text = body;
  }
  if (btn.classList.contains("sym")) { wrap.classList.add("symact"); wrap.append(btn); holdForInfo(wrap, btn, text); return wrap; }
  if (btn.classList.contains("mini")) { wrap.append(btn); holdForInfo(wrap, btn, text); return wrap; }   // liten knapp på en textrad: håll inne för förklaringen
  wrap.append(btn, infoDot(text));
  return wrap;
}
// En knapp med en symbol (actionicons.js) i enhetens ruta (Gustafs önskemål 2026-12-25); texten finns som title och för skärmläsare
function holdForInfo(wrap, btn, text) {
  let timer = null, held = false, from = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  btn.addEventListener("pointerdown", e => {
    held = false;
    from = [e.clientX, e.clientY];
    stop();
    timer = setTimeout(() => { held = true; if (infoPopFor !== btn) toggleInfoPop(btn, text); }, 420);
  });
  btn.addEventListener("pointermove", e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 12) stop(); });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) btn.addEventListener(type, stop);
  // klicket efter ett långt tryck gör inget, och en grå knapp visar bara förklaringen
  wrap.addEventListener("click", e => {
    const off = btn.classList.contains("off");
    if (!held && !off) return;
    e.stopPropagation();
    e.preventDefault();
    if (!held) toggleInfoPop(btn, text);
    held = false;
  }, true);
}
// short: ordet under symbolen (annars hela namnet). kind: sorts handling, färgen på kanten (ACTION_KINDS)
function symBtn(icon, label, disabled = false, short = label, kind = ACTION_KINDS[icon] ?? "work") {
  const btn = Object.assign(document.createElement("button"), { type: "button", className: `sym k-${kind}${disabled ? " off" : ""}`, title: label, innerHTML: ACTION_ICONS[icon] ?? icon });
  btn.append(Object.assign(document.createElement("small"), { textContent: short }));
  if (disabled) btn.setAttribute("aria-disabled", "true");
  btn.setAttribute("aria-label", label);
  return btn;
}
addEventListener("click", e => { if (infoPopFor && !$("infoPop").contains(e.target)) hideInfoPop(); });
addEventListener("keydown", e => { if (e.key === "Escape" && infoPopFor) hideInfoPop(); });

// Bekräfta ett anfall: vem som anfalls och ungefär vilken skada båda tar (fiendens hälsa syns
// inte, så uppskattningen räknar med att fienden är oskadd)
// Anfallsrutan (attackwindow.js): styrkeförhållandet och det sannolika utfallet, med Anfall och Avbryt
function showAttackWindow(unit) {
  const { view: pv } = shown.data;
  const { q, r } = pendingAttack;
  const world = { map: pv.map, units: pv.units, cities: pv.cities, forts: pv.map?.forts, rulesVersion: pv.rulesVersion, eras: pv.eras, civs: pv.civs };
  const wall = predictWall(world, unit, q, r);   // en mur som står tar anfallet
  // bågskytt på däck och ett mål på vattnet på rutan bredvid: spelaren väljer vem som anfaller (Gustafs beslut 2026-12-22)
  const deck = deckChoice(shown.world ?? world, unit, q, r);
  const shoot = !!deck?.shoot && (pendingAttack.shoot ?? !deck.melee);
  const prediction = predictAttack(world, unit, q, r, shoot);   // eras: +1 styrka från tidiga antiken
  for (const side of [prediction.attacker, prediction.defender, wall?.defender])   // "Boning vid flod" med ordet för ägarens era
    for (const b of side?.bonuses ?? []) b.name = placeText(b.name, side.unit?.owner ?? wall?.city.owner);
  const target = wall ? { building: wall.building, fort: wall.city.fort } : null;
  const enemy = prediction.military ?? (wall ? { owner: wall.city.owner } : prediction.civilians[0]);
  if (!enemy) { pendingAttack = null; $("attackWindow").hidden = true; return; }
  const onAttack = () => {
    const a = pendingAttack;
    pendingAttack = null;
    $("attackWindow").hidden = true;
    if (!a || !actions || replaying || walking) return;
    const go = () => {
      if (!actions || replaying || walking) return;
      const military = prediction.military;
      // vilka som står på rutan, för "Du förstörde …" efteråt (Gustafs önskemål 2026-12-13)
      const targets = wall && !military ? [] : [military, ...(prediction.civilians ?? [])].filter(Boolean).map(u => ({ id: u.id, type: u.type, owner: u.owner, home: u.home, kind: ownKind(u, shown.data.view) }));
      const own = !shoot && landerAt(shown.data.view, unit, a.q, a.r);   // enheten på däck strider: dess skada i beskedet
      shown.attackFrom = { unitId: own ? own.id : a.unitId, hp: unitHp(own || unit), enemy: military?.id ?? null, enemyType: military?.type, targets };
      lungeOwn(a.unitId, a.q, a.r, shoot);
      actions.onAttack(a.unitId, a.q, a.r, shoot);
    };
    // varna först om anfallet försämrar relationen (Gustafs beslut 2026-12-05)
    const risks = attackRelationRisks(shown.data.view, shown.data.seat, a.q, a.r, relationNow);
    if (risks.length) warnRelation(risks, go, () => { if (shown) drawHud(); }); else go();
  };
  // bara civila figurer på rutan (arbetare, bosättare): ingen anfallsruta, anfallet sker direkt
  // (varningen om relationen visas fortfarande; Gustafs beslut 2026-12-05)
  if (wall && !prediction.military) {   // bara muren: ingen försvarar den
    renderWallAttack($("attackWindow"), { wall, attackerName: unitName(wall.attacker.unit) ?? "Enhet", wallName: wallNameOf(target), wallThe: target.fort != null ? "fästningen" : "muren",
      cityName: wall.city.name ?? null, owner: playerLabel(wall.city.owner), myColor: colorOf(unit.owner), theirColor: colorOf(wall.city.owner), onAttack, onCancel: cancelAttack });
    return;
  }
  if (!prediction.military) { onAttack(); return; }
  const name = u => unitName(u) ?? "Enhet";
  const civs = prediction.civilians.map(u => name(u).toLowerCase()).join(" och ");
  renderAttackWindow($("attackWindow"), {
    prediction,
    attackerName: name(prediction.fighter),   // bågskytten på däck när den skjuter
    defenderName: prediction.military ? name(prediction.military) : civs[0].toUpperCase() + civs.slice(1),
    defenderOwner: playerLabel(enemy.owner),
    defenderThe: theUnit(prediction.military), civiliansThe: prediction.civilians.map(u => theUnit(u)).join(" och "),
    myColor: colorOf(unit.owner), theirColor: colorOf(enemy.owner),
    cityName: prediction.siege ? null : (c => (c && c.owner !== unit.owner ? c.name : null))(cityAt(q, r)) ?? (target?.fort != null && !prediction.siege ? "fästningen" : null),
    wall, wallName: wall ? wallNameOf(target) : null, wallThe: target?.fort != null ? "fästningen" : "muren",
    choices: deck?.melee && deck.shoot ? [["Galären anfaller", false], ["Bågskytten skjuter", true]].map(([label, value]) => ({ label, on: value === shoot,
      pick: () => { if (pendingAttack) { pendingAttack.shoot = value; showAttackWindow(unit); } } })) : null,
    onAttack,
    onCancel: cancelAttack,
  });
}
function cancelAttack() {
  pendingAttack = null;
  $("attackWindow").hidden = true;
  if (shown) drawHud();
}
closeOnBackdrop("attackWindow", cancelAttack);
addEventListener("keydown", e => { if (e.key === "Escape" && pendingAttack) cancelAttack(); });
// Förskansning: status och knapp för en egen figur som kan strida
function fortifyControls(unit) {
  const span = (text, cls = "") => Object.assign(document.createElement("span"), { textContent: text, className: cls });
  const pct = Math.round(FORTIFY_BONUS * 100);
  if (unit.fortify === "done") { panelHints.push(`Går eller anfaller ${theUnit(unit)} bryts förskansningen.`); return [span(`Förskansad +${pct} % försvar`, "statusline")]; }
  if (unit.fortify === "pending") { panelHints.push(`Förskansningen är klar när din nästa tur börjar. Anfalls ${theUnit(unit)} innan dess avbryts den.`); return [span("Förskansar sig", "statusline")]; }
  if (!myTurn() || fortifyProblem(unit, shown.data.view)) return [];   // extrasteget kvar räcker (canAct)
  const btn = symBtn("forskansa", "Förskansa");
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.classList.add("busy");
    actions.onFortify(unit.id);
  });
  const now = fortifiesAtOnce(shown.data.view, unit);   // på en egen boning
  return [withInfo(btn, now ? `+${pct} % i försvar. Tar ${theUnit(unit)}s tur; på boningen gäller förskansningen och skölden direkt.`
    : `+${pct} % i försvar. Tar ${theUnit(unit)}s tur; förskansningen och skölden kommer när din nästa tur börjar. Anfalls ${theUnit(unit)} innan dess avbryts förskansningen.`)];
}
// Vila: arbetare, bosättare och sjöenheter (Gustafs önskemål 2026-12-23); som förskansning men utan försvarsbonus
function restControls(unit) {
  if (unit.fortify) { panelHints.push(`Vilan bryts när ${theUnit(unit)} går eller gör något annat.`); return [Object.assign(document.createElement("span"), { className: "statusline", textContent: "Vilar" })]; }
  if (!myTurn() || fortifyProblem(unit, shown.data.view)) return [];
  const btn = symBtn("vila", "Vila");
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.classList.add("busy");
    actions.onFortify(unit.id);
  });
  return [withInfo(btn, `Tar ${theUnit(unit)}s tur. Enheten står kvar tills du ger den något annat att göra, och räknas inte bland dem som har förflyttning kvar.`
    + `${maxHp(unit) ? " Den läker som en förskansad enhet." : ""} Ger ingen försvarsbonus.`)];
}
// Förstöra en annan spelares förädling på rutan (Gustafs beslut 2026-12-05); varnar först om relationen blir sämre
function pillageControls(unit) {
  const { view: pv } = shown.data;
  // bränner: en hel runda (Gustafs önskemål 2026-12-07)
  const span = text => Object.assign(document.createElement("span"), { textContent: text });
  if (unit.raze) return [span(`${unit.raze.kind === "bridge" ? "Förstör bron" : unit.raze.kind === "fort" ? "Förstör träfästningen" : unit.raze.kind === "harbor" ? "Förstör hamnen" : "Förstör utvinningen"} – klart när din nästa tur börjar. Anfalls ${theUnit(unit)} innan dess avbryts det.`)];
  if (!myTurn() || pillageProblem(pv, unit)) return [];
  const res = pv.map.improvements?.[tileIndex(unit.q, unit.r)];
  const btn = symBtn("forstor", "Förstör utvinningen", false, "Förstör");
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    const go = () => {
      if (!actions || replaying || walking) return;
      btn.disabled = true;
      btn.classList.add("busy");
      actions.onPillage(unit.id);
    };
    const risks = pillageRelationRisks(pv, unit, relationNow);
    if (risks.length) warnRelation(risks, go); else go();
  });
  const pillageCity = improvementCity(pv, tileIndex(unit.q, unit.r)), pillageOwner = pv.cities.find(c => c.id === pillageCity)?.owner;
  return [withInfo(btn, `Utvinningen (${(resourceInfo(res)?.name ?? res ?? "").toLowerCase()}) försvinner och ${placeText("ägarens boning", pillageOwner)} förlorar resursen. `
    + `Tar en hel runda: ${theUnit(unit)} bränner med en fackla och utvinningen försvinner när din nästa tur börjar. Anfalls ${theUnit(unit)} innan dess avbryts det. `
    + "Inom ägarens gräns blir det krig, annars fientlighet (redan när du börjar).")];
}
// Utrustning (Gustafs beslut 2026-12-04): flintyxa och häst. Knapp per sak när spelaren har teknologin
// (grå med skälet i infosymbolen om det inte går); det figuren redan har står i den stora rutan.
function equipControls(unit) {
  const { view: pv } = shown.data;
  const techs = pv.techs ?? [];
  const world = { map: pv.map, units: pv.units, cities: pv.cities, links: pv.links, rulesVersion: pv.rulesVersion };
  const cityName = id => pv.cities.find(c => c.id === id)?.name ?? "boningen";
  const out = [];
  // enheten håller en resurs (galären: 1 trä); saknas den räknar den ned (Gustafs beslut 2026-12-16)
  if (unit.uses?.lost != null) {
    const from = pv.cities.find(c => c.id === unit.uses.city)?.name ?? "hemboningen";
    panelHints.push(`${from} har ${unit.uses.revoked ? "återkallat anspråket" : `inget ${(RESOURCES[unit.uses.resource]?.name ?? unit.uses.resource).toLowerCase()} till den`} – försvinner om ${unit.uses.lost} ${unit.uses.lost === 1 ? "runda" : "rundor"}.`);
  }
  for (const [g, e] of Object.entries(EQUIPMENT)) {
    if (!e.units.includes(unit.type)) continue;
    const have = unit.gear?.[g];
    const own = CIV_UNITS[ownUnitFor(unit, pv)];   // utrustningen gör den till civilisationens egen enhet
    const what = own?.gear === g ? `+${(e.strength ?? 0) + (own.strength ?? 0)} styrka som ${own.name.toLowerCase()}` : e.strength ? `+${e.strength} styrka` : `+${e.moves} förflyttning`;
    const resName = (RESOURCES[e.resource]?.name ?? e.resource).toLowerCase();
    if (have) {
      panelHints.push(have.lost != null
        ? `${e.name}: ${cityName(have.city)} har ${have.revoked ? "återkallat anspråket" : `ingen ${resName} till den`} – försvinner om ${have.lost} ${have.lost === 1 ? "runda" : "rundor"}.`
        : have.ready ? `${e.name}: ${what}.` : `${e.name}: klar när din nästa tur börjar.`);
      continue;
    }
    if (!myTurn() || !techs.includes(equipTech(g, unit.type))) continue;   // knappen syns först med teknologin
    if (!resourceVisible(e.resource, techs)) continue;   // resursen borta (flinta i tidiga antiken): ingen knapp (2026-12-17)
    const problem = equipProblem(world, unit, g, techs), from = resourceSource(world, unit, e.resource, techs).city;
    const btn = symBtn(equipIcon(g, unit.type), `Utrusta: ${e.name.toLowerCase()}`, !!problem, e.name.replace("vapen", "\u00advapen"), "up");
    btn.addEventListener("click", () => {
      if (!actions || replaying || walking || problem) return;
      btn.disabled = true;
      btn.classList.add("busy");
      actions.onEquip(unit.id, g);
    });
    out.push(withInfo(btn, (problem ? problem + " " : "") + `${e.name}: ${what}. Tar ${theUnit(unit)}s tur; klar när din nästa tur börjar. Tar 1 ${resName}${from ? ` från ${from.name}` : ""} så länge ${theUnit(unit)} har den.`));
  }
  return out;
}
// Förflyttning med tredjedelar (vägar): 1⅓ i stället för 1.3333
const moves = n => { const w = Math.floor(n + 1e-9), t = Math.round((n - w) * 3); return t === 0 ? String(w) : `${w || ""}${t === 1 ? "⅓" : "⅔"}`; };

// Vägbygge: knapp för arbetaren på sin ruta (när spelaren har Vägbygge)
function roadControls(unit) {
  const { view: pv } = shown.data;
  if (!(pv.techs ?? []).includes(ROAD_TECH)) return [];
  const world = { map: pv.map, cities: pv.cities, units: pv.units.filter(u => u.owner === unit.owner), links: pv.links, rulesVersion: pv.rulesVersion };   // enheterna: bron kräver ledig resurs
  const i = tileIndex(unit.q, unit.r), river = hasRiver(pv.map, i);
  if (["water", "coast", "lake"].includes(pv.map.terrain[i])) return [];   // på vatten finns sjövägen i stället
  const hidden = ["Rutan har redan en väg", "Rutan har redan en bro", ...Object.values(BRIDGE_KINDS).map(k => `Rutan har redan en ${k.name.toLowerCase()}`), "Boningen räknas redan som väg",
    "Arbetaren bygger redan här", "Stenbro finns inte i det här spelet", "En stenbro byggs över en flod", "Kräver Stenhuggning", "Bron är någon annans"];
  // på en flodruta: träbro och stenbro; annars väg. En bro av det andra slaget ersätts, med en fråga först
  // (Gustafs beslut 2026-12-18)
  const here = hasRoad(pv, i) && river ? BRIDGE_KINDS[bridgeKind((pv.map.bridges ?? {})[i])] : null;
  return (river ? ["wood", "stone"] : ["wood"]).flatMap(kind => {
    const problem = roadProblem(world, unit, pv.techs, kind);
    if (hidden.includes(problem)) return [];
    if (problem === BRIDGE_NEEDED) { if (kind === "wood") panelHints.push(`Vägen tar stopp vid floden. ${BRIDGE_NEEDED}.`); return []; }
    const info = BRIDGE_KINDS[kind], res = (resourceInfo(info.resource)?.name ?? info.resource).toLowerCase();
    const label = river ? `Bygg ${info.name.toLowerCase()}` : "Bygg väg";
    const btn = symBtn(river ? (kind === "stone" ? "stenbro" : "trabro") : "vag", label, !!problem, river ? (kind === "stone" ? "Stenbro" : "Träbro") : label);
    const go = () => { btn.disabled = true; btn.classList.add("busy"); actions.onBuildRoad(unit.id, kind); };
    btn.addEventListener("click", () => {
      if (!actions || replaying || walking) return;
      if (here) {
        const old = here.def.toLowerCase(), now = info.def.toLowerCase();
        showNotice(`Ersätta ${old}?`, `När ${now} är klar rivs ${old}. Vill du fortsätta?`, null, null, go);
      } else go();
    });
    return [withInfo(btn, problem ?? (river ? `Tar ${ROAD_ROUNDS} rundor och 1 ${res} från ${resourceSource(world, unit, info.resource, pv.techs).city?.name} (hålls av bron); arbetaren förbrukas. Bron räknas som väg, så vägen kan fortsätta på andra sidan.${here ? ` ${here.def} som står här rivs när den nya är klar.` : ""}`
      : `Tar ${ROAD_ROUNDS} rundor; längs vägen kostar ett steg som ett fält oavsett terräng, och ${theUnit(unit)} får ett steg till (som längs floden).`))];
  });
}
// Sjöväg: knapp för arbetaren på sjö och kustvatten, med Vägbygge (Gustafs beslut 2026-12-26)
function laneControls(unit) {
  const { view: pv } = shown.data, problem = laneProblem(pv, unit, pv.techs ?? []);
  if (problem) return [];   // går det inte beror det på rutan, teknologin eller poängen, och då finns inget att visa
  const btn = symBtn("sjovag", "Anlägg sjöväg", false, "Sjöväg");
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.classList.add("busy");
    actions.onBuildLane(unit.id);
  });
  return [withInfo(btn, `Tar ${ROAD_ROUNDS} rundor, och arbetaren står kvar. Sjövägar på rutor intill varandra hänger ihop, och ger förbindelse och handel mellan boningar och vägar vid stranden. De påverkar inte förflyttning.`)];
}
// Förstöra bron, fästningen eller hamnen som figuren står på (bara stridande figurer, allas; Gustafs beslut 2026-12-05, 2026-12-13 och
// 2026-12-16). Texterna per slag: knappen, vad som försvinner och slutet om relationen
const DESTROY_TEXTS = {
  bridge: () => ({ label: "Förstör bron", gone: "Bron försvinner och floden måste korsas som vanligt igen. ", it: "bron", owned: "Är bron" }),
  fort: here => {
    const name = FORT_KINDS[fortKind(here)].name, free = name === "Stenfästning" ? "stenen den höll blir ledig" : "trät den höll blir ledigt";
    return { label: `Förstör ${name.toLowerCase()}en`, gone: `${name}en och dess försvarsbonus försvinner, och ${free}. `, it: "den", owned: `Är ${name.toLowerCase()}en` };
  },
  harbor: () => ({ label: "Förstör hamnen", gone: "Hamnen försvinner. ", it: "den", owned: "Är hamnen" }),
};
function destroyControls(unit) {
  const { view: pv } = shown.data;
  if (!myTurn()) return [];
  return Object.keys(DESTROY_TEXTS).filter(kind => !destroyProblem({ map: pv.map, cities: pv.cities }, unit, kind)).map(kind => {
    const text = DESTROY_TEXTS[kind]((pv.map.forts ?? {})[tileIndex(unit.q, unit.r)]), btn = symBtn("forstor", text.label, false, "Förstör");
    btn.addEventListener("click", () => {
      if (!actions || replaying || walking) return;
      const go = () => { btn.disabled = true; btn.classList.add("busy"); actions.onDestroy(unit.id, kind); };
      const risks = razeRelationRisks(pv, unit, kind, relationNow);
      if (risks.length) warnRelation(risks, go); else go();
    });
    return withInfo(btn, `${text.gone}Tar en hel runda: ${text.it} försvinner när din nästa tur börjar. Anfalls ${theUnit(unit)} innan dess avbryts det. `
      + `${text.owned} någon annans blir relationen fientlig (redan när du börjar).`);
  });
}
// Träfästning (Gustafs beslut 2026-12-05) och stenfästning (2026-12-18): en knapp per slag för arbetaren,
// gråad med förklaring när det inte går. Står det en fästning av det andra slaget på rutan frågar en ruta först (den ersätts).
function fortControls(unit) {
  const { view: pv } = shown.data;
  const world = { map: pv.map, cities: pv.cities, units: pv.units, links: pv.links, rulesVersion: pv.rulesVersion };
  const here = (pv.map.forts ?? {})[tileIndex(unit.q, unit.r)];
  const hp = kind => { const w = fortWall({ map: { ...pv.map, forts: { 0: { owner: unit.owner, kind } } }, rulesVersion: pv.rulesVersion }, 0); return w ? wallMax(w) : null; };
  return ["wood", "stone"].flatMap(kind => {
    const info = FORT_KINDS[kind], name = info.name.toLowerCase();
    const problem = fortProblem(world, unit, pv.techs, kind);
    if (["Arbetaren bygger redan här", `Rutan har redan en ${name}`, "Inte på en boning", `Det går inte att bygga en ${name} här`,
      `${info.name} finns inte i det här spelet`, `Bara en arbetare kan bygga en ${name}`].includes(problem)
      || (info.requires && problem === `Kräver ${TECHS[info.requires]?.name ?? info.requires}`)) return [];
    const btn = symBtn(kind === "stone" ? "stenfast" : "trafast", `Bygg ${name}`, !!problem, info.name.replace("fästning", "\u00adfästning"));
    const go = () => { btn.disabled = true; btn.classList.add("busy"); actions.onBuildFort(unit.id, kind); };
    btn.addEventListener("click", () => {
      if (!actions || replaying || walking) return;
      if (here) {   // ersätter fästningen som står (Gustafs beslut 2026-12-18)
        const old = FORT_KINDS[fortKind(here)].name.toLowerCase();
        showNotice(`Ersätta ${old}en?`, `När ${name}en är klar rivs ${old}en. Vill du fortsätta?`, null, null, go);
      } else go();
    });
    const res = (resourceInfo(info.resource)?.name ?? info.resource).toLowerCase();
    return [withInfo(btn, problem ?? `Tar ${FORT_ROUNDS} rundor och 1 ${res} från ${resourceSource(world, unit, info.resource, pv.techs).city?.name}; arbetaren förbrukas. Ger +50 % i försvar${hp(kind) ? ` och har ${hp(kind)} i hälsa: så länge den står kommer ingen annan in` : ""}. `
      + `Vägar kan gå igenom fästningen.${here ? " Fästningen som står här rivs när den nya är klar." : ""}`)];
  });
}
// Reparera den egna fästningen arbetaren står på (Gustafs beslut 2026-12-25); arbetaren förbrukas inte
function repairControls(unit) {
  const { view: pv } = shown.data, i = tileIndex(unit.q, unit.r), wall = fortWall(pv, i);
  if (!wall || wall.owner !== unit.owner || wallHp(wall) >= wallMax(wall)) return [];
  const problem = repairProblem(pv, unit), n = repairRounds(wall);
  const btn = symBtn("reparera", "Reparera fästningen", !!problem, "Reparera");
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.classList.add("busy");
    actions.onRepairFort(unit.id);
  });
  return [withInfo(btn, problem ?? `Hälsa ${wallHp(wall)} av ${wallMax(wall)}. Tar ${n} ${n === 1 ? "runda" : "rundor"}; fästningen får hälsa varje runda. Arbetaren förbrukas inte. `
    + "Anfalls fästningen står arbetet still den rundan.")];
}
// Bygg hamn (Gustafs beslut 2026-12-16): arbetaren på kustvatten inom en egen gräns, med Segling
function harborControls(unit) {
  const { view: pv } = shown.data;
  const problem = harborProblem({ map: pv.map, cities: pv.cities, units: pv.units }, unit, pv.techs);
  if (["Bara en arbetare kan bygga en hamn", "En hamn byggs på kustvatten", "Arbetaren bygger redan här", "Rutan har redan en hamn", "Kräver Segling"].includes(problem)) return [];
  const btn = symBtn("hamn", "Bygg hamn", !!problem);
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.classList.add("busy");
    actions.onBuildHarbor(unit.id);
  });
  return [withInfo(btn, problem ?? `Tar ${HARBOR_ROUNDS} rundor; arbetaren förbrukas. Dina enheter går ut på vattnet och i land via hamnen utan att förlora förflyttning.`)];
}
// Knappar för att överlåta enheten till en annan egen boning (alla enheter)
function transferControls(unit) {
  const { view: pv } = shown.data;
  const out = [];
  // överlåta till en annan egen boning vars gräns enheten står inom (Gustafs beslut 2026-12-04; alla enheter och tar draget 2026-12-05)
  const targets = myTurn() ? transferTargets({ map: pv.map, cities: pv.cities, units: pv.units, rulesVersion: pv.rulesVersion }, unit) : [];
  if (!targets.length) return out;
  // en knapp, "Överlåt"; en fråga säger vilken boning det gäller, och låter spelaren välja om det finns flera (Gustafs önskemål 2026-12-26)
  const btn = symBtn("overlat", targets.length === 1 ? `Överlåt till ${targets[0].name}` : "Överlåt till en annan boning", false, "Överlåt");
  const give = c => {
    if (!actions || replaying || walking) return;
    btn.disabled = true;
    btn.classList.add("busy");
    actions.onTransfer(unit.id, c.id);
  };
  const cost = isWorker(unit) ? "Resurser den utvinner går sedan dit, även ett påbörjat arbete. Tar arbetarens drag den här turen." : "Tar enhetens drag den här turen.";
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    if (targets.length === 1) showNotice(`Överlåta ${theUnit(unit)} till ${targets[0].name}?`, cost, null, null, () => give(targets[0]));
    else showNotice(`Vilken boning ska ${theUnit(unit)} överlåtas till?`, cost, null, null, { choices: targets.map(c => [c.name, () => give(c)]) });
  });
  out.push(withInfo(btn, `${theUnitCap(unit)} hör sedan hemma i ${targets.length === 1 ? targets[0].name : "boningen du väljer"}. ${cost}`));
  return out;
}
function workerControls(unit) {
  const { view: pv } = shown.data;
  const out = [];
  // vad arbetaren gör och övriga förklaringar hamnar i den stora rutan (dubbelklick)
  if (unit.work) {
    const when = unit.work.left === 1 ? "klar när din nästa tur börjar" : `klar om ${unit.work.left} rundor`;
    const what = unit.work.road ? (hasRiver(pv.map, unit.work.tile) ? `Bygger ${BRIDGE_KINDS[bridgeKind(unit.work)].name.toLowerCase()}` : "Bygger väg")
      : unit.work.lane ? "Anlägger sjöväg"
      : unit.work.fort ? (unit.work.kind === "stone" ? "Bygger stenfästning" : "Bygger träfästning")
      : unit.work.repair ? "Reparerar fästningen"
      : unit.work.harbor ? "Bygger hamn"   // förut kraschade texten (ingen resurs) – rött fel 2026-12-17
      : `Utvinner ${(resourceInfo(unit.work.resource)?.name ?? unit.work.resource).toLowerCase()}`;
    panelHints.push(`${what}: ${when}`);
    panelHints.push(unit.work.road || unit.work.lane ? "Går arbetaren härifrån avbryts arbetet."
      : unit.work.fort ? "När fästningen är klar är arbetaren förbrukad. Går den härifrån avbryts arbetet och trät blir ledigt igen."
      : unit.work.repair ? "Arbetaren förbrukas inte. Går den härifrån avbryts arbetet, men det som lagats finns kvar."
      : unit.work.harbor ? "När hamnen är klar är arbetaren förbrukad. Går den härifrån avbryts arbetet."
      : "När utvinningen är klar är arbetaren förbrukad. Går den härifrån avbryts arbetet.");
    // medan arbetaren arbetar: inga andra knappar, bara vad den gör och Avbryt arbetet (Gustafs önskemål 2026-12-06)
    out.push(Object.assign(document.createElement("span"), { textContent: `${what} – ${when}.` }));
    if (myTurn()) {
      const btn = symBtn("avbryt", "Avbryt arbetet", false, "Avbryt");
      btn.addEventListener("click", () => {
        if (!actions || replaying || walking) return;
        showNotice("Avbryta arbetet?", `${what} (${when}). ${unit.work.repair ? "Det som lagats finns kvar." : "Avbryter du går arbetet förlorat."} Vill du avbryta?`, null, null, () => {
          if (!actions || replaying || walking) return;
          btn.disabled = true;
          actions.onCancelWork(unit.id);
        });
      });
      out.push(withInfo(btn, unit.work.road && hasRiver(pv.map, unit.work.tile) || unit.work.fort
        ? "Arbetet går förlorat och trät blir ledigt igen. Arbetaren kan sedan göra något annat." : unit.work.repair ? "Det som lagats finns kvar. Arbetaren kan sedan göra något annat." : "Arbetet går förlorat. Arbetaren kan sedan göra något annat."));
    }
    return out;
  }
  if (!myTurn() || !canAct(pv, unit)) return out;
  out.push(...roadControls(unit));
  out.push(...laneControls(unit));
  out.push(...repairControls(unit));
  out.push(...fortControls(unit));
  out.push(...harborControls(unit));
  const i = tileIndex(unit.q, unit.r);
  const res = resourcesOnTile(pv, i, pv.techs);
  if (!res.length) { panelHints.push("Ställ arbetaren på en ruta med en resurs för att utvinna den – även utanför gränserna, men inte inom en annan spelares."); return out; }
  const world = { map: pv.map, cities: pv.cities };
  for (const r of res) {
    const problem = improveProblem(world, unit, r, pv.techs);
    const btn = symBtn(improveIcon(r), `Utvinn ${(resourceInfo(r)?.name ?? r).toLowerCase()}`, !!problem);
    btn.addEventListener("click", () => {
      if (!actions || replaying || walking) return;
      btn.disabled = true;
      btn.classList.add("busy");
      actions.onImprove(unit.id, r);
    });
    out.push(withInfo(btn, problem ?? `Tar ${IMPROVE_ROUNDS} rundor; sedan är arbetaren förbrukad och boningen har ${amountText(r)} av resursen så länge resursen utvinns.`));
  }
  return out;
}

// Bosättaren: vad en boning här skulle samla, och knappen för att anlägga den
function foundCityControls(unit) {
  const { view: pv } = shown.data;
  const problem = foundCityProblem({ map: pv.map, units: pv.units, cities: pv.cities }, unit);
  const y = cityYields(pv.map, unit, speed(), null, null);
  const here = problem ?? `En boning här samlar ${y.food} mat och ${num(y.production)} produktion per runda` + (hasFreshWater(pv.map, tileIndex(unit.q, unit.r)) ? " · färskvatten" : "")
    // byråkratin
    + (pv.cities.some(c => c.owner === unit.owner) ? `. Tills den är sammanknuten med ditt säte med väg, flod eller hamnar får alla dina boningar −${BUREAUCRACY} mat, −${BUREAUCRACY_OUTPUT} produktion och −${BUREAUCRACY_OUTPUT} forskning.` : "");
  const btn = symBtn("boning", "Anlägg boning", !!problem);
  btn.addEventListener("click", () => {
    if (!actions || replaying || walking) return;
    const go = () => {
      if (!actions || replaying || walking) return;
      btn.disabled = true;
      btn.classList.add("busy");
      foundingAt = tileIndex(unit.q, unit.r);
      actions.onFoundCity(unit.id);
    };
    // en annan spelares förädling inom gränsen blir en fientlig handling: fråga först (Gustafs beslut 2026-12-06)
    const risks = foundRelationRisks(pv, unit, relationNow);
    if (risks.length) warnRelation(risks, go); else go();
  });
  return [withInfo(btn, here)];
}

// Vad boningen bygger, kort: "bygger Krigare, klar om 2 rundor"
function buildStatus(city) {
  if (!city.build) return "bygger inget";
  if (buildInfo(city.build)?.project) return `projekt: ${buildInfo(city.build).name.toLowerCase()}, pågår tills du byter`;
  const pv = shown.data.view;
  const n = buildTurnsLeft(pv.map, city, speed(), enemyTiles(), bonusResources({ map: pv.map, cities: pv.cities, units: pv.units, rulesVersion: pv.rulesVersion }, city, pv.techs ?? []), pv.loose?.length);
  const waitsFor = buildWaitsFor({ map: pv.map, units: pv.units, cities: pv.cities }, city, pv.techs ?? []);
  const when = waitsFor ? `väntar på 1 ${(resourceInfo(waitsFor)?.name ?? waitsFor).toLowerCase()}` : buildWaitsForRoom(pv, city) ? "väntar på plats" : n == null ? "ingen produktion" : n === 1 ? "klar när din nästa tur börjar" : `klar om ${n} rundor`;
  return `${REPAIRS[city.build]?.doing.toLowerCase() ?? `bygger ${(buildInfo(city.build)?.name ?? city.build).toLowerCase()}`}, ${when}`;
}

// Öppnar boningens fönster på fliken Översikt och flyttar kameran dit (matbristen i listan under timglaset)
function openCityOverview(c) {
  researchOpen = globeOpen = false; alertOpen = false; selectedId = null; selectedTile = tileIndex(c.q, c.r);
  cityPanelId = c.id; cityTab = "overview"; renamingId = null;
  const p = tilePos(c.q, c.r); view.panTo(p.x, p.z);
  drawSelection();
  drawHud();
}
// Öppnar boningens fönster på fliken Produktion (pan: flytta kameran dit, samma zoom)
function openCityProduction(c, pan = false) {
  researchOpen = globeOpen = false; alertOpen = false; selectedId = null; selectedTile = tileIndex(c.q, c.r);
  cityPanelId = c.id; cityTab = "production"; renamingId = null;
  if (pan) { const p = tilePos(c.q, c.r); view.panTo(p.x, p.z); }
  drawSelection();
  drawHud();
}

// Ringen runt forskningsknappen och produktionsknapparna: total bitar, varav de done första är avklarade rundor
function ringBits(total, done) {
  const step = 100 / total, gap = total > 1 ? Math.min(3, 35 / total) : 0;
  return Array.from({ length: total }, (_, i) => `<circle class="${i < done ? "fill" : "track"}" cx="24" cy="24" r="21" pathLength="100"`
    + ` stroke-dasharray="${step - gap} ${100 - step + gap}" stroke-dashoffset="${-(i * step + gap / 2)}"/>`).join("");
}
function drawResearchRing(total, done) {
  const ring = $("researchRing"), key = `${done}/${total}`;
  if (ring.dataset.key === key) return;
  ring.dataset.key = key;
  ring.innerHTML = ringBits(total, done);
}
// Boningens bygge i rundor med dagens produktion: { total, done, left }. left null: inget att räkna ned (projekt, ingen produktion, eller
// bygget väntar på en resurs eller plats)
function buildRounds(pv, c) {
  if (buildInfo(c.build)?.project) return { total: 1, done: 1, left: null };
  const resources = bonusResources({ map: pv.map, cities: pv.cities, units: pv.units, rulesVersion: pv.rulesVersion }, c, pv.techs ?? []);
  const n = buildTurnsLeft(pv.map, c, speed(), enemyTiles(), resources, pv.loose?.length);
  if (n == null) return { total: 1, done: 0, left: null };
  let total;
  if (REPAIRS[c.build]) { const part = wallHp(c) / wallMax(c); total = part < 1 ? Math.ceil(n / (1 - part)) : n; }
  else total = Math.ceil((buildCost(c.build) || 1) / cityYields(pv.map, c, speed(), resources, enemyTiles(), pv.loose?.length).production);
  total = Math.max(n, total || n);
  const waits = buildWaitsFor({ map: pv.map, units: pv.units, cities: pv.cities }, c, pv.techs ?? []) || buildWaitsForRoom(pv, c);
  return { total, done: total - n, left: waits ? null : n };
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
    // ringen: en bit per runda, och rundorna kvar i siffra, som forskningen (Gustafs önskemål 2026-12-26)
    const rounds = c.build ? buildRounds(pv, c) : null;
    b.innerHTML = `<svg class="ring" viewBox="0 0 48 48" aria-hidden="true">${rounds ? ringBits(rounds.total, rounds.done) : ""}</svg>`
      + `<span class="turnsleft" aria-hidden="true">${rounds?.left ?? ""}</span>`
      + `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${c.build ? buildIcon(c.build, pv.eras?.[c.owner]) : HAMMER_ICON}</svg>`
      + `<span class="alertdot" aria-hidden="true">!</span>`;
    b.title = c.build ? `${c.name} ${REPAIRS[c.build]?.doing.toLowerCase() ?? `bygger ${buildInfo(c.build).name.toLowerCase()}`} – ${buildStatus(c).split(", ")[1]}` : `${c.name} producerar inget`;
    b.setAttribute("aria-label", b.title);
    b.addEventListener("click", () => { if (!replaying && !walking) openCityProduction(c); });
    // till höger om namnskylten (Gustafs beslut 2026-12-03): skyltens mitt (som i makeCityPiece) och halva bredden
    const { x, z } = tilePos(c.q, c.r);
    const half = makeNamePlate(c.name, citySize(c), colorOf(c.owner), false, showsCapital(c)).scale.x / 2;
    shown.badges.push({ el: b, x, y: standY(c.q, c.r) + 0.1, z, half });
    els.push(b);
    // svält: ax med rött streck ovanför namnskylten (Gustafs önskemål 2026-12-10); öppnar boningens översikt
    if (starvingNow(pv, c)) {
      const m = document.createElement("button");
      m.type = "button";
      m.className = "hungermark";
      m.innerHTML = HUNGER_ICON;
      m.title = `${c.name} har brist på mat`;
      m.setAttribute("aria-label", m.title);
      m.addEventListener("click", () => { if (!replaying && !walking) openCityOverview(c); });
      shown.badges.push({ el: m, x, y: standY(c.q, c.r) + 0.1, z, half: 0, above: true });
      els.push(m);
    }
  }
  box.replaceChildren(...els);
}
// Svältmärket: boningen äter mer än den får, även när förrådet täcker bristen (Gustafs önskemål 2026-12-15; förut bara när
// förrådet inte räckte), eller den svälter redan
function starvingNow(pv, c) {
  const res = bonusResources({ map: pv.map, cities: pv.cities, units: pv.units, rulesVersion: pv.rulesVersion }, c, pv.techs ?? []);
  const { surplus } = cityFood(pv.map, c, speed(), res, enemyTiles(), pv.loose?.length, pv);
  return surplus < 0 || !!c.starving;
}
// mat (samma ax som ICONS.food i citywindow.js) med ett rött snedstreck över
const HUNGER_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><g color="#f3c24f"><path d="M12 22V8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
  <g fill="currentColor"><ellipse cx="12" cy="4.6" rx="2.1" ry="3.1"/>
  <ellipse cx="8.7" cy="9.4" rx="1.9" ry="3" transform="rotate(-38 8.7 9.4)"/><ellipse cx="15.3" cy="9.4" rx="1.9" ry="3" transform="rotate(38 15.3 9.4)"/>
  <ellipse cx="8.7" cy="14.6" rx="1.9" ry="3" transform="rotate(-38 8.7 14.6)"/><ellipse cx="15.3" cy="14.6" rx="1.9" ry="3" transform="rotate(38 15.3 14.6)"/></g></g>
  <path d="M4 20L20 4" stroke="#d8352b" stroke-width="3" stroke-linecap="round"/></svg>`;
const HAMMER_ICON = `<path d="M5 20.5l8.5-8.5" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
  <path d="M10.2 6.6l4.6-3.3 6.4 6.4-3.3 4.6-2.2-2.2-1.3 1.3-2.9-2.9 1.3-1.3z" fill="currentColor"/>`;
const badgeVec = new THREE.Vector3(), badgeEdge = new THREE.Vector3(), camRight = new THREE.Vector3(), camUp = new THREE.Vector3(), badgeTop = new THREE.Vector3();
const BADGE_GAP = 6, BADGE_R = 20;   // px mellan skylten och knappen, knappens radie
const HUNGER_LIFT = 36;   // px som svältmärket ligger ovanför skyltens mitt
// Knapparna följer namnskyltens storlek när man zoomar (Gustafs önskemål 2026-12-18): knappen är BADGE_PLATE gånger så hög som
// skylten. Måtten ovan gäller knappen i full storlek (40 px) och skalas likadant.
const PLATE_H = 0.3, BADGE_PLATE = 1.5;   // skyltens höjd i världen (makeNamePlate)
// Namnskylten ligger alltid nedanför boningen på skärmen, hur kameran än är vriden (Gustafs önskemål 2026-12-19): annars hamnade
// produktionsknappen mitt på boningen och skymde figurerna. plateDir = riktningen längs marken mot den som tittar.
const plateDir = new THREE.Vector3(0, 0, 1);
function placeNamePlates() {
  plateDir.setFromMatrixColumn(view.camera.matrixWorld, 1).negate().setY(0);   // kamerans nedåtriktning
  if (plateDir.lengthSq() < 1e-6) plateDir.set(0, 0, 1);
  plateDir.normalize();
  for (const root of plateRoots) {
    let top = root;
    while (top.parent) top = top.parent;
    // inte på kartan på ett tag: boningen har ritats om
    root.userData.away = top === view.scene ? 0 : (root.userData.away ?? 0) + 1;
    if (root.userData.away > 600) { plateRoots.delete(root); continue; }
    root.userData.plate.position.set(plateDir.x * PLATE_OUT, 0.1, plateDir.z * PLATE_OUT);
  }
}
function placeCityBadges() {
  if (!shown?.badges) return;
  const hide = !!replaying || $("gameView").hidden;
  $("cityBadges").hidden = hide;
  if (hide) return;
  const canvas = view.renderer.domElement, w = canvas.clientWidth, h = canvas.clientHeight;
  camRight.setFromMatrixColumn(view.camera.matrixWorld, 0);   // skylten är vänd mot kameran: dess bredd ligger längs kamerans högerled
  camUp.setFromMatrixColumn(view.camera.matrixWorld, 1);
  for (const b of shown.badges) {
    const p = nearX({ x: b.x, z: b.z }, view.controls.target.x);
    badgeVec.set(p.x + plateDir.x * PLATE_OUT, b.y, b.z + plateDir.z * PLATE_OUT);
    view.toScreen(badgeEdge.copy(badgeVec).addScaledVector(camRight, b.half));
    view.toScreen(badgeTop.copy(badgeVec).addScaledVector(camUp, PLATE_H));
    view.toScreen(badgeVec);
    const off = badgeVec.z > 1 || Math.abs(badgeVec.x) > 1.2 || Math.abs(badgeVec.y) > 1.2;
    b.el.style.display = off ? "none" : "";
    if (off) continue;
    const plate = Math.hypot((badgeTop.x - badgeVec.x) * w, (badgeTop.y - badgeVec.y) * h) / 2;   // skyltens höjd i px
    const k = plate * BADGE_PLATE / (2 * BADGE_R);
    // above: mitt över namnskylten (svältmärket), annars till höger om den
    const sx = b.above ? ((badgeVec.x + 1) / 2) * w : ((badgeEdge.x + 1) / 2) * w + (BADGE_GAP + BADGE_R) * k;
    const sy = ((1 - badgeEdge.y) / 2) * h - (b.above ? HUNGER_LIFT * k : 0);
    b.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(${k.toFixed(3)})`;
  }
}

// Avkastningsläget (Gustafs önskemål 2026-12-09): reglaget under kugghjulet visar på varje utforskad ruta hur mycket
// mat och produktion den ger en boning (tileYields: terrängen och floden) och resursen på rutan. Valet sparas i webbläsaren.
let yieldsOn = (() => { try { return localStorage.getItem("civalite-yields") === "1"; } catch { return false; } })();
const yieldMats = new Map();
// Samma symboler och färger som i boningens fönster (ICONS i citywindow.js, .ico.food/.ico.production), ritade
// i en 24×24-ruta: ax för mat och hammare för produktion
function drawFoodIcon(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24);
  ctx.strokeStyle = ctx.fillStyle = "#f3c24f";
  ctx.lineWidth = 2; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(12, 22); ctx.lineTo(12, 8); ctx.stroke();
  const grain = (cx, cy, rx, ry, deg) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, deg * Math.PI / 180, 0, Math.PI * 2); ctx.fill(); };
  grain(12, 4.6, 2.1, 3.1, 0);
  grain(8.7, 9.4, 1.9, 3, -38); grain(15.3, 9.4, 1.9, 3, 38);
  grain(8.7, 14.6, 1.9, 3, -38); grain(15.3, 14.6, 1.9, 3, 38);
  ctx.restore();
}
function drawProdIcon(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24);
  ctx.strokeStyle = ctx.fillStyle = "#e8894c";
  ctx.lineWidth = 3.2; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(5, 20.5); ctx.lineTo(13.5, 12); ctx.stroke();
  ctx.fill(new Path2D("M10.2 6.6l4.6-3.3 6.4 6.4-3.3 4.6-2.2-2.2-1.3 1.3-2.9-2.9 1.3-1.3z"));
  ctx.restore();
}
// Mat, produktion och resursen på rutan i samma mörka ruta (Gustafs önskemål 2026-12-14): resursen överst som en rund
// vit bricka med samma bild som i boningens fönster. Bilden (SVG) laddas en gång; texturen ritas om när den har laddats.
// Finns två resurser (t.ex. trä och vilt i en skog) står brickorna bredvid varandra (2026-12-19).
function yieldMaterial(food, prod, res = []) {
  const key = food + "-" + prod + "-" + res.join("+");
  if (yieldMats.has(key)) return yieldMats.get(key);
  const rows = [[drawFoodIcon, food], [drawProdIcon, prod]].filter(([, n]) => n > 0);
  const S = 30, pad = 6, resRow = res.length ? S + 4 : 0;
  const cols = Math.max(1, res.length, ...rows.map(([, n]) => n));
  const canvas = document.createElement("canvas");
  canvas.width = pad * 2 + cols * S;
  canvas.height = pad * 2 + rows.length * S + resRow;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(14, 22, 31, .72)";
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(0, 0, canvas.width, canvas.height, 12); else ctx.rect(0, 0, canvas.width, canvas.height);
  ctx.fill();
  rows.forEach(([draw, n], row) => {
    const x0 = (canvas.width - n * S) / 2;
    for (let k = 0; k < n; k++) draw(ctx, x0 + S * k + 3, pad + resRow + S * row + 3, S - 6);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  for (const [k, name] of res.entries()) {
    const cx = canvas.width / 2 + (k - (res.length - 1) / 2) * S, cy = pad + S / 2, rad = S / 2 - (res.length > 1 ? 1 : 0);
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
    const img = new Image();
    img.onload = () => { ctx.drawImage(img, cx - rad * 0.72, cy - rad * 0.72, rad * 1.44, rad * 1.44); tex.needsUpdate = true; };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(RESOURCE_ICONS[name].replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" '));
  }
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  mat.userData.aspect = canvas.width / canvas.height;
  mat.userData.rows = rows.length + (resRow ? 1 : 0);
  yieldMats.set(key, mat);
  return mat;
}
// Vit bricka med resursens symbol, som i avkastningsläget och boningens fönster, på rutor där den valda arbetaren kan utvinna den (drawSelection).
// Två resurser på rutan: två brickor bredvid varandra (Gustafs val 2026-12-23)
const EXTRACT_SIZE = 0.5, extractMats = new Map();
function extractMaterial(res) {
  const list = res.filter(r => RESOURCE_ICONS[r]), key = list.join("+");
  if (extractMats.has(key)) return extractMats.get(key);
  const S = 128, canvas = Object.assign(document.createElement("canvas"), { width: S * Math.max(1, list.length), height: S }), ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  for (const [k, name] of list.entries()) {
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(14, 22, 31, .8)"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(k * S + S / 2, S / 2, S / 2 - 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const img = new Image();
    img.onload = () => { ctx.drawImage(img, k * S + 24, 24, S - 48, S - 48); tex.needsUpdate = true; };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(RESOURCE_ICONS[name].replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '));
  }
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  mat.userData.aspect = canvas.width / S;
  extractMats.set(key, mat);
  return mat;
}
// en boplats ruta ger inget, utom maten av färskvatten (freshWaterFood)
const bareCenter = (pv, i) => pv.cities.some(c => gridOf(pv.map).index(c.q, c.r) === i);
const freshText = (pv, i) => { const n = freshWaterFood(pv.map, i); return n ? `en boning här får +${n} mat` : "bra för en boning"; };
function drawYields(pv) {
  if (shown?.yields) { view.scene.remove(shown.yields); shown.yields = null; }
  if (!yieldsOn || !pv || !shown?.terrain) return;
  const grid = gridOf(pv.map), group = new THREE.Group();
  pv.map.terrain.forEach((t, i) => {
    if (t == null) return;
    const { food, production } = bareCenter(pv, i) ? { food: freshWaterFood(pv.map, i), production: 0 } : tileYields(pv.map, i);
    // alla resurser spelaren känner till, även trä som följer av terrängen (Gustafs önskemål 2026-12-19)
    const res = resourcesOnTile(pv, i, pv.techs).filter(r => RESOURCE_ICONS[r]);
    if (!food && !production && !res.length) return;
    const mat = yieldMaterial(food, production, res), h = 0.3 * mat.userData.rows + 0.08;
    const { q, r } = grid.coord(i), { x, z } = grid.pos(q, r);
    const s = new THREE.Sprite(mat);
    s.scale.set(h * mat.userData.aspect, h, 1);
    s.position.set(x, shown.terrain.standAt(i) + 0.35 + (mat.userData.rows - 2) * 0.15, z);
    s.renderOrder = 6;
    group.add(s);
  });
  view.scene.add(group);
  shown.yields = group;
}
function syncYieldSwitch() {
  const sw = $("yieldSwitch");
  sw.setAttribute("aria-checked", yieldsOn ? "true" : "false");
  sw.title = yieldsOn ? "Dölj mat och produktion" : "Visa mat och produktion på rutorna";
}
// Helskärm (Gustafs önskemål 2026-12-13): knappen syns bara där webbläsaren tillåter det (dator, Android; inte iPhone)
{
  const fs = $("fullscreenBtn"), root = document.documentElement;
  const enter = root.requestFullscreen ?? root.webkitRequestFullscreen;
  const current = () => document.fullscreenElement ?? document.webkitFullscreenElement;
  const leave = () => (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document);
  if (enter && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled)) {
    fs.hidden = false;
    const sync = () => { fs.classList.toggle("on", !!current()); fs.setAttribute("aria-label", current() ? "Lämna helskärm" : "Helskärm"); fs.title = fs.getAttribute("aria-label"); };
    fs.addEventListener("click", () => { try { const r = current() ? leave() : enter.call(root); r?.catch?.(() => {}); } catch { /* nekad */ } });
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
  }
}
$("yieldSwitch").addEventListener("click", () => {
  yieldsOn = !yieldsOn;
  try { localStorage.setItem("civalite-yields", yieldsOn ? "1" : "0"); } catch { /* inget sparat */ }
  syncYieldSwitch();
  if (shown?.data) drawYields(shown.data.view);
});
syncYieldSwitch();

function closeResearchWindow() {
  researchOpen = globeOpen = false;
  drawHud();
}
$("researchBtn").addEventListener("click", () => {
  if (!shown || replaying) return;
  researchOpen = !researchOpen;
  if (researchOpen) { cityPanelId = null; renamingId = null; }
  drawHud();
});
closeOnBackdrop("researchWindow", closeResearchWindow);
// Jordgloben (Gustafs önskemål 2026-12-23): knappen nere till höger
function closeGlobeWindow() { globeOpen = false; drawHud(); }
// Enheterna man ser på kartan, till klotet: samma figurer med utrustning, men utan märken. model byggs först när klotet ritas
function globeUnits(pv) {
  const byTile = new Map();
  for (const u of pv.units) {
    if (u.aboard != null && pv.units.some(g => g.id === u.aboard)) continue;
    const k = tileIndex(u.q, u.r);
    byTile.set(k, [...(byTile.get(k) ?? []), u]);
  }
  return [...byTile.values()].flatMap(list => list.map((u, n) => ({
    id: u.id, q: u.q, r: u.r, place: list.length > 1 ? (n ? 1 : -1) : 0, key: `${u.id}:${u.q},${u.r}:${Object.keys(readyGear(u))}`,
    model: () => { const m = makeUnit(u.type, colorOf(u.owner), readyGear(u), civOf(u.owner), pv.eras?.[u.owner], u.id); if (onWater([u.q, u.r])) setAfloat(m, true); return m; },
  })));
}
// Ett tryck på klotet: stäng det och flytta kartan dit
// Trycker man på en egen enhet är den vald när man kommer fram, annars markeras ingenting. Det blir aldrig en order till den som var vald (Gustafs önskemål 2026-12-24)
function goFromGlobe({ q, r, unitId = null }) {
  const { seat, view: pv } = shown.data, u = pv.units.find(x => x.id === unitId && x.owner === seat), p = tilePos(q, r);
  selectedId = u?.id ?? null; selectedTile = null; pendingAttack = null;
  drawSelection();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { view.panTo(p.x, p.z); closeGlobeWindow(); return; }
  // klotet krymper ned till den lilla globen medan spelplanen glider till platsen (Gustafs önskemål 2026-12-24)
  const small = $("miniGlobe");
  small.style.visibility = "hidden";
  leaveGlobe({ small: () => small.getBoundingClientRect(), spot: mapSpot, done: () => { small.style.visibility = ""; } });
  view.travel(p.x, p.z);
  closeGlobeWindow();
}
// En boning i Handel & Resurser eller Styre: spelkartan flyttas dit och boningens fönster öppnas, på fliken Handel eller Översikt (där förbindelsen med sätet står)
function cityFromGlobe(id, mode) {
  const c = shown.data.view.cities.find(x => x.id === id);
  if (!c) return;
  // klicket som hör till samma tryck får inte träffa fönstret som öppnas under fingret
  const stop = e => { e.stopPropagation(); e.preventDefault(); };
  addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => removeEventListener("click", stop, true), 400);
  openCityProduction(c, true);
  cityTab = mode === "trade" ? "trade" : "overview";
  drawHud();
}
const mapSpot = () => ({ x: view.controls.target.x, z: view.controls.target.z, azimuth: view.getOrbit().azimuth });
// Når enhetens eller rutans ruta ända bort till jordgloben (mobilen) flyttas globen upp ovanför den, annars täcker den knapparna där
const unitBox = document.querySelector("#gameView .unitpanel");
const liftGlobe = () => {
  const r = unitBox.getBoundingClientRect(), blocks = r.height > 0 && r.right > innerWidth - 94;
  $("gameView").style.setProperty("--over-panel", blocks ? `${Math.round(innerHeight - r.top + 10)}px` : "0px");
};
new ResizeObserver(liftGlobe).observe(unitBox);
addEventListener("resize", liftGlobe);
$("globeBtn").addEventListener("click", () => {
  if (!shown || replaying) return;
  globeOpen = true; researchOpen = false; alertOpen = false; cityPanelId = null; renamingId = null;
  drawHud();
});
addEventListener("keydown", e => { if (e.key === "Escape" && globeOpen) closeGlobeWindow(); });
$("turnAlert").addEventListener("click", () => { if (!shown) return; alertOpen = !alertOpen; drawHud(); });
// Egna figurer med rörelsepoäng kvar, i fast ordning (samma som det gröna skenet)
// Avsluta runda (Gustafs önskemål 2026-12-12): inställningen "när allt som kan göras har gåtts igenom" (sparas i webbläsaren,
// gäller alla spel). Då leder timglaset först till det som återstår: forskning, en boning som inte producerar något, sedan
// figurer som kan flyttas (inte upptagna). Ger true om det fanns något; annars avslutas rundan som vanligt.
const END_TURN_KEY = "civalite.endTurnWhenDone";
// Förval: på, "När allt som kan göras har gåtts igenom" (Gustafs önskemål 2026-12-14); av sparas som "0"
export const endTurnWhenDone = () => { try { return localStorage.getItem(END_TURN_KEY) !== "0"; } catch { return true; } };
// Välvd eller platt karta (Gustafs beslut 2026-12-23), sparas i webbläsaren
const CURVED_KEY = "civalite.curvedMap";
const curvedMap = () => { try { return localStorage.getItem(CURVED_KEY) !== "0"; } catch { return true; } };
const setCurvedMap = on => { try { localStorage.setItem(CURVED_KEY, on ? "1" : "0"); } catch {} view?.setCurved(on); };
const setEndTurnWhenDone = on => { try { localStorage.setItem(END_TURN_KEY, on ? "1" : "0"); } catch {} };
export function endTurnTodo() {
  if (!shown || !endTurnWhenDone() || replaying || walking) return false;
  if (shown.todo?.length) { alertOpen = false; shown.todo[0].open(); drawHud(); return true; }
  const list = unitsWithMoves().filter(u => !unitBusy(u));
  if (!list.length) return false;
  const u = list[(list.findIndex(x => x.id === lastMovesId) + 1) % list.length];
  lastMovesId = u.id;
  selectedId = u.id; selectedTile = null; pendingAttack = null; cityPanelId = null; alertOpen = false; researchOpen = globeOpen = false; renamingId = null;
  const p = tilePos(u.q, u.r);
  view.panTo(p.x, p.z);
  drawSelection();
  drawHud();
  return true;
}
// Förskansade och vilande, och de som håller på att förskansa sig, räknas inte (Gustafs önskemål 2026-12-24)
// Inte heller arbetare mitt i ett arbete (Gustafs önskemål 2026-12-24)
const unitsWithMoves = () => !shown ? [] :
  shown.data.view.units.filter(u => u.owner === shown.data.seat && movesLeft(u) > 0 && u.aboard == null && !u.fortify && !u.work).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
// Trycket på guldknappen: välj nästa figur med rörelsepoäng kvar efter den senast visade och centrera
// kameran på den; efter den sista börjar det om (Gustafs önskemål 2026-12-06)
let lastMovesId = null;
$("turnMoves").addEventListener("click", () => {
  if (!shown || replaying || walking) return;
  const list = unitsWithMoves();
  if (!list.length) return;
  const i = list.findIndex(u => u.id === lastMovesId);
  const u = list[(i + 1) % list.length];
  lastMovesId = u.id;
  selectedId = u.id; selectedTile = null; pendingAttack = null; cityPanelId = null; alertOpen = false; researchOpen = globeOpen = false; renamingId = null;
  const p = tilePos(u.q, u.r);
  view.panTo(p.x, p.z);
  drawSelection();
  drawHud();
});
addEventListener("keydown", e => { if (e.key === "Escape" && researchOpen) closeResearchWindow(); });

// "Du förstörde krigare som tillhörde Kina (Test1), från Peking." (Gustafs önskemål 2026-12-13): vad, vems, och
// enhetens hemboning när den syns
function destroyedText(what, owner, from = null) {
  return `Du förstörde ${what.toLowerCase()} som tillhörde ${playerLabel(owner)}${from ? `, från ${from}` : ""}.`;
}
// Det egna figurer brände (bro, träfästning, utvinning) och som försvann när turen började: jämför förra vyn med den nya
function razedToast(prev, pv, seat) {
  const out = [];
  for (const u of prev.units.filter(u => u.owner === seat && u.raze)) {
    const i = u.raze.tile;
    if (u.raze.kind === "fort" && prev.map.forts?.[i] && !pv.map.forts?.[i] && prev.map.forts[i].owner !== seat) out.push(destroyedText(fortKind(prev.map.forts[i]) === "stone" ? "stenfästningen" : "träfästningen", prev.map.forts[i].owner));
    if (u.raze.kind === "bridge" && prev.map.roads?.[i] && !pv.map.roads?.[i] && prev.map.bridges?.[i]?.owner != null && prev.map.bridges[i].owner !== seat) out.push(destroyedText("bron", prev.map.bridges[i].owner));
    if (u.raze.kind === "improvement" && prev.map.improvements?.[i] && !pv.map.improvements?.[i]) {
      const owner = improvementOwner(prev, i);
      if (owner != null && owner !== seat) out.push(destroyedText(`utvinningen (${(resourceInfo(prev.map.improvements[i])?.name ?? "").toLowerCase()})`, owner));
    }
  }
  if (out.length) showToast(out.join(" "));
}
// Kort meddelande i några sekunder (t.ex. ny teknologi)
let toastTimer = null;
function showToast(text) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 6000);
}

// Flyttar kartan till en egen enhet eller en ruta och markerar den. Ger false om det inte går just nu
function showOnMap({ unitId = null, tile = null }) {
  if (replaying || walking) return false;
  const pv = shown.data.view, u = unitId != null ? pv.units.find(x => x.id === unitId) : null;
  const at = u ? { q: u.q, r: u.r } : tile != null ? gridOf(pv.map).coord(tile) : null;
  if (!at) return false;
  cityPanelId = null; renamingId = null; pendingAttack = null; alertOpen = false; researchOpen = globeOpen = false;
  selectedId = u && u.aboard == null ? u.id : u ? u.aboard : null;
  selectedTile = selectedId == null ? tileIndex(at.q, at.r) : null;
  const p = tilePos(at.q, at.r);
  view.panTo(p.x, p.z);
  drawSelection();
  drawHud();
  return true;
}
// Det minimerade fönstret: kvar på samma ställe, men bara översta raden med namnet, storleken, ett lysande plustecken och krysset. Kartan
// runt om går att använda. Plustecknet eller namnet öppnar det igen på samma flik.
function drawCityMin() {
  const bar = $("cityMin"), c = cityMin && cityMin.code === shown.code ? shown.data.view.cities.find(x => x.id === cityMin.id && x.owner === shown.data.seat) : null;
  if (cityMin && !c) cityMin = null;
  bar.hidden = !c || replaying;
  if (bar.hidden) return;
  const make = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
  const reopen = () => {
    if (replaying || walking) return;
    selectedId = null; selectedTile = tileIndex(c.q, c.r); pendingAttack = null; alertOpen = false; researchOpen = globeOpen = false; renamingId = null;
    cityPanelId = c.id;
    drawSelection();
    drawHud();
  };
  const box = make("div", "cw-box"), head = make("div", "cw-head"), title = make("div", "cw-title"), size = make("span", "cw-size", String(citySize(c)));
  const name = make("h2", "", c.name), open = make("button", "cw-close cw-min"), close = make("button", "cw-close", "×");
  name.addEventListener("click", reopen);
  title.append(name);
  size.style.background = colorOf(c.owner);
  open.type = close.type = "button";
  open.title = "Öppna igen";
  open.setAttribute("aria-label", `Öppna ${c.name} igen`);
  open.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>`;
  open.addEventListener("click", reopen);
  close.setAttribute("aria-label", "Stäng");
  close.addEventListener("click", () => { cityMin = null; drawCityMin(); });
  head.append(title, size, open, close);
  box.append(head);
  bar.replaceChildren(box);
}
function closeCityWindow() {
  cityPanelId = null;
  renamingId = null;
  // boningen avmarkeras, annars kommer lilla inforutan fram när fönstret stängs (Gustafs önskemål 2026-12-26)
  if (selectedTile != null) { const { q, r } = shown.grid.coord(selectedTile); if (cityAt(q, r)?.owner === shown.data.seat) { selectedTile = null; drawSelection(); } }
  drawHud();
}
// Esc eller ett tryck utanför fönstret stänger det
closeOnBackdrop("cityWindow", closeCityWindow);
// Samma efterklick kan träffa en rad i det nyss öppnade fönstret och byta flik: bara klick vars tryck började i fönstret räknas,
// så att dubbelklick på en boning alltid visar Översikt (Gustafs önskemål 2026-12-25). detail 0: tangentbordet
// Ett tryck räcker för att öppna fönstret: den som ändå trycker två gånger ska inte stänga det eller träffa en rad (2026-12-26)
$("cityWindow").addEventListener("click", e => { if (e.detail && (!$("cityWindow").contains(pressedOn) || performance.now() - cityOpenedAt < 450)) e.stopPropagation(); }, true);
addEventListener("keydown", e => { if (e.key === "Escape" && cityPanelId != null && !$("cityWindow").hidden && $("infoWindow").hidden) closeCityWindow();   // en faktaruta ovanpå stängs först
});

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

// Vem en spelare är: civilisationen med spelarnamnet inom parentes, "Rom (Kromfield)" – regeln i hela spelet
// (Gustafs önskemål 2026-12-13); utan civilisation bara namnet
function playerLabel(owner) {
  const { game, view: pv } = shown.data;
  const name = game.players.find(p => p.seat === owner)?.name ?? "Spelare " + (owner + 1);
  const civ = pv.civs?.[owner] ? civName(pv.civs[owner]) : "";
  return civ ? `${civ} (${name})` : name;
}

// Rutinfo: boningen på rutan, terräng, flod, vad rutan ger och vad det kostar att gå dit
// Terrängen en enhet står på: "Fält", "Fält med väg", "Fält med flod och träbro"
function terrainWithFeatures(i) {
  const { view: pv } = shown.data, river = hasRiver(pv.map, i), { q, r } = shown.grid.coord(i);
  const road = !cityAt(q, r) && hasRoad(pv, i) ? (river ? BRIDGE_KINDS[bridgeKind(pv.map.bridges?.[i])].name.replace(" & brygga", "").toLowerCase() : "väg") : lanesOf(pv)[i] ? "sjöväg" : null;
  const features = [river ? "flod" : null, road].filter(Boolean);
  return terrainInfo(pv.map.terrain[i]).name + (features.length ? ` med ${features.join(" och ")}` : "");
}
function showTileInfo(panel, i) {
  const { view: pv } = shown.data;
  const t = pv.map.terrain[i];
  if (t == null) { panel.hidden = true; showInfoWindow(null); return; }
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
      kids.push(line("Tryck på boningen för produktion och namn.", "hint"));
    } else {
      kids.push(line(`${placeText("Boning", city.owner)}, ${playerLabel(city.owner)} · storlek ${citySize(city)}`));
    }
  }
  // murens hälsa och styrka
  if (city && wallOf(city)) kids.push(line(`${WALL_INFO[wallOf(city)].name}: ${wallHp(city) ? `hälsa ${wallHp(city)} av ${wallMax(city)} · styrka ${wallStrength(pv, city)}` : "nedslagen"}`));
  // fästningens hälsa och styrka
  const fort = fortWall(pv, i);
  if (fort) kids.push(line(`${FORT_KINDS[fortKind(pv.map.forts[i])].name}${fort.owner === shown.data.seat ? "" : `, ${playerLabel(fort.owner)}`}: ${wallHp(fort) ? `hälsa ${wallHp(fort)} av ${wallMax(fort)} · styrka ${wallStrength(pv, fort)}` : "nedslagen"}`));
  // vilken bonings gräns rutan ligger inom (Gustafs önskemål 2026-12-13); syns inte boningen, bara vems gräns
  const borderCity = city ? null : pv.cities.find(c => cityTerritory(pv.map, c).includes(i));
  const borderOwner = city || borderCity ? null : borderOwners(pv).get(i);
  const gen = n => (/[sxz]$/i.test(n) ? n : n + "s");   // svensk genitiv: Paris, Londons
  // "Inom Londons gräns – Englands (Kromfield) territorium" (Gustafs önskemål 2026-12-15)
  const territory = owner => {
    const name = shown.data.game.players.find(p => p.seat === owner)?.name ?? "Spelare " + (owner + 1);
    const civ = shown.data.view.civs?.[owner] ? civName(shown.data.view.civs[owner]) : "";
    return civ ? `${gen(civ)} (${name}) territorium` : `${gen(name)} territorium`;
  };
  const inside = borderCity ? `Inom ${gen(borderCity.name)} gräns${borderCity.owner === shown.data.seat ? "" : ` – ${territory(borderCity.owner)}`}`
    : borderOwner != null ? (borderOwner === shown.data.seat ? "Inom din gräns" : `Inom ${territory(borderOwner)}`) : null;
  // resursen syns redan i rubriken, som är det enda som syns när rutan är hopfälld (Gustafs önskemål 2026-12-14)
  const titleRes = resourcesOnTile(pv, i, pv.techs).map(r => resourceInfo(r).name);
  // hamn på rutan: syns i rubriken och på en egen rad (Gustafs önskemål 2026-12-17)
  const harbor = pv.map.harbors?.[i]?.pick ? null : pv.map.harbors?.[i];   // inte förrän sidan är vald
  if (harbor) titleRes.unshift("Hamn");
  // lämningar: bara en upplysning, de har inga egenskaper (Gustafs önskemål 2026-12-19)
  const wreck = pv.map.wrecks?.[i];
  if (wreck?.fort && !pv.map.forts?.[i]) titleRes.push(wreck.fort === "stone" ? "Förstörd stenfästning" : "Nedbränd träfästning");
  if (wreck?.harbor != null && !pv.map.harbors?.[i]) titleRes.push("Förstörd hamn");
  // anlagd väg i rubriken: "Skog med väg · Vilt", över en flod "Fält med flod och bro" (Gustafs önskemål 2026-12-19)
  const bridgeName = BRIDGE_KINDS[bridgeKind(pv.map.bridges?.[i])].name.toLowerCase();
  const features = [river ? "flod" : null, !city && hasRoad(pv, i) ? (river ? bridgeName : "väg") : lanesOf(pv)[i] ? "sjöväg" : wreck?.bridge ? `förstörd ${BRIDGE_KINDS[wreck.bridge]?.name.toLowerCase() ?? "bro"}` : null].filter(Boolean);
  const title = Object.assign(document.createElement(city ? "span" : "b"),
    { textContent: terrainInfo(t).name + (features.length ? ` med ${features.join(" och ")}` : "") + (titleRes.length ? ` · ${titleRes.join(", ")}` : "") });
  kids.push(title);
  const y = tileYields(pv.map, i);
  kids.push(line(bareCenter(pv, i) ? (freshWaterFood(pv.map, i) ? `${freshWaterFood(pv.map, i)} mat av färskvatten` : "Rutan ger varken mat eller produktion") : `${y.food} mat · ${y.production} produktion`));
  if (inside) kids.push(line(inside));
  if (harbor) {
    const hCity = pv.cities.find(c => c.id === harbor.city);
    const hOwner = hCity?.owner ?? harbor.owner;
    kids.push(line(`Hamn${hCity ? ` åt ${hCity.name}` : ""}${hOwner != null && hOwner !== shown.data.seat ? `, ${playerLabel(hOwner)}` : ""}`));
    if (hOwner === shown.data.seat) kids.push(line("Galärer byggs här; i egen hamn tar det ingen förflyttning för galären att gå ombord eller landsätta.", "hint"));
  }
  // förädlad ruta: vilken boning den ger sin resurs till (som i reglerna), annars bara ägaren om boningen inte syns
  const improved = pv.map.improvements?.[i];
  const forCity = improved ? pv.cities.find(c => c.id === improvementCity(pv, i)) : null;
  const forOwner = improved && !forCity ? improvementOwner(pv, i) : null;
  // t.ex. "Utvinner 1 flinta åt Toledo" (Gustafs önskemål 2026-12-19); mängden finns
  const n = improved ? pv.map.amounts?.[i] : null;
  const what = improved === "horse" && n === 1 ? "häst" : (resourceInfo(improved)?.name ?? improved ?? "").toLowerCase();
  const extracted = improved ? `Utvinner ${n != null ? n + " " : ""}${what}`
    + (forCity ? ` åt ${forCity.name}` : forOwner != null ? ` åt ${playerLabel(forOwner)}` : "") : null;
  const res = resourcesOnTile(pv, i, pv.techs);
  if (res.length) {
    kids.push(line(`${res.length > 1 ? "Resurser" : "Resurs"}: ${res.map(r => resourceInfo(r).name).join(", ")}`));
    if (extracted) kids.push(line(extracted));
    if (!improved) kids.push(line(`En arbetare kan utvinna en resurs på rutan; då har boningen ${amountText()} av resursen.`, "hint"));
  }
  const cost = tileMoveCost(pv.map, i);
  kids.push(line(cost == null ? "Går inte att gå på" : `Rörelsekostnad ${cost}`));
  if (hasRoad(pv, i)) kids.push(line(river ? `${BRIDGE_KINDS[bridgeKind(pv.map.bridges?.[i])].name}: räknas som väg; längs vägen kostar ett steg som ett fält, plus ett steg till` : "Väg: längs vägen kostar ett steg som ett fält, plus ett steg till", "hint"));
  if (lanesOf(pv)[i]) kids.push(line("Sjöväg: ger förbindelse och handel mellan boningar och vägar vid stranden", "hint"));
  if (seaHurts(pv, i)) kids.push(line(`En galär som ligger här när turen avslutas förlorar ${DESERT_DAMAGE} i hälsa och läker inte. Vilar den inom egen gräns får den i stället tillbaka 1.`, "hint"));
  if (desertHurts(pv, i)) kids.push(line(`En enhet med hälsa som står här när turen avslutas förlorar ${DESERT_DAMAGE} i hälsa och läker inte. Förskansad inom egen gräns får den i stället tillbaka 1.`, "hint"));
  if (river) kids.push(line("Längs floden går det som på ett vanligt fält", "hint"));
  if (terrainInfo(t).freshWater) kids.push(line("Ger färskvatten åt rutorna runt omkring", "hint"));
  else if (river) kids.push(line(`Färskvatten (${freshText(pv, i)}) · floden ger +${Math.round((FEATURES.river.defense ?? 0) * 100)} % försvar`, "hint"));
  else if (cost != null && hasFreshWater(pv.map, i)) kids.push(line(`Färskvatten (${freshText(pv, i)})`, "hint"));
  // figurerna som syns på rutan (egna först); tryck på figuren själv för att välja den
  const { q, r } = shown.grid.coord(i);
  const here = pv.units.filter(u => u.q === q && u.r === r).sort((a, b) => (b.owner === shown.data.seat) - (a.owner === shown.data.seat));
  for (const u of here) {
    const whose = u.owner === shown.data.seat ? "din" : playerLabel(u.owner);
    kids.push(line(`${unitName(u) ?? "Enhet"}, ${whose}${isFortified(u) ? " – förskansad" : isResting(u) ? " – vilar" : ""}`, "hint"));
  }
  if (!pv.visible.includes(i)) kids.push(line("Utom synhåll just nu", "hint"));
  // lilla inforutan: bara vad det är (boningens namn eller terrängen); resten vid dubbelklick
  const name = city ? city.name : terrainInfo(t).name;
  showInfoWindow(name, kids.slice(1), "tile:" + i);
  // lilla rutan: terrängen med flod och resurs, t.ex. "Skog · Vilt" (Gustafs önskemål 2026-12-15)
  panel.replaceChildren(Object.assign(document.createElement("b"), { textContent: city ? name : title.textContent }));
  if (inside) panel.append(Object.assign(document.createElement("div"), { textContent: inside }));
  // egen bro eller träfästning som håller en resurs: återkalla den här (Gustafs önskemål 2026-12-13), som under Resurser
  for (const [kind, label0, gone] of [["fort", "Träfästningen", "rivs"], ["bridge", "Bron", "rivs"]]) {
    const label = kind === "fort" && fortKind(pv.map.forts?.[i]) === "stone" ? "Stenfästningen" : kind === "bridge" ? BRIDGE_KINDS[bridgeKind(pv.map.bridges?.[i])].def : label0;
    const held = (kind === "fort" ? pv.map.forts : pv.map.bridges)?.[i];
    const home = held?.city != null && held.owner === shown.data.seat ? pv.cities.find(c => c.id === held.city) : null;
    if (!home) continue;
    const stone = held.kind === "stone";   // stenbro och stenfästning håller sten, inte trä (rättat 2026-12-20)
    const row = document.createElement("div");
    row.className = "claimrow";
    if (held.revoked || held.lost != null) {
      row.textContent = `${label} håller 1 ${stone ? "sten" : "trä"} – ${held.revoked ? "återkallad" : "saknar resurs"}, ${gone} om ${held.lost} ${held.lost === 1 ? "runda" : "rundor"}.`;
    } else {
      row.append(Object.assign(document.createElement("span"), { textContent: `${label} håller 1 ${stone ? "sten" : "trä"}` }));
      if (myTurn()) {
        const b = Object.assign(document.createElement("button"), { type: "button", className: "secondary mini", textContent: "Återkalla" });
        b.title = `${stone ? "Stenen" : "Trät"} blir ledig${stone ? "" : "t"} om 3 rundor; då ${gone} ${label.toLowerCase()}.`;
        b.addEventListener("click", () => {
          if (!actions || replaying || walking) return;
          b.disabled = true;
          actions.onRevoke(home.id, { kind, tile: i });
        });
        row.append(withInfo(b, `${stone ? "Stenen" : "Trät"} i ${home.name} blir ledig${stone ? "" : "t"} om 3 rundor; då ${gone} ${label.toLowerCase()}.`));
      }
    }
    panel.append(row);
  }
  // förädlad ruta: att den utvinns och åt vilken boning (Gustafs önskemål 2026-12-10)
  if (extracted) panel.append(Object.assign(document.createElement("div"), { textContent: extracted }));
  panel.hidden = false;
}

// Hur mycket en utvinning ger: 1 eller 2 (syns först när rutan utvinns; mat-resurser alltid 1)
function amountText(r = null) { return !(r && resourceInfo(r)?.cityFood) ? "1 eller 2" : "1"; }

// Den centrerade inforutan (dubbelklick på en figur eller ruta): allt om det som är markerat.
// infoFor: "unit:id" eller "tile:index" som ska visas; showInfoWindow fyller rutan när det som
// visas i lilla inforutan stämmer med infoFor, annars stängs den.
let infoFor = null;
function showInfoWindow(title, lines, key) {
  const win = $("infoWindow");
  if (!title || infoFor !== key || replaying) { win.hidden = true; if (title && infoFor !== key) infoFor = null; return; }
  win.replaceChildren();
  const box = document.createElement("div");
  box.className = "cw-box info";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", title);
  const head = document.createElement("div");
  head.className = "cw-head";
  const h = Object.assign(document.createElement("h2"), { textContent: title });
  const close = Object.assign(document.createElement("button"), { type: "button", className: "cw-close", textContent: "×" });
  close.setAttribute("aria-label", "Stäng");
  close.addEventListener("click", closeInfoWindow);
  head.append(h, close);
  const body = document.createElement("div");
  body.className = "cw-body";
  body.append(...lines);
  box.append(head, body);
  win.append(box);
  win.hidden = false;
}
function closeInfoWindow() {
  infoFor = null;
  $("infoWindow").hidden = true;
}
closeOnBackdrop("infoWindow", closeInfoWindow);
addEventListener("keydown", e => { if (e.key === "Escape" && infoFor) closeInfoWindow(); });

// ---- Klick på kartan ----
// Med mus (dator): vänsterklick väljer figur och visar rutinfo, högerklick ger order (gå, anfalla).
// Högerdrag vrider fortfarande kameran; bara ett kort högerklick utan att dra räknas.
// Med finger: ett tryck gör både och, som förut.
let usingMouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
// Mobilens kamerareglage (index.html #camDials, syns bara på pekskärm): vrida spelplanen och vinkla
// kameran (Gustafs beslut 2026-12-03). Reglagen följer kameran när man inte drar i dem.
const DEG = 180 / Math.PI;
let dialActive = null;
function setupCamDials() {
  $("camDials").hidden = false;
  const turn = $("camTurn"), tilt = $("camTilt");
  for (const inp of [turn, tilt]) followFinger(inp);
  turn.addEventListener("input", () => view.setOrbit({ azimuth: Number(turn.value) / DEG }));
  tilt.addEventListener("input", () => {
    const o = view.getOrbit();   // 100 = mest uppifrån, 0 = lägst
    view.setOrbit({ polar: o.maxPolar - (Number(tilt.value) / 100) * (o.maxPolar - o.minPolar) });
  });
}
// Fingret följs här och inte av webbläsarens eget reglage: Safari på iPhone klarar inte säkert ett reglage som
// är vridet på högkant (Gustafs felrapport 2026-12-22). Hela ytan runt reglaget går att dra i.
function followFinger(inp) {
  const dial = inp.closest(".dial"), KNOB = 16;
  let id = null, grab = 0;
  const min = Number(inp.min), max = Number(inp.max);
  const track = () => { const r = inp.getBoundingClientRect(); return { bottom: r.bottom - KNOB / 2, len: r.height - KNOB }; };
  const knobY = () => { const t = track(); return t.bottom - t.len * (Number(inp.value) - min) / (max - min); };
  const move = y => {
    const t = track();
    inp.value = String(min + (max - min) * Math.min(1, Math.max(0, (t.bottom - (y - grab)) / t.len)));
    inp.dispatchEvent(new Event("input"));
  };
  dial.addEventListener("touchstart", e => e.preventDefault(), { passive: false });   // inget eget drag eller klick i Safari
  dial.addEventListener("pointerdown", e => {
    if (id !== null) return;
    e.preventDefault();
    id = e.pointerId; dialActive = inp;
    dial.setPointerCapture(id);
    grab = e.clientY - knobY();
    if (Math.abs(grab) > 24) { grab = 0; move(e.clientY); }   // tryck en bit från knoppen: den hoppar dit
  });
  dial.addEventListener("pointermove", e => { if (e.pointerId === id) move(e.clientY); });
  const end = e => { if (e.pointerId === id) { id = null; dialActive = null; } };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) dial.addEventListener(type, end);
}
function syncCamDials() {
  const o = view.getOrbit();
  // +180° och -180° är samma vinkel: kameran växlar lätt mellan dem (avrundning, dämpning), och då hoppade reglaget
  // mellan toppen och botten och flimrade (Gustafs önskemål 2026-12-07). Står reglaget vid en ände får det stå kvar.
  const turn = $("camTurn"), deg = Math.round(o.azimuth * DEG);
  if (dialActive !== turn && !(Math.abs(deg) >= 179 && Math.abs(Number(turn.value)) >= 179)) turn.value = String(deg);
  if (dialActive !== $("camTilt")) $("camTilt").value = String(Math.round(100 * (o.maxPolar - o.polar) / (o.maxPolar - o.minPolar)));
}

function setupPicking() {
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const canvas = view.renderer.domElement;
  let down = null, lastTap = null;
  // högerklick ger order: webbläsarens meny stängs av i hela spelvyn, även över knappar och namn som
  // ligger ovanpå kartan (inte i textfält, där man kan vilja klistra in)
  $("gameView").addEventListener("contextmenu", e => { if (!e.target.closest("input, textarea")) e.preventDefault(); });
  canvas.addEventListener("pointerdown", e => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button };
    const mouse = e.pointerType === "mouse";
    if (mouse !== usingMouse) { usingMouse = mouse; if (shown) drawHud(); }   // tipsen säger klicka eller tryck
  });
  canvas.addEventListener("pointerup", e => {
    if (!down) return;
    // högerklick, även från en musplatta: knapp 2 när man tryckte eller släppte, eller Ctrl+klick på Mac. En musplatta
    // trycks fastare och glider lite, så högerklick tål mer rörelse och tid än vänsterklick (Gustafs önskemål 2026-12-05)
    const right = down.button === 2 || e.button === 2 || (IS_MAC && e.ctrlKey && e.button === 0);
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), held = performance.now() - down.t;
    const mouse = e.pointerType === "mouse";
    // ett finger darrar mer än en mus: ett tryck tål mer rörelse (annars försvann ibland ett av två tryck, Gustafs önskemål 2026-12-07)
    if (right ? moved > 14 || held > 900 : e.button !== down.button || moved > (mouse ? 7 : 14) || held > 450) return;
    if (mouse && !right && e.button !== 0) return;
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, view.camera);
    view.aim(ray.ray);   // välvd karta
    // Runt jorden syns kartan även ett varv åt sidan: pröva klicket mot varje kopia och ta
    // det som ligger närmast kameran
    const origin = ray.ray.origin.clone();
    let unitHit = null, tileHit = null;
    for (const off of view.wrapWidth ? [0, view.wrapWidth, -view.wrapWidth] : [0]) {
      ray.ray.origin.set(origin.x + off, origin.y, origin.z);
      const u = shown.pieces ? ray.intersectObjects(shown.pieces.children, true)[0] : null;
      const t = ray.intersectObjects(shown.terrain.pickMeshes, false)[0];
      if (u && (!unitHit || u.distance < unitHit.distance)) unitHit = u;
      if (t && (!tileHit || t.distance < tileHit.distance)) tileHit = t;
    }
    let tile = tileHit ? shown.terrain.tileAt(tileHit) : null;
    // en träff på en enhet eller boning gäller rutan den står på; träffade man själva figuren
    // (inte marken runt den) väljs figuren, annars visas rutans info
    const hitIndex = unitHit?.object.userData.tileIndex;
    if (hitIndex != null) tile = { ...shown.grid.coord(hitIndex), index: hitIndex };
    let hitUnitId = unitHit?.object.userData.unitId ?? null;
    const plate = !!unitHit && unitHit.object.parent?.userData.plate === unitHit.object;   // boningens namnskylt
    if (right) return onOrder(tile);   // högerklick: order
    // två tryck i snabb följd på samma ruta, eller nästan samma ställe på skärmen (ett finger träffar lätt grannrutan,
    // och kartan kan ha glidit lite): dubbelklick på den första rutan. Med finger får trycken komma lite glesare.
    const now = performance.now();
    const near = lastTap && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < (mouse ? 10 : 28);
    const double = tile && lastTap && now - lastTap.t < (mouse ? 400 : 500) && (lastTap.tile?.index === tile.index || near);
    if (double && lastTap.tile) { tile = lastTap.tile; if (lastTap.hitUnitId != null) hitUnitId = lastTap.hitUnitId; }
    lastTap = double ? null : { tile, hitUnitId, t: now, x: e.clientX, y: e.clientY };
    if (double) onDoubleTile(tile, { orders: !mouse, hitUnitId }); else onTile(tile, { orders: !mouse, hitUnitId, plate });
  });
}

// Ett tryck på en egen bonings ruta (inte på en enhet där) eller på dess namnskylt öppnar boningens fönster (Gustafs önskemål 2026-12-26)
function openCityTile(tile, city) {
  selectedId = null;
  selectedTile = tile.index;
  pendingAttack = null;
  cityPanelId = city.id;
  cityOpenedAt = performance.now();
  cityTab = "overview";
  researchOpen = globeOpen = false;
  renamingId = null;
  drawSelection();
  drawHud();
}
// Dubbelklick: på en egen boning öppnas dess fönster, men på en enhet som står där (och på allt annat) den centrerade inforutan
function onDoubleTile(tile, opts) {
  if (!shown || replaying || walking) return;
  const city = cityAt(tile.q, tile.r);
  const onUnit = opts.hitUnitId != null && shown.data.view.units.some(u => u.id === opts.hitUnitId && u.owner === shown.data.seat);
  if (!city || city.owner !== shown.data.seat || onUnit) {
    // den centrerade inforutan om det som är markerat (figuren eller rutan)
    if (selectedId == null && selectedTile !== tile.index) onTile(tile, opts);
    infoFor = selectedId != null ? "unit:" + selectedId : selectedTile != null ? "tile:" + selectedTile : null;
    drawHud();
    return;
  }
  openCityTile(tile, city);
}

// Utöka gränsen: gå in i valläget för boningen (vita rutor), och välj eller avbryt
function startExpand(city) {
  expandingCity = city.id;
  selectedId = null; selectedTile = null; pendingAttack = null; cityPanelId = null; alertOpen = false; researchOpen = globeOpen = false;
  drawSelection();
  drawHud();
  const p = tilePos(city.q, city.r);
  view.lookAt(p.x, p.z, 9);
}
function stopExpand() {
  if (expandingCity == null) return;
  expandingCity = null;
  if (shown) { drawSelection(); drawHud(); }
}
// Ett klick i valläget: en vit ruta väljs; andra klick gör ingenting (man måste välja). Ger true
// om valläget är igång (klicket används då inte till annat).
function pickExpand(tile) {
  if (expandingCity == null && shoringHarbor != null) return pickShore(tile);
  if (expandingCity == null) return false;
  if (tile && shown.expandTiles?.has(tile.index) && actions) {
    const cityId = expandingCity;
    const go = () => {
      expandingCity = null;
      actions.onExpandBorder(cityId, tile.q, tile.r);
      drawSelection();
      drawHud();
    };
    // en annan spelares förädling på rutan blir en fientlig handling: fråga först (Gustafs beslut 2026-12-06); vid Nej väljer man en annan ruta
    const risks = expandRelationRisks(shown.data.view, shown.data.seat, tile.index, relationNow);
    if (risks.length) warnRelation(risks, go); else go();
    return true;
  }
  if (!shown.expandTiles?.size) { stopExpand(); return false; }   // ingen ruta att välja: valläget släpper
  return true;
}
// Hamnens sida: samma valläge, men rutorna är landrutorna intill hamnen inom den egna gränsen
function startShore(i) {
  shoringHarbor = i;
  selectedId = null; selectedTile = null; pendingAttack = null; cityPanelId = null; alertOpen = false; researchOpen = globeOpen = false;
  drawSelection();
  drawHud();
  const { q, r } = shown.grid.coord(i), p = tilePos(q, r);
  view.lookAt(p.x, p.z, 9);
}
function pickShore(tile) {
  if (shoringHarbor !== pendingHarbor()) { shoringHarbor = null; drawSelection(); drawHud(); return false; }   // inget att välja längre
  if (tile && shown.expandTiles?.has(tile.index) && actions) {
    const i = shoringHarbor;
    shoringHarbor = null;
    actions.onHarborShore(i, tile.q, tile.r);
    drawSelection();
    drawHud();
  }
  return true;
}
function shorePanel(panel) {
  if (shoringHarbor !== pendingHarbor()) { shoringHarbor = null; return false; }
  panel.replaceChildren(Object.assign(document.createElement("b"), { textContent: "Hamnen är klar" }),
    Object.assign(document.createElement("span"), { textContent: "Välj en av de vita rutorna. Bryggan går ut därifrån, och det är där enheter går i land och ombord." }));
  panel.hidden = false;
  return true;
}
// Panelen i valläget: vad spelaren ska göra
function expandPanel(panel) {
  const { view: pv } = shown.data;
  const city = pv.cities.find(c => c.id === expandingCity);
  if (!city || !(city.expand > 0) || !myTurn()) { expandingCity = null; panel.hidden = true; return; }
  const span = (text, cls = "") => Object.assign(document.createElement("span"), { textContent: text, className: cls });
  const kids = [Object.assign(document.createElement("b"), { textContent: `${city.name} har vuxit` }),
    span(`Välj en av de vita rutorna intill gränsen. Rutans mat och produktion går sedan till ${city.name}.`)];
  if (city.expand > 1) kids.push(span(`${city.name} kan utöka gränsen med ${city.expand} rutor.`, "hint"));
  if (!shown.expandTiles?.size) {
    kids.push(span("Det finns ingen ledig ruta intill gränsen just nu.", "hint"));
    const close = Object.assign(document.createElement("button"), { type: "button", className: "secondary", textContent: "Stäng" });
    close.addEventListener("click", stopExpand);
    kids.push(close);
  }
  panel.replaceChildren(...kids);
  panel.hidden = false;
}
addEventListener("keydown", e => { if (e.key === "Escape" && expandingCity != null && !shown?.expandTiles?.size) stopExpand(); });

// Order till den valda figuren på rutan: anfalla (röd ruta) eller gå dit (markerad ruta).
// Ger true om det blev en order.
const IS_MAC = /Mac/i.test(navigator.platform || navigator.userAgent);
function giveOrder(tile) {
  if (!tile || !selectedId || !actions) return false;
  // Röd ruta: fråga om anfall (bekräftas i panelen)
  if (shown.attacks?.has(tile.index)) {
    pendingAttack = { unitId: selectedId, q: tile.q, r: tile.r };
    drawHud();
    return true;
  }
  // Markerad ruta: gå dit
  const target = shown.reach.get(tile.index);
  if (!target) return false;
  const unitId = selectedId;
  const go = () => {
    if (!actions || replaying || walking) return;
    if (target.capture) { askCapture(unitId, target); return; }
    pendingAttack = null;
    shown.reach = new Map();
    walkOwn(unitId, target.path);
    actions.onMove(unitId, target.q, target.r);
  };
  // in i en annan spelares gräns: varna först om relationen blir sämre (Gustafs beslut 2026-12-05)
  const risks = moveRelationRisks(shown.data.view, shown.data.seat, target.path, relationNow);
  const relationThenGo = () => { if (risks.length) warnRelation(risks, go); else go(); };
  // en arbetare som arbetar (även den som byter plats) avbryter arbetet om den går: fråga först (Gustafs önskemål 2026-12-06)
  const units = shown.data.view.units;
  const busy = [units.find(u => u.id === unitId), target.swap ? units.find(u => u.id === target.swap.id) : null].filter(u => u?.work);
  if (busy.length) {
    const what = u => u.work.fort ? (u.work.kind === "stone" ? "bygger en stenfästning" : "bygger en träfästning") : u.work.repair ? "reparerar fästningen" : u.work.harbor ? "bygger en hamn" : u.work.road ? (hasRiver(shown.data.view.map, u.work.tile) ? `bygger en ${BRIDGE_KINDS[bridgeKind(u.work)].name.toLowerCase()}` : "bygger en väg") : u.work.lane ? "anlägger en sjöväg"
      : `utvinner ${(resourceInfo(u.work.resource)?.name ?? u.work.resource ?? "").toLowerCase()}`;
    const left = u => u.work.left === 1 ? "1 runda kvar" : `${u.work.left} rundor kvar`;
    const lines = busy.map(u => `${unitName(u) ?? "Arbetaren"} ${what(u)} (${left(u)}).`).join(" ");
    showNotice("Avbryta arbetet?", `${lines} Går den härifrån avbryts arbetet${busy.every(u => u.work.repair) ? "; det som lagats finns kvar" : " och det som gjorts går förlorat"}. Vill du ändå flytta?`, null, null, relationThenGo);
  } else relationThenGo();
  return true;
}
// Knappar bredvid varandra, lika breda (valrutorna mitt på skärmen; Gustafs beslut 2026-12-05)
function buttonRow(...buttons) {
  const row = Object.assign(document.createElement("div"), { className: "cw-btnrow" });
  row.append(...buttons);
  return row;
}
// Relationen till en annan spelare just nu (Neutral om man inte träffats)
// rutor där en fiende i krig står (de ger inte boningarna mat eller produktion; enemyOccupied i cities.js)
const enemyTiles = () => enemyOccupied({ map: shown.data.view.map, units: shown.data.view.units, relationTo: relationNow }, shown.data.seat);
const relationNow = other => (shown.data.view.contacts ?? []).find(c => c.seat === other)?.relation ?? "neutral";
// Varningsruta före ett drag som försämrar relationen (Gustafs beslut 2026-12-05): "Varning – detta kommer
// innebära" och Fientlighet eller Krig (med vem), med Ja (fortsätt) och Nej (avbryt).
const RISK_NAMES = { war: "Krig", hostile: "Fientlighet" };
function warnRelation(risks, onYes, onNo = () => {}) {
  const win = $("expandNotice");
  const box = Object.assign(document.createElement("div"), { className: "cw-box info" });
  box.setAttribute("role", "alertdialog");
  const body = Object.assign(document.createElement("div"), { className: "cw-body" });
  // löptext (Gustafs önskemål 2026-12-12): "Varning – detta kommer innebära krig med Kina."
  const parts = risks.map(({ other, to }) =>
    `${(RISK_NAMES[to] ?? to).toLowerCase()} med ${civName(shown.data.view.civs?.[other]) || playerLabel(other)}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} och ${parts.at(-1)}` : parts[0];
  const text = Object.assign(document.createElement("p"), { textContent: `Varning – detta kommer innebära ${list}.` });
  text.style.margin = "0";
  const btn = (label, cls, fn) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: cls, textContent: label });
    b.addEventListener("click", () => { closeOverlay(); fn(); });
    return b;
  };
  const no = btn("Nej", "secondary", onNo);
  body.append(text, buttonRow(btn("Ja", "primary", onYes), no));
  box.append(body);
  win.replaceChildren(box);
  win.hidden = false;
  no.focus();
}
// In i en annan spelares boning: välj att ta över eller rasera den (Gustafs beslut 2026-12-04)
function askCapture(unitId, target) {
  const city = cityAt(target.q, target.r);
  const win = $("expandNotice");
  const box = Object.assign(document.createElement("div"), { className: "cw-box info" });
  box.setAttribute("role", "alertdialog");
  const body = Object.assign(document.createElement("div"), { className: "cw-body" });
  const text = Object.assign(document.createElement("p"), { textContent: `Gå in i ${city?.name ?? placeText("boningen", city?.owner)}?` });
  text.style.margin = "0";
  text.append(document.createElement("br"), placeText("Ta över: boningen blir din. Rasera: bara ruiner återstår.", city?.owner));
  const btn = (label, cls, fn) => { const b = Object.assign(document.createElement("button"), { type: "button", className: cls, textContent: label }); b.addEventListener("click", fn); return b; };
  const go = choice => () => {
    closeOverlay();
    if (!actions || replaying || walking) return;
    pendingAttack = null;
    shown.reach = new Map();
    walkOwn(unitId, target.path);
    actions.onMove(unitId, target.q, target.r, choice);
  };
  body.append(text, buttonRow(btn("Ta över", "primary", go("take")), btn("Rasera", "primary", go("raze")), btn("Avbryt", "secondary", () => { closeOverlay(); })));
  box.append(body);
  win.replaceChildren(box);
  win.hidden = false;
}
// Intagen boning efter en vunnen närstrid (Gustafs beslut 2026-12-04): spelaren måste välja att ta över eller
// rasera den innan något annat görs; rutan har ingen Avbryt och visas igen tills valet är gjort
const pendingCaptureChoice = () => (shown && myTurn() ? shown.data.view.pendingCapture : null);
function askCaptureChoice() {
  const pc = pendingCaptureChoice();
  if (!pc) return;
  const city = cityAt(pc.q, pc.r);
  const win = $("expandNotice");
  const box = Object.assign(document.createElement("div"), { className: "cw-box info" });
  box.setAttribute("role", "alertdialog");
  const body = Object.assign(document.createElement("div"), { className: "cw-body" });
  const text = Object.assign(document.createElement("p"), { textContent: `Du har intagit ${city?.name ?? "boningen"}!` });
  text.style.margin = "0";
  text.append(document.createElement("br"), placeText("Ta över: boningen blir din. Rasera: bara ruiner återstår.", city?.owner));
  const btn = (label, choice) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "primary", textContent: label });
    b.addEventListener("click", () => {
      if (!actions || replaying || walking) return;
      closeOverlay();
      actions.onChooseCapture(choice);
    });
    return b;
  };
  const buttons = [btn("Ta över", "take"), btn("Rasera", "raze")];
  body.append(text, buttonRow(...buttons));
  box.append(body);
  win.replaceChildren(box);
  win.hidden = false;
  buttons[0].focus();
}
// Vald galär med en enhet ombord och order till land utan egen enhet: fråga om landsättning (Gustafs önskemål 2026-12-17).
// Både tryck och högerklick med mus (det senare saknades; rättat 2026-12-20). Ger true om frågan ställdes.
function askLanding(tile) {
  if (!tile || !myTurn() || onWater([tile.q, tile.r])) return false;
  const { seat, view: pv } = shown.data;
  const ship = pv.units.find(u => u.id === selectedId && UNIT_TYPES[u.type]?.naval);
  const cargo = ship ? pv.units.find(u => u.aboard === ship.id && u.owner === seat) : null;
  if (!cargo) return false;
  const world = { map: pv.map, units: pv.units, cities: pv.cities, techs: pv.techs, relationTo: relationNow, rulesVersion: pv.rulesVersion, civs: pv.civs,
    foreignBorders: pv.foreignBorders, passage: pv.passage };
  const reach = reachableTiles(world, cargo);
  if (!landingTiles(ship, cargo, world).includes(tile.index)) return false;
  const name = (unitName(cargo) ?? "enheten").toLowerCase();
  // i egen hamn kostar landsättningen bara steget
  const at = tileIndex(ship.q, ship.r);
  const harbor = harborOwner(pv, at) === shown.data.seat && harborShore(pv.map, at) === tile.index;
  showNotice(`Landsätta ${name}?`, harbor ? "Från egen hamn: det tar enhetens förflyttning, men galären behåller sin."
    : "Det tar både enhetens och galärens förflyttning den här rundan.", null, null,
    { yes: () => { selectedId = cargo.id; shown.reach = reach; giveOrder(tile); }, no: () => {}, yesText: "Ja", noText: "Nej" });
  return true;
}
// Högerklick (mus): bara order; annars händer inget
function onOrder(tile) {
  if (!shown || replaying || walking) return;
  if (pickExpand(tile)) return;
  if (askLanding(tile) || giveOrder(tile)) { renamingId = null; cityPanelId = null; alertOpen = false; }
}
// Vänsterklick eller tryck. orders: tryck på en markerad eller röd ruta ger order (finger);
// Rundan avslutas: avmarkera det som är markerat och stäng det som hör till (Gustafs önskemål 2026-12-26)
export function clearSelection() {
  if (!shown) return;
  selectedId = selectedTile = cityPanelId = renamingId = pendingAttack = shoringHarbor = null;
  alertOpen = false;
  drawSelection();
  drawHud();
}
// med mus ger bara högerklick order. plate: man träffade boningens namnskylt. hitUnitId: figuren man träffade (null = marken eller en boning).
function onTile(tile, { orders = true, hitUnitId = null, plate = false } = {}) {
  if (!shown || replaying || walking) return;
  if (pickExpand(tile)) return;
  const { seat, view: pv } = shown.data;
  renamingId = null;
  cityPanelId = null;
  alertOpen = false;
  if (!tile) { selectedId = null; selectedTile = null; pendingAttack = null; drawSelection(); drawHud(); return; }
  // egen boning: namnskylten öppnar alltid fönstret, marken på rutan om trycket inte blev en order (Gustafs önskemål 2026-12-26)
  const town = cityAt(tile.q, tile.r), ownTown = town?.owner === seat ? town : null;
  if (ownTown && plate) { openCityTile(tile, ownTown); return; }
  // Träffade man en egen figur blir det ingen order: man växlar till den (Gustafs önskemål 2026-12-06).
  // Vill man gå till dess ruta trycker man på marken runt figuren.
  const mine = pv.units.filter(u => u.owner === seat && u.q === tile.q && u.r === tile.r);
  const hitMine = hitUnitId != null && mine.some(u => u.id === hitUnitId);
  if (orders && !mine.length && askLanding(tile)) return;
  if (orders && !hitMine && giveOrder(tile)) return;
  // tryck på en egen figur som den valda kan byta plats med: fråga om byte eller att välja den (Gustafs önskemål
  // 2026-12-10; på mobilen täcker figuren nästan hela rutan, så det var svårt att träffa marken runt den)
  const swapWith = orders && hitMine && selectedId != null && selectedId !== hitUnitId
    && shown.reach.get(tile.index)?.swap?.id === hitUnitId ? pv.units.find(u => u.id === hitUnitId) : null;
  if (swapWith) {
    const choose = () => { selectedId = hitUnitId; selectedTile = null; pendingAttack = null; drawSelection(); drawHud(); };
    showNotice(`Byta plats med ${theUnit(swapWith)}?`, "", null, null,
      { yes: () => giveOrder(tile), no: choose, yesText: "Byt plats", noText: "Välj den" });
    return;
  }
  // tryck på en egen galär som den valda kan gå ombord på: fråga om att gå ombord eller välja galären (Gustafs önskemål 2026-12-17)
  const boardOn = orders && hitMine && selectedId != null && selectedId !== hitUnitId
    && shown.reach.get(tile.index)?.board === hitUnitId ? pv.units.find(u => u.id === hitUnitId) : null;
  if (boardOn) {
    const choose = () => { selectedId = hitUnitId; selectedTile = null; pendingAttack = null; drawSelection(); drawHud(); };
    showNotice(`Gå ombord på ${(unitName(boardOn) ?? "skeppet").toLowerCase()}en?`, "", null, null,
      { yes: () => giveOrder(tile), no: choose, yesText: "Gå ombord", noText: "Välj den" });
    return;
  }
  pendingAttack = null;

  // Träffade man en egen figur: välj den. Trycker man på den som redan är vald avmarkeras den
  // (Gustafs önskemål 2026-12-06; förut växlade man till en annan figur på samma ruta).
  if (hitMine) {
    selectedId = selectedId === hitUnitId ? null : hitUnitId;
    selectedTile = null;
  } else if (ownTown) {
    openCityTile(tile, ownTown);
    return;
  } else {
    // marken (även runt en figur), en boning eller en annans figur: visa rutinfo (ett nytt tryck
    // på samma ruta stänger den)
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

// kameran följer en pjäs eller punkt som glider (animationerna finns i render/animate.js)
const followCam = (x, z) => view.panTo(x, z);

// Runt jorden: flytta punkten ett varv åt sidan om det gör den närmare x (så att en enhet
// som går över kartans kant tar det korta steget, inte hela vägen tillbaka över kartan)
function nearX(p, x) {
  const w = view.wrapWidth;
  if (w) while (Math.abs(p.x - x) > w / 2) p.x += p.x > x ? -w : w;
  return p;
}

// Enheten galären bär, på däck (Gustafs beslut 2026-12-16). Den går inte att välja: ett tryck på den väljer galären,
// som styr allt; enheten följer bara med (Gustafs beslut 2026-12-17).
function addCargo(ship, shipId) {
  for (const c of shown.data.view.units.filter(x => x.aboard === shipId)) {
    const m = makeUnit(c.type, colorOf(c.owner), readyGear(c), civOf(c.owner), shown.data.view.eras?.[c.owner], c.id);
    setLoop(m, "idle", c.id);
    if (maxHp(c)) addCargoHealthBar(m, unitHp(c), maxHp(c));
    m.traverse(o => { o.userData.unitId = shipId; o.userData.tileIndex = tileIndex(c.q, c.r); });
    m.userData.cargo = true;
    m.userData.cargoId = c.id;   // walkOwn hittar enheten när den landsätts
    putAboard(ship, m);
  }
}
// Står en enhet på vatten där (en arbetare på kustvattnet, i båt)?
const onWater = ([q, r]) => !!terrainInfo(shown.data.view.map.terrain[tileIndex(q, r)])?.sea;
// Rutans mitt, i den höjd en enhet står
function standPoint([q, r]) {
  const { x, z } = tilePos(q, r);
  return new THREE.Vector3(x, unitY(q, r), z);
}

// Enheten börjar röra sig: den fasta skuggan tas bort (en omritning); drawUnits ger den en ny när den står på sin ruta
function loosen(model) {
  setStanding(model, false);
  shown.fixedKey = null;
  view.shadowsChanged();
}

// Egen enhet går vägen den valt, medan servern tar emot draget. Svaret från servern
// visas när enheten gått klart (eller direkt om något gick fel och den står kvar).
async function walkOwn(unitId, path) {
  let model = shown.pieces?.children.find(m => m.userData.unitId === unitId);
  if (!model && shown.pieces) {   // går i land från en galär: lyft ner den från däcket
    shown.pieces.traverse(o => { if (!model && o.userData.cargo && o.userData.cargoId === unitId) model = o; });
    if (model) { shown.pieces.attach(model); const foot = model.getObjectByName("base"); if (foot) foot.visible = true; }
  }
  selectedId = unitId;
  if (shown.marks) view.scene.remove(shown.marks);   // ta bort markeringarna medan den går
  $("unitPanel").hidden = true;
  if (!model || path.length < 2) return;
  const token = {};
  walking = { pending: null };
  loosen(model);
  if (model.userData.cargo) model.scale.setScalar(unitSize(model));   // från däcket
  else afloatSize(model, onWater(path[0]));   // full storlek om den delade ruta
  for (let n = 1; n < path.length; n++) {
    const step = path[n], float = onWater(path[n - 1]) && onWater(step);   // vatten till vatten: flyter
    const ship = n === path.length - 1 && !onWater(path[n - 1]) ? boardingShip(unitId, step) : null;
    if (ship) { await jumpAboard(model, ship, token); break; }   // går ombord: hoppar upp på däck i stället för att ro ut
    setAfloat(model, onWater(step), 450);   // ut på vattnet: sockeln blir en båt (och tillbaka i land)
    afloatSize(model, onWater(step), token);
    await stepTo(model, nearX(standPoint(step), model.position.x), token, null, { float });
  }
  headings.set(headingKey(unitId), model.rotation.y);   // står kvar vänd åt det hållet den gick
  const pending = walking.pending;
  walking = null;
  if (pending) showGame(...pending);
}

// Skeppet (figuren på kartan) som en egen landenhet går ombord på när den kliver ut på rutan, annars null
function boardingShip(unitId, [q, r]) {
  const pv = shown.data.view, unit = pv.units.find(u => u.id === unitId);
  if (!unit || UNIT_TYPES[unit.type]?.naval) return null;
  // räckvidden säger vilket skepp (board); saknas den: bara ute på vattnet (i en hamn kan den lika gärna gå in i boningen)
  const board = shown.reach?.get(tileIndex(q, r))?.board;
  const ship = board != null ? pv.units.find(u => u.id === board)
    : onWater([q, r]) ? pv.units.find(u => u.owner === unit.owner && u.q === q && u.r === r && UNIT_TYPES[u.type]?.cargo) : null;
  return ship ? shown.pieces?.children.find(m => m.userData.unitId === ship.id && m.getObjectByName("ship")) ?? null : null;
}
// Går ombord (Gustafs önskemål 2026-12-21): vänder sig mot skeppet och hoppar i en hög båge upp på däcket, framför seglet,
// och krymper samtidigt till sin storlek där (putAboard); sockeln försvinner när den landar. Förut fick den en kanot och rodde ut.
async function jumpAboard(model, ship, token) {
  const deck = ship.getObjectByName("ship"), probe = new THREE.Object3D();
  putAboard(ship, probe);   // samma plats och storlek som enheten får på däck
  ship.updateMatrixWorld(true);
  const to = probe.getWorldPosition(new THREE.Vector3()), size = probe.getWorldScale(new THREE.Vector3()).x;
  deck.remove(probe);
  nearX(to, model.position.x);
  const from = model.position.clone(), size0 = model.scale.x;
  const goal = Math.atan2(to.x - from.x, to.z - from.z), turn0 = model.rotation.y;
  const diff = Math.atan2(Math.sin(goal - turn0), Math.cos(goal - turn0));
  await tween(200, k => { model.rotation.y = turn0 + diff * k; }, token);
  playOnce(model, "walk", 520);
  await Promise.all([
    glide(model, from, to, 520, token, { hop: 0.45 }),
    tween(520, k => model.scale.setScalar(size0 + (size - size0) * k), token),
  ]);
  const foot = model.getObjectByName("base");
  if (foot) foot.visible = false;
  await sleep(250, token);
}

// Anfall: figuren gör ett utfall mot fienden och tillbaka (en bågskytt skjuter en pil) medan
// servern räknar ut striden
async function lungeOwn(unitId, q, r, byArcher = false) {   // byArcher: bågskytten på galärens däck skjuter
  const model = shown.pieces?.children.find(m => m.userData.unitId === unitId);
  if (shown.marks) view.scene.remove(shown.marks);
  $("unitPanel").hidden = true;
  if (!model) return;
  walking = { pending: null };
  loosen(model);
  const target = nearX(standPoint([q, r]), model.position.x);
  const unit = shown.data.view.units.find(u => u.id === unitId);
  if (unit && shooterAt(shown.data.view, unit, q, r, byArcher)) await shoot(model, target, makeArrow(), view.scene);
  else if (unit && landerAt(shown.data.view, unit, q, r)) {   // enheten på däck gör utfallet, inte skeppet
    let own = null;
    model.traverse(o => { if (o.userData.cargo) own ??= o; });
    if (own) { shown.pieces.attach(own); await lunge(own, target); } else await lunge(model, target);
  }
  else await lunge(model, target);
  headings.set(headingKey(unitId), model.rotation.y);   // står kvar vänd mot fienden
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
  reportSeen({ replay: list.at(-1).id });
  selectedId = null;
  drawSelection();
  token.hiddenCities = new Set(list.filter(e => e.type === "found_city").map(e => e.city.id));
  token.extras = [];   // figurer från anfallen och förflyttningarna som står kvar resten av uppspelningen
  token.kept = new Map();   // enhetens id -> figuren som står kvar där den slutade gå (tas bort om den går eller strider igen)
  token.release = id => { const m = token.kept.get(id); if (m) { m.removeFromParent(); token.kept.delete(id); } };
  // figurer som går eller strider i uppspelningen visas först när det är deras tur
  const involved = list.flatMap(e => (e.type === "move" ? [e.unit.id]
    : e.type === "attack" ? [e.attacker.id, e.ship?.id, e.defender?.id, ...(e.civilians ?? []).map(c => c.id)] : []));
  token.hiddenUnits = new Set(involved.filter(id => id != null));
  drawUnits(token.hiddenUnits, token.hiddenCities);
  drawHud();

  const at = standPoint;
  for (const [n, ev] of list.entries()) {
    if (token.stopped) break;
    const count = list.length > 1 ? ` · ${n + 1} av ${list.length}` : "";
    if (ev.type === "attack") {
      // anfall: kameran till rutan och vad som hände (skadan bara på egna figurer)
      const mine = (ev.defender?.owner ?? ev.civilians?.[0]?.owner ?? ev.wall?.owner) === shown.data.seat;
      const name = u => unitName(u)?.toLowerCase() ?? "enhet";
      const target = ev.wall && !ev.defender ? `${wallNameOf(ev.wall).toLowerCase()}${ev.wall.fort != null ? "" : ` i ${ev.wall.city}`}` : ev.defender ? name(ev.defender) : (ev.civilians ?? []).map(u => name(u)).join(" och ");
      let text = `${playerLabel(ev.seat)} anföll ${mine ? "din" : "en"} ${target}`;
      // egen figur: skadan den tog och skadan den gav tillbaka (Gustafs önskemål 2026-12-06)
      const hurt = ev.yourDamage != null ? ` ${ev.yourDamage} i skada` : "";
      const wallHurt = ev.wall ? `tog ${ev.wall.damage} i skada${ev.wall.hp ? ` och har ${ev.wall.hp} av ${ev.wall.max} kvar` : " och är nedslagen"}` : "";
      if (ev.wall && !ev.defender) text += ` – den ${wallHurt}`;
      else if (!ev.defender) text += " – den förstördes";
      else if (ev.defenderDied) text += hurt ? ` – den tog${hurt} och föll` : " – den föll";
      else if (hurt) text += ` – den tog${hurt}`;
      if (ev.attackerDied) text += ", och anfallaren föll";
      else if (ev.dealtDamage > 0) text += `, anfallaren tog ${ev.dealtDamage}`;
      if (isSiege(ev.attacker) && ev.wall) text = `${playerLabel(ev.seat)} anföll ${wallThe(ev.wall)} med en murbräcka. Den ${wallHurt}${ev.attackerDied ? ", och murbräckan föll" : ev.dealtDamage > 0 ? `, murbräckan tog ${ev.dealtDamage}` : ""}`;
      if (ev.razeStopped) text += " – förstörelsen avbröts";
      if (ev.fortifyStopped) text += onlyRests(ev.defender) ? " – vilan avbröts" : " – förskansningen avbröts";
      if (ev.wall && ev.defender) text += `. ${(t => t[0].toUpperCase() + t.slice(1))(wallThe(ev.wall))} ${wallHurt}`;
      $("replayText").textContent = text + count;
      await showAttack(ev, token);
      continue;
    }
    if (ev.type === "desert") {   // öknen eller havet tog hälsa av en egen enhet
      const name = (unitName(ev.unit) ?? "enhet").toLowerCase();
      $("replayText").textContent = (ev.hp > 0 ? `Din ${name} förlorade ${DESERT_DAMAGE} i hälsa ${ev.sea ? "på havet" : "i öknen"}, ${ev.hp} av ${ev.max} kvar`
        : ev.sea ? `Din ${name} sjönk på havet${ev.cargo?.length ? ` med ${ev.cargo.map(t => `en ${(unitName(t) ?? "enhet").toLowerCase()}`).join(" och ")} ombord` : ""}` : `Din ${name} dog i öknen`) + count;
      await showDesert(ev, token);
      continue;
    }
    if (ev.type === "found_city") {
      $("replayText").textContent = `${playerLabel(ev.seat)} anlägger ${placeText(`boningen ${ev.city.name}`, ev.seat)}${count}`;
      await showFounding(ev.city, token);
      continue;
    }
    $("replayText").textContent = `${playerLabel(ev.seat)} flyttar ${(unitName(ev.unit) ?? "enhet").toLowerCase()}${count}`;
    token.release(ev.unit.id);   // går den igen: den gamla figuren tas bort
    const model = makeUnit(ev.unit.type, colorOf(ev.unit.owner), readyGear(shown.data.view.units.find(u => u.id === ev.unit.id) ?? ev.unit), civOf(ev.unit.owner), shown.data.view.eras?.[ev.unit.owner], ev.unit.id);
    setLoop(model, "idle", ev.unit.id);
    addCargo(model, ev.unit.id);   // galären: med det den bär nu
    model.visible = false;
    model.rotation.y = shown.data.view.units.find(u => u.id === ev.unit.id)?.facing ?? 0;   // utan nästa steg: som den står nu, annars mot kameran
    view.scene.add(model);
    token.model = model;
    let prev = null, prevStep = null;
    for (const [n, step] of ev.path.entries()) {
      if (token.stopped) break;
      if (!step) { model.visible = false; prev = null; await sleep(250, token); continue; }   // utom synhåll
      const to = at(step);
      if (!prev) {
        nearX(to, view.controls.target.x);   // den kopia av rutan som ligger närmast kameran
        model.position.copy(to);
        setAfloat(model, onWater(step));
        afloatSize(model, onWater(step));
        // vänd redan åt det håll den ska gå, så att den inte först står vänd nedåt och vrider sig (rättat 2026-12-22)
        const next = ev.path[n + 1] && nearX(at(ev.path[n + 1]).clone(), to.x);
        if (next && (next.x !== to.x || next.z !== to.z)) model.rotation.y = Math.atan2(next.x - to.x, next.z - to.z);
        model.visible = true;
        await glide(point(), view.controls.target.clone(), to, 500, token, { follow: followCam });   // kameran dit
        await sleep(300, token);
      } else {
        setAfloat(model, onWater(step), 450);
        afloatSize(model, onWater(step), token);
        await stepTo(model, nearX(to.clone(), model.position.x), token, followCam, { float: !!prevStep && onWater(prevStep) && onWater(step) });
        headings.set(headingKey(ev.unit.id), model.rotation.y);
      }
      prev = to; prevStep = step;
    }
    await sleep(450, token);
    // står den kvar inom synhåll där den slutade: låt figuren stå kvar resten av uppspelningen
    if (ev.path.at(-1) && model.visible) { token.kept.set(ev.unit.id, model); token.extras.push(model); token.model = null; }
    else view.scene.remove(model);
  }
  if (replaying === token) endReplay();
}

// Uppspelning av ett anfall: anfallaren och den anfallne ställs ut, anfallaren gör ett utfall (en
// bågskytt skjuter), den som faller sjunker bort och anfallaren går in på rutan om den gjorde det.
// De som står kvar behåller sin plats resten av uppspelningen, med hälsan de har nu.
async function showAttack(ev, token) {
  const units = shown.data.view.units;
  const place = (u, [q, r], dx = 0) => {
    const model = makeUnit(u.type, colorOf(u.owner), readyGear(units.find(x => x.id === u.id) ?? u), civOf(u.owner), shown.data.view.eras?.[u.owner], u.id);
    setLoop(model, "idle", u.id);
    const p = standPoint([q, r]);
    model.position.set(p.x + dx, p.y, p.z + (dx ? 0.1 : 0));
    if (dx) model.scale.multiplyScalar(0.8);
    else afloatSize(model, onWater([q, r]));
    // på vattnet: i sin kanot, eka eller flotte, som på kartan (rättat 2026-12-21: stod på sin sockel); galären med sin last
    if (onWater([q, r])) setAfloat(model, true);
    if (UNIT_TYPES[u.type]?.naval) addCargo(model, u.id);
    model.rotation.y = units.find(x => x.id === u.id)?.facing ?? 0;   // som den står nu, annars mot kameran
    model.userData.unit = u;
    view.scene.add(model);
    token.extras.push(model);
    token.kept.set(u.id, model);   // går den senare i uppspelningen ersätts den
    return model;
  };
  const cam = nearX(standPoint(ev.at), view.controls.target.x);
  await glide(point(), view.controls.target.clone(), cam, 500, token, { follow: followCam });
  if (token.stopped) return;
  const shared = ev.defender && ev.civilians?.length;
  for (const id of [ev.attacker.id, ev.ship?.id, ev.defender?.id, ...(ev.civilians ?? []).map(c => c.id)]) token.release(id);   // kvarstående figurer ersätts
  // anfall från galärens däck: skeppet står kvar och enheten gör utfallet från däcket
  const ship = ev.ship ? place(ev.ship, ev.attacker.from) : null;
  if (ship) { const old = []; ship.traverse(o => { if (o.userData.cargo) old.push(o); }); for (const o of old) o.removeFromParent(); nearX(ship.position, cam.x); }
  const attacker = place(ev.attacker, ev.attacker.from ?? ev.at);
  if (ship) { setAfloat(attacker, false); putAboard(ship, attacker); ship.updateMatrixWorld(true); view.scene.attach(attacker); }
  const defender = ev.defender ? place(ev.defender, ev.at, shared ? -0.34 : 0) : null;
  const civilians = (ev.civilians ?? []).map(c => place(c, ev.at, ev.defender ? 0.34 : 0));
  for (const m of [attacker, defender, ...civilians]) if (m) nearX(m.position, cam.x);
  await sleep(350, token);
  const target = (defender ?? civilians[0])?.position.clone() ?? cam.clone();   // en mur: boningens mitt
  if (ev.ranged) await shoot(attacker, target, makeArrow(), view.scene, token);
  else await lunge(attacker, target, token);
  if (token.stopped) return;
  headings.set(headingKey(ev.attacker.id), attacker.rotation.y);
  const fallen = [...(ev.defenderDied || !ev.defender ? [defender] : []), ...(ev.attackerDied ? [attacker] : []),
    ...(ev.ranged ? !ev.defender : ev.defenderDied || !ev.defender) ? civilians : []].filter(Boolean);
  await Promise.all(fallen.map(m => sinkAway(m, token)));
  if (ship && ev.moved && !ev.attackerDied) { attacker.scale.setScalar(unitSize(attacker)); const foot = attacker.getObjectByName("base"); if (foot) foot.visible = true; }
  if (ev.moved && !ev.attackerDied && !token.stopped) await stepTo(attacker, nearX(standPoint(ev.at), attacker.position.x), token);
  // hälsan de har nu (de kan ha tagit skada eller läkt senare, men det är den bästa gissningen)
  for (const m of [attacker, defender]) {
    const now = m && !fallen.includes(m) ? units.find(u => u.id === m.userData.unit.id) : null;
    if (now && maxHp(now)) addHealthBar(m, unitHp(now), maxHp(now));
  }
  await sleep(900, token);
}

// Uppspelning av öknen och havet: kameran till enheten, som står med hälsan den fick kvar eller sjunker bort om den dog
async function showDesert(ev, token) {
  const to = nearX(standPoint(ev.at), view.controls.target.x);
  await glide(point(), view.controls.target.clone(), to, 500, token, { follow: followCam });
  if (token.stopped) return;
  // syns den inte på kartan (död, eller visas först när den strider i uppspelningen) ställs den ut här
  let model = null;
  if (ev.hp <= 0 || !shown.data.view.units.some(u => u.id === ev.unit.id) || token.hiddenUnits.has(ev.unit.id)) {
    token.release(ev.unit.id);
    model = makeUnit(ev.unit.type, colorOf(ev.unit.owner), readyGear(shown.data.view.units.find(u => u.id === ev.unit.id) ?? ev.unit), civOf(ev.unit.owner), shown.data.view.eras?.[ev.unit.owner], ev.unit.id);
    setLoop(model, "idle", ev.unit.id);
    model.position.copy(to);
    afloatSize(model, onWater(ev.at));
    if (onWater(ev.at)) setAfloat(model, true);
    if (ev.sea) addCargo(model, ev.unit.id);
    if (ev.hp > 0) addHealthBar(model, ev.hp, ev.max);
    view.scene.add(model);
    token.extras.push(model);
    token.kept.set(ev.unit.id, model);   // strider den senare i uppspelningen ersätts den
  }
  await sleep(ev.hp > 0 ? 1500 : 700, token);
  if (ev.hp <= 0 && !token.stopped) { await sinkAway(model, token); await sleep(700, token); }
}

// En figur som faller: sjunker ned i marken och försvinner
async function sinkAway(model, token) {
  const y = model.position.y, s = model.scale.x;
  await tween(600, k => { model.position.y = y - 0.4 * k; model.scale.setScalar(s * (1 - 0.6 * k)); }, token);
  model.removeFromParent();
}

// Uppspelning: kameran till rutan och boningen växer fram där
async function showFounding(city, token) {
  const to = nearX(standPoint([city.q, city.r]), view.controls.target.x);
  await glide(point(), view.controls.target.clone(), to, 500, token, { follow: followCam });
  if (token.stopped) return;
  const model = placeSettlement(city);
  shown.pieces.add(model);   // står kvar resten av uppspelningen, med sin gräns
  token.hiddenCities?.delete(city.id);
  drawBorders(token.hiddenCities);
  await growIn(model, token);
  await sleep(900, token);
}

function endReplay() {
  if (replaying?.model) view.scene.remove(replaying.model);
  for (const m of replaying?.extras ?? []) m.removeFromParent();
  replaying = null;
  drawUnits();
  drawSelection();
  drawHud();
  promptExpand();   // efter uppspelningen: välj gränsruta om en boning har vuxit
}

// Avbryter en pågående uppspelning (Hoppa över, eller när vyn ritas om)
function stopReplay() {
  if (!replaying) return;
  replaying.stopped = true;
  replaying.wake?.();
  endReplay();
}

$("replaySkip").addEventListener("click", stopReplay);
$("watchBack").addEventListener("click", () => actions?.onWatch?.(null));   // från datorspelarens karta till den egna
$("replayAgain").addEventListener("click", () => playReplay());
addEventListener("hashchange", () => { if (replaying) stopReplay(); });
