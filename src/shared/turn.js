// När en spelare avslutar sin tur.
import { gridOf } from "./grid.js";
import { RESOURCES } from "./resources.js";
import { playerTechs, TECHS, techCost } from "./techs.js";
import { isSea } from "./terrain.js";
import { UNIT_TYPES } from "./units.js";
import { speedFactor, round1 } from "./rules.js";
import { unitKind, kindMark } from "./unitnames.js";
import { REPAIRS, wallWaits, repairOf, isProject, buildCost, buildInfo, repairWall, BUILDINGS, replacedWall, WALLS, wallHp, wallMax } from "./buildings.js";
import { citySize, cityTerritory } from "./territory.js";
import { visibleTiles } from "./sight.js";
import { repairRounds, fortWall, repairStep, clearWreck, harborShores, harborOwner } from "./structures.js";
import { EQUIPMENT } from "./equipment.js";
import { newUnit, maxHp, HEAL_HOME, HEAL, unitHp, HEAL_CITY, maxMoves } from "./unitstate.js";
import { looseCities } from "./connections.js";
import { bonusResources, withoutBuildClaim, buildResourceProblem, cityResourceBalance } from "./cityresources.js";
import { checkTrades } from "./trade.js";
import { openCalls, relationBetween, diplomacyChoice, revokePassage, setRelation } from "./relations.js";
import { razeDone, improvementOwner } from "./raze.js";
import { moveClaims, settleClaims } from "./claims.js";
import { playerResearch, researchPerRound } from "./research.js";
import { enemyOccupied, cityYields, cityFood, feedCity, maxUnits, buildWaitsForRoom } from "./cities.js";
import { buildGone, withoutShipWork, harborSpot, placeForNewUnit } from "./production.js";
import { growsBorderAt } from "./founding.js";
import { hazardFor, DESERT_DAMAGE } from "./movement.js";

// Avslutar turen: spelarens boningar samlar det deras rutor ger, och nästa spelare får turen
// och full förflyttning. Efter sista spelaren börjar en ny runda.
export function endTurn(state, seat) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (state.pendingCapture?.seat === seat) throw new Error("Välj först om du vill ta över eller rasera boningen");
  // allianskallelsen måste besvaras under turen (Gustafs önskemål 2026-12-11)
  if (openCalls(state).some(c => c.to === seat)) throw new Error("Svara först om du hedrar alliansen");
  // spelare som är ute (har förlorat alla boningar) hoppas över (Gustafs beslut 2026-12-04)
  let nextSeat = seat;
  do nextSeat = (nextSeat + 1) % state.settings.players; while (state.eliminated?.includes(nextSeat) && nextSeat !== seat);
  const turn = nextSeat <= seat ? state.turn + 1 : state.turn;
  // Det som händer när en tur börjar (Gustafs beslut 2026-12-04): boningar samlar, byggen och arbetares arbete blir klara
  // och forskningen räknas för spelaren som står på tur (p), så att resultaten syns först då och inte direkt när
  // föregående spelare avslutar sin tur. Förskansning och läkning hör till turens slut (seat) och sker nedan.
  const p = nextSeat;
  state = checkTrades(state, p);   // handelsvägar som brutits eller kommit i gång igen
  // boningarna samlar, och byggen som är betalda blir klara (om det finns plats för enheten)
  let next = { ...state, units: [...state.units], cities: [] };
  const built = [], starved = [], cancelled = [], stalled = [];   // stalled: byggen som står still (en ruta till ägaren, ändrar inga regler)
  const loose = looseCities(state, p).length;   // byråkratin, som läget var när turen började räknas
  for (let c of state.cities) {
    // turen efter ett anfall mot muren är slut för ägaren: sedan går den att reparera, om den inte anfalls igen
    if (c.owner === seat && c.wallHit) { const { wallHit, ...rest } = c; c = rest; }
    if (c.owner !== p) { next.cities.push(c); continue; }
    const res = bonusResources(state, c, playerTechs(state, p));   // vilt och vete ger mat
    const blocked = enemyOccupied(state, p);   // rutor där en fiende i krig står ger inget (Gustafs önskemål 2026-12-06)
    const y = cityYields(state.map, c, speedFactor(state.settings), res, blocked, loose);
    const { surplus } = cityFood(state.map, c, speedFactor(state.settings), res, blocked, loose);
    // brist på mat när ägarens tur börjar (Gustafs beslut 2026-12-06): en slumpad enhet med boningen som hemboning
    // försvinner (en per tur, så länge bristen består); finns ingen sådan krymper boningen 1 (aldrig under 1). Claudes val:
    // förrådet av mat rörs inte den turen.
    const homed = next.units.filter(u => u.home === c.id && u.owner === c.owner);
    const { shrank, starving, ...fed } = feedCity(c, surplus);
    if (shrank) {
      // Gustafs beslut 2026-12-23: har den krympta boningen fler enheter än taket försvinner en slumpad.
      // Ett skepp med last lottas inte (Claudes val: annars blir lasten kvar ute på vattnet)
      const pool = homed.length > maxUnits(fed) ? homed.filter(u => !next.units.some(x => x.aboard === u.id)) : [];
      const lost = pool.length ? pool[(((state.turn ?? 0) * 7919 + c.id * 104729 + (state.decoSalt ?? 0)) >>> 0) % pool.length] : null;
      if (lost) next.units = next.units.filter(u => u.id !== lost.id);
      starved.push({ cityId: c.id, name: c.name, shrank: true, ...(lost ? { unitType: unitKind(lost, state) } : {}) });
    }
    // arbetet på muren står still en runda när den har anfallits (även en ny mur som ersätter den)
    const repair = REPAIRS[c.build], paused = wallWaits(c, c.build);
    let city = { ...c, ...fed, starving, production: round1((c.production ?? 0) + (paused ? 0 : y.production)) };
    if (repair && repairOf(c) !== c.build) city = { ...city, build: null, production: 0 };   // muren är borta eller redan hel
    const gone = buildGone(next, city);   // förutsättningen borta: bygget avbryts
    if (gone) {   // produktionen går förlorad, som när ägaren själv byter eller avbryter
      cancelled.push({ cityId: c.id, name: c.name, build: c.build, why: gone, lost: true });
      city = { ...withoutBuildClaim(city), build: null, production: 0 };
    }
    city = withoutShipWork(next, city);
    // ny största storlek som ger en ruta till gränsen
    const peak = Math.max(c.peak ?? citySize(c), citySize(c));
    if (city.size > peak) {
      city.peak = city.size;
      if (growsBorderAt(city.size)) city.expand = (c.expand ?? 0) + 1;
    }
    if (isProject(city.build)) city.production = 0;   // projekt: ingen produktion sparas
    const cost = city.build && !isProject(city.build) ? buildCost(city.build) : null;
    // kräver bygget en resurs som inte längre är ledig väntar det (produktionen sparas)
    const lacks = city.build ? buildResourceProblem(city.build, cityResourceBalance({ ...next, cities: state.cities }, withoutBuildClaim(city), playerTechs(state, p))) : null;
    // ägaren får en ruta när bygget börjar vänta på en resurs (en gång, city.lacking) och varje gång arbetet på muren står still
    // efter ett anfall (Gustafs önskemål 2026-12-22)
    if (lacks && !c.lacking) stalled.push({ cityId: c.id, name: c.name, build: city.build, resource: buildInfo(city.build).needs });
    else if (!lacks && paused && city.build) stalled.push({ cityId: c.id, name: c.name, build: city.build, attacked: true });
    if (lacks) city.lacking = true; else delete city.lacking;
    // full boning – en enhet blir inte klar förrän det finns plats; en ruta till ägaren när väntan börjar
    const crowded = buildWaitsForRoom(next, city);
    if (crowded && !lacks && !c.crowded) stalled.push({ cityId: c.id, name: c.name, build: city.build, full: true });
    if (crowded) city.crowded = true; else delete city.crowded;
    if (REPAIRS[city.build]) {   // muren lagad: full hälsa igen
      if (!paused) city = repairWall(city);
      if (!city.build) built.push({ cityId: city.id, building: repair.repairs, repaired: true });
    } else if (paused) {   // muren som ersätter den anfallna blir inte klar den här rundan
    } else if (cost != null && city.production >= cost && !lacks && BUILDINGS[city.build]) {   // byggnaden står i boningen
      built.push({ cityId: city.id, building: city.build });
      // en mur ersätter den som står (stenmur ↔ pallisad); en nedräkning för den rivna muren försvinner med den
      const old = replacedWall(city, city.build);
      const loss = { ...(city.buildingLoss ?? {}) }; if (old) delete loss[old];
      city = { ...withoutBuildClaim(city), buildings: [...(city.buildings ?? []).filter(b => b !== old), city.build], production: 0, build: null,
        ...(old && city.buildingLoss ? { buildingLoss: loss } : {}) };
      if (WALLS.includes(built.at(-1).building)) { const { wallHp: _hp, wallHit: _hit, ...whole } = city; city = whole; }   // en ny mur är hel
    } else if (cost != null && city.production >= cost && !lacks && !crowded) {
      // ett skepp byggs i boningens hamn (Gustafs beslut 2026-12-16); utan hamn (eller med något i vägen) väntar det
      const at = UNIT_TYPES[city.build]?.naval ? harborSpot(next, city) : placeForNewUnit(next, city, city.build);
      if (at) {
        const needs = UNIT_TYPES[city.build].needs;
        next.units.push({ ...newUnit(next.nextId, p, city.build, at.q, at.r), home: city.id,   // hemboning
          ...(needs ? { uses: { city: city.id, resource: needs } } : {}) });
        built.push({ cityId: city.id, unitId: next.nextId, type: city.build });
        next.nextId++;
        city = { ...withoutBuildClaim(city), production: 0, build: null };
      }
    }
    next.cities.push(city);
  }
  // arbetare som förädlar eller bygger väg: en runda till; klara rutor blir förädlade (arbetaren
  // förbrukas) eller får väg (arbetaren står kvar)
  const improvements = { ...(state.improvements ?? {}) };
  const improvedFor = { ...(state.improvedFor ?? {}) };
  const roads = { ...(state.roads ?? {}) };
  const forts = { ...(state.forts ?? {}) };
  // turen efter ett anfall mot fästningen är slut för ägaren: sedan går den att reparera, om den inte anfalls igen (som muren)
  for (const [i, f] of Object.entries(forts)) if (f.hit && f.owner === seat) { const { hit, ...rest } = f; forts[i] = rest; }
  const bridges = { ...(state.bridges ?? {}) };
  const harbors = { ...(state.harbors ?? {}) }, wrecks = { ...(state.wrecks ?? {}) };
  const improved = [], roadsBuilt = [], fortsBuilt = [];
  next.units = next.units.map(u => {
    if (u.owner !== p || !u.work) return u;
    const { tile } = u.work;
    if (forts[tile]?.hit && (u.work.fort || u.work.repair)) return u.work.repair ? { ...u, work: { ...u.work, left: repairRounds(fortWall({ ...next, forts }, tile)) } } : u;   // anfallen: arbetet står still
    if (u.work.repair) {   // fästningen lagas ett steg; arbetaren står kvar
      const wall = forts[tile]?.owner === u.owner ? fortWall({ ...next, forts }, tile) : null, hp = wall ? wallHp(wall) + repairStep(wall) : 0;
      if (wall && hp < wallMax(wall)) {
        forts[tile] = { ...forts[tile], hp };
        return { ...u, work: { ...u.work, left: repairRounds({ ...wall, wallHp: hp }) } };
      }
      if (wall) { const { hp: _hp, ...whole } = forts[tile]; forts[tile] = whole; }
      const { work, ...rest } = u;
      return rest;
    }
    const left = u.work.left - 1;
    if (left > 0) return { ...u, work: { ...u.work, left } };
    if (u.work.road) {
      roads[u.work.tile] = 1; roadsBuilt.push(u.work.tile);
      if (u.work.bridge) {
        // bron håller trät (stenbron stenen); en bro av det andra slaget ersätts (Gustafs beslut 2026-12-18)
        clearWreck(wrecks, u.work.tile, "bridge");
        bridges[u.work.tile] = { owner: u.owner, city: u.work.city, ...(u.work.kind === "stone" ? { kind: "stone" } : {}) };
        return null;   // Gustafs önskemål 2026-12-13: bron förbrukar arbetaren
      }
    }
    else if (u.work.harbor) {   // hamnen står klar; arbetaren förbrukas
      // bryggan läggs mot egen mark; finns flera rutor väljer spelaren (pick)
      const shores = [...harborShores(next, u.work.tile, u.owner)];
      clearWreck(wrecks, u.work.tile, "harbor");
      harbors[u.work.tile] = { city: u.work.city, ...(shores.length ? { shore: shores[0] } : {}), ...(shores.length > 1 ? { pick: true } : {}) };
      return null;
    }
    else if (u.work.fort) {   // träfästningen står klar; arbetaren förbrukas
      // stenfästning (work.kind); en fästning av det andra slaget där ersätts (Gustafs beslut 2026-12-18)
      clearWreck(wrecks, u.work.tile, "fort");
      forts[u.work.tile] = { owner: u.owner, city: u.work.city, ...(u.work.kind === "stone" ? { kind: "stone" } : {}) };
      fortsBuilt.push(u.work.tile);
      return null;
    } else {
      improvements[u.work.tile] = u.work.resource;
      if (next.pillaged?.[u.work.tile]) { const { [u.work.tile]: _r, ...rest } = next.pillaged; next.pillaged = rest; }   // ruinerna försvinner
      if (u.work.city != null) improvedFor[u.work.tile] = u.work.city; else delete improvedFor[u.work.tile];
      improved.push({ tile: u.work.tile, resource: u.work.resource, unitId: u.id, ...(u.work.city != null ? { city: u.work.city } : {}) });
      return null;   // förbrukad
    }
    const { work, ...rest } = u;
    return rest;
  }).filter(Boolean);
  next.improvements = improvements;
  next.improvedFor = improvedFor;
  next.roads = roads;
  if (Object.keys(forts).length) next.forts = forts;
  if (state.wrecks) next.wrecks = wrecks;
  if (Object.keys(harbors).length) next.harbors = harbors;
  if (Object.keys(bridges).length) next.bridges = bridges;
  // figurer som bränner (en hel runda, Gustafs önskemål 2026-12-07): det de bränner försvinner nu, om de inte anfallits
  const rz = razeDone(next, p), razed = rz.razed;
  next.units = rz.units;   // unit.raze tas bort även när det inte fanns något kvar att förstöra
  if (razed.length) {
    Object.assign(next, { improvements: rz.improvements, improvedFor: rz.improvedFor, roads: rz.roads, pillaged: rz.pillaged, wrecks: rz.wrecks });
    if (next.bridges) next.bridges = rz.bridges;
    if (next.forts) next.forts = rz.forts;
    if (next.harbors) next.harbors = rz.harbors;
  }

  // utrustning för spelaren som får turen: blir klar, eller räknar ned när resursen saknas
  next = moveClaims(next, p);   // anspråken följer med resursen innan nedräkningen
  { const settled = settleClaims(next, p);   // utrustning, byggnader och fästningar som räknar ned
    next.units = settled.units; next.cities = settled.cities;
    if (Object.keys(settled.forts).length || next.forts) next.forts = settled.forts;
    if (Object.keys(settled.bridges).length || next.bridges) next.bridges = settled.bridges;
    if (next.roads || Object.keys(settled.roads).length) next.roads = settled.roads; }

  // ensidiga diplomatival (Gustafs beslut 2026-12-14) börjar gälla när den som valde avslutar sin tur,
  // om relationen fortfarande är densamma (annars har något annat hänt och valet gäller inte)
  if (next.pendingDiplomacy?.some(d => d.from === seat)) {
    for (const d of next.pendingDiplomacy.filter(d => d.from === seat && relationBetween(next, d.from, d.to) === d.at)) {
      const choice = diplomacyChoice(d.choice);
      if (choice?.revoke) next = revokePassage(next, d.from, d.to, d.rel);
      else if (d.rel) next = setRelation(next, d.from, d.to, d.rel);
    }
    next.pendingDiplomacy = next.pendingDiplomacy.filter(d => d.from !== seat);
  }
  // förskansning blir klar när ägarens nästa tur börjar (Gustafs beslut 2026-12-04, tidigare vid turslut)
  next.units = next.units.map(u => (u.owner === p && u.fortify === "pending" ? { ...u, fortify: "done" } : u));
  // nya handelsvägar är i gång när ägarens nästa tur börjat; den turens mat och produktion är redan räknad utan dem
  next.cities = next.cities.map(c => (c.owner === p && c.trades?.some(t => t.pending && !t.cut)
    ? { ...c, trades: c.trades.map(t => (t.cut ? t : (({ pending: _p, ...rest }) => rest)(t))) } : c));
  // sätet flyttar när ägarens nästa tur börjar, som förskansningen (Gustafs beslut 2026-12-06: tar en tur)
  if (next.cities.some(c => c.owner === p && c.capitalPending))
    next.cities = next.cities.map(c => (c.owner !== p ? c : (({ capital, capitalPending, ...rest }) => (c.capitalPending ? { ...rest, capital: true } : rest))(c)));

  // läkning: en figur som inte rört sig eller anfallit den här rundan får tillbaka hälsa – HEAL_CITY på en egen
  // boning, HEAL_HOME inom en egen boningsgräns, och utanför bara om den är förskansad (HEAL; Gustafs beslut
  // 2026-12-05); sedan börjar en ny runda för spelarens figurer
  // Gustafs beslut 2026-12-18: vänligt sinnades och allierades gränser räknas som den egna
  const healsAt = owner => owner === seat || ["friendly", "allied"].includes(relationBetween(state, seat, owner));
  const home = new Set(state.cities.filter(c => healsAt(c.owner)).flatMap(c => cityTerritory(state.map, c)));
  // Gustafs beslut 2026-12-19: ingen läkning alls inom en fientlig gräns
  const hostile = new Set(state.cities
    .filter(c => c.owner !== seat && ["hostile", "war"].includes(relationBetween(state, seat, c.owner))).flatMap(c => cityTerritory(state.map, c)));
  const grid = gridOf(state.map);
  const cityTiles = new Set(state.cities.filter(c => c.owner === seat).map(c => grid.index(c.q, c.r)));
  const desert = [];   // egna enheter som öknen eller havet tog hälsa av: visas i ägarens nästa uppspelning
  next.units = next.units.map(u => {
    if (u.owner !== seat) return u;
    const { acted, ...rest } = u;
    const max = maxHp(u), tile = grid.index(u.q, u.r);
    if (!cityTiles.has(tile) && hazardFor(state, u, tile)) {
      const change = (!acted && u.fortify && home.has(tile) ? HEAL_HOME + HEAL : 0) - DESERT_DAMAGE;   // annars läker ingen där
      const hp = Math.min(max, unitHp(u) + change);
      if (change < 0) desert.push({ id: u.id, type: u.type, ...kindMark(u, state), at: [u.q, u.r], hp, max, ...(UNIT_TYPES[u.type]?.naval ? { sea: true, ...(hp <= 0 ? { cargo: state.units.filter(x => x.aboard === u.id).map(x => unitKind(x, state)) } : {}) } : {}) });
      return { ...rest, hp };
    }
    if (acted || max == null || unitHp(u) >= max) return rest;
    if (u.aboard != null) return rest;   // ombord: ingen läkning
    const i = grid.index(u.q, u.r);
    if (!UNIT_TYPES[u.type]?.naval && isSea(state.map.terrain[i])) return rest;   // i kanot eller eka: ingen läkning
    // Gustafs önskemål 2026-12-13: förskansning ger +1 utöver platsens läkning även på boningen och inom gränsen
    const extra = u.fortify && (cityTiles.has(i) || home.has(i)) ? HEAL : 0;
    // ett skepp i en egen hamn läker som en landenhet på en egen boning
    const inHarbor = UNIT_TYPES[u.type]?.naval && harborOwner(state, i) === seat;
    const heal = (cityTiles.has(i) || inHarbor ? HEAL_CITY : home.has(i) ? HEAL_HOME : u.fortify && !hostile.has(i) ? HEAL : 0) + extra;
    return { ...rest, hp: Math.min(max, unitHp(u) + heal) };
  });
  if (desert.some(x => x.hp <= 0)) next.units = next.units.filter(u => !desert.some(x => (x.id === u.id || x.id === u.aboard) && x.hp <= 0));   // lasten går under med skeppet

  // forskning: boningarnas storlek ger poäng; när de räcker får spelaren teknologin
  const research = Array.from({ length: state.settings.players }, (_, s) => playerResearch(state, s));
  const techs = Array.from({ length: state.settings.players }, (_, s) => playerTechs(state, s));
  let mine = { ...research[p], points: round1(research[p].points + researchPerRound(state.cities, p, speedFactor(state.settings), loose)) };
  let learned = null;
  if (mine.tech && TECHS[mine.tech] && TECHS[mine.tech].available !== false && mine.points >= techCost(mine.tech)
    && !techs[p].includes(mine.tech)) {
    learned = mine.tech;
    techs[p] = [...techs[p], mine.tech];
    // en resurs som försvinner med teknologin (flinta med Bronssmide): utrustningen av den försvinner från spelarens
    // enheter, färdig eller på väg (Gustafs beslut 2026-12-15)
    const goneRes = Object.keys(RESOURCES).filter(r => RESOURCES[r].hiddenBy === learned);
    const goneGear = Object.keys(EQUIPMENT).filter(g => goneRes.includes(EQUIPMENT[g].resource));
    // och spelarens förädlingar av resursen (flintgruvorna) tas bort (Gustafs önskemål 2026-12-15)
    const goneTiles = Object.keys(next.improvements ?? {}).filter(i => goneRes.includes(next.improvements[i]) && improvementOwner(next, Number(i)) === p);
    if (goneTiles.length) {
      const improvements = { ...next.improvements }, improvedFor = { ...(next.improvedFor ?? {}) };
      for (const i of goneTiles) { delete improvements[i]; delete improvedFor[i]; }
      next.improvements = improvements; next.improvedFor = improvedFor;
    }
    if (goneGear.length) next.units = next.units.map(u => {
      if (u.owner !== p || !goneGear.some(g => u.gear?.[g])) return u;
      const gear = Object.fromEntries(Object.entries(u.gear).filter(([g]) => !goneGear.includes(g)));
      const { gear: _g, ...rest } = u;
      return Object.keys(gear).length ? { ...rest, gear } : rest;
    });
    mine = { ...mine, tech: null, points: 0 };   // inget överskott
  }
  research[p] = mine;
  next.research = research;
  next.techs = techs;
  if (built.length) {
    const explored = new Set(state.explored[p]);
    for (const i of visibleTiles(next, p)) explored.add(i);
    next.explored = state.explored.map((e, s) => (s === p ? [...explored].sort((a, b) => a - b) : e));
  }
  const units = next.units.map(u => { if (u.owner !== nextSeat) return u; const { riverStep, viaRiver, ...rest } = u; return { ...rest, mp: maxMoves(u) }; });
  return {
    state: { ...next, units, currentSeat: nextSeat, turn },
    event: { type: "end_turn", seat, payload: { nextSeat, turn, ...(built.length ? { built } : {}), ...(improved.length ? { improved } : {}), ...(roadsBuilt.length ? { roads: roadsBuilt } : {}), ...(fortsBuilt.length ? { forts: fortsBuilt } : {}), ...(starved.length ? { starved } : {}), ...(cancelled.length ? { cancelled } : {}), ...(stalled.length ? { stalled } : {}), ...(razed.length ? { razed } : {}), ...(desert.length ? { desert } : {}), ...(learned ? { learned } : {}) } },
  };
}
