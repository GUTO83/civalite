// Det en spelare får se av partiet.
import { gridOf } from "./grid.js";
import { resourceVisible } from "./resources.js";
import { playerTechs, playerEra } from "./techs.js";
import { citySize, cityTerritory, isCapital } from "./territory.js";
import { visibleTiles } from "./sight.js";
import { harborOwner, harborShores } from "./structures.js";
import { looseCities, cityLinks } from "./connections.js";
import { resourceAmount } from "./cityresources.js";
import { reputationOf, relationBetween, allianceBlock, pactsMissing, jointTargets, openProposals, openCalls } from "./relations.js";
import { improvementOwner } from "./raze.js";
import { playerResearch, researchOffer } from "./research.js";
import { cityLabel } from "./founding.js";
import { kickVotesFor } from "./leaving.js";

// Det en spelare får se av partiet: utforskad terräng (övrigt är null), enheter och
// städer inom synhåll. Ingen seed. Det här är vad servern skickar till webbläsaren.
export function playerView(state, seat) {
  const visible = visibleTiles(state, seat);
  const explored = new Set(state.explored[seat]);
  for (const i of visible) explored.add(i);
  const grid = gridOf(state.map);
  const seen = o => visible.has(grid.index(o.q, o.r));
  // kartans form (rektangel som går runt, eller äldre sexhörning)
  const shape = state.map.width ? { width: state.map.width, height: state.map.height, wrapX: !!state.map.wrapX } : { radius: state.map.radius };
  return {
    rulesVersion: state.rulesVersion,
    seat,
    turn: state.turn,
    currentSeat: state.currentSeat,
    settings: state.settings,
    map: {
      ...shape,
      mapVersion: state.map.mapVersion,
      terrain: state.map.terrain.map((t, i) => (explored.has(i) ? t : null)),
      rivers: Object.fromEntries(Object.entries(state.map.rivers ?? {}).filter(([i]) => explored.has(Number(i)))),
      // resurser på utforskade rutor, utom de som kräver en teknologi spelaren inte har
      resources: Object.fromEntries(Object.entries(state.map.resources ?? {})
        .filter(([i, r]) => explored.has(Number(i)) && resourceVisible(r, playerTechs(state, seat)))),
      // förädlade rutor (som spelaren har utforskat och vars resurs spelaren ser)
      improvements: Object.fromEntries(Object.entries(state.improvements ?? {})
        .filter(([i, r]) => explored.has(Number(i)) && resourceVisible(r, playerTechs(state, seat)))),
      // hur mycket varje utvunnen ruta ger (syns först när rutan utvinns)
      amounts: Object.fromEntries(Object.entries(state.improvements ?? {})
        .filter(([i, r]) => explored.has(Number(i)) && resourceVisible(r, playerTechs(state, seat)))
        .map(([i, r]) => [i, resourceAmount(state, Number(i), r)])),
      // vilken av spelarens egna boningar en förädlad ruta ger sin resurs till (andras syns inte)
      improvedFor: Object.fromEntries(Object.entries(state.improvedFor ?? {})
        .filter(([, c]) => state.cities.some(x => x.id === c && x.owner === seat))),
      // vems en förädlad ruta är (andra spelares; behövs för att kunna förstöra den och varna, Gustafs beslut 2026-12-05)
      improvementOwners: Object.fromEntries(Object.keys(state.improvements ?? {})
        .filter(i => explored.has(Number(i)) && resourceVisible(state.improvements[i], playerTechs(state, seat)))
        .map(i => [i, improvementOwner(state, Number(i))]).filter(([, o]) => o != null && o !== seat)),
      // vägar på utforskade rutor (vem som byggt dem syns inte)
      roads: Object.fromEntries(Object.entries(state.roads ?? {}).filter(([i]) => explored.has(Number(i)))),
      lanes: Object.fromEntries(Object.entries(state.lanes ?? {}).filter(([i]) => explored.has(Number(i)))),   // sjövägar, som vägarna
      // ruiner efter förstörda förädlingar på utforskade rutor
      pillaged: Object.fromEntries(Object.entries(state.pillaged ?? {}).filter(([i]) => explored.has(Number(i)))),
      // lämningar efter förstörda fästningar och broar på utforskade rutor
      wrecks: Object.fromEntries(Object.entries(state.wrecks ?? {}).filter(([i]) => explored.has(Number(i)))),
      // hamnar på utforskade rutor, med ägaren (boningens ägare); pick: ägaren har inte valt sida än, då ritas hamnen inte för någon
      harbors: Object.fromEntries(Object.entries(state.harbors ?? {}).filter(([i]) => explored.has(Number(i)))
        .map(([i, h]) => [i, { ...(harborOwner(state, Number(i)) === seat ? { owner: seat, city: h.city } : { owner: harborOwner(state, Number(i)) }),
          ...(h.pick && harborShores(state, Number(i)).size > 1 ? { pick: true } : {}),
          ...(h.shore != null ? { shore: h.shore } : {}) }])),
      // träfästningar på utforskade rutor (hemboningen bara för egna, för resursanspråket)
      forts: Object.fromEntries(Object.entries(state.forts ?? {}).filter(([i]) => explored.has(Number(i)))
        .map(([i, f]) => [i, f.owner === seat ? f : { owner: f.owner, ...(f.kind ? { kind: f.kind } : {}), ...(f.hp != null ? { hp: f.hp } : {}) }])),   // hälsan också, som murens   // slaget syns för alla
      // broar: egna med anspråket (för resursen), andras på utforskade rutor bara med ägaren (för varningen om relationen)
      bridges: Object.fromEntries(Object.entries(state.bridges ?? {}).filter(([i, b]) => b.owner === seat || explored.has(Number(i)))
        .map(([i, b]) => [i, b.owner === seat ? b : { owner: b.owner, ...(b.kind ? { kind: b.kind } : {}) }])),   // slaget syns för alla
    },
    decoSalt: state.decoSalt,
    civs: state.civs,
    ...(state.bots?.length ? { bots: state.bots } : {}),   // platserna som datorn spelar
    ...(reputationOf(state, seat).length ? { reputation: reputationOf(state, seat) } : {}),   // det egna ryktet
    // civilisationer spelaren har upptäckt och relationen till dem
    contacts: (state.met?.[seat] ?? []).map(s => ({ seat: s, relation: relationBetween(state, seat, s), ...(state.eliminated?.includes(s) ? { out: true } : {}),
      ...(reputationOf(state, s).length ? { reputation: reputationOf(state, s) } : {}),   // titlarna i deras rykte
      // varför allians inte går (bara vid Vänlig)
      ...(relationBetween(state, seat, s) === "friendly" && allianceBlock(state, seat, s) ? { allianceBlock: allianceBlock(state, seat, s) } : {}),
      // Pakter: vilka av de två som saknar den, och vilka de kan förklara krig tillsammans
      ...(["friendly", "allied"].includes(relationBetween(state, seat, s))
        ? { pactsMissing: pactsMissing(state, seat, s), jointTargets: jointTargets(state, seat, s) } : {}),
      // deras relation med de andra civilisationer spelaren har mött (Gustafs önskemål 2026-12-14); null = de har inte mötts
      others: (state.met?.[seat] ?? []).filter(t => t !== s && !state.eliminated?.includes(t))
        .map(t => ({ seat: t, relation: (state.met?.[s] ?? []).includes(t) ? relationBetween(state, s, t) : null })) })),
    // egna boningar utan förbindelse med sätet (id); räknas här eftersom floden kan gå genom outforskad mark
    loose: looseCities(state, seat),
    links: cityLinks(state, seat),   // vilka egna boningar som kan handla
    eliminated: state.eliminated ?? [],   // spelare som är ute (har förlorat alla boningar)
    resigned: state.resigned ?? [],       // av dem: de som gett upp
    kick: kickVotesFor(state, seat),      // omröstningar om att kicka en spelare
    ...(state.winner != null ? { winner: state.winner } : {}),   // den som vunnit (bara en spelare kvar)
    // intagen boning där spelaren ska välja att ta över eller rasera (efter en vunnen närstrid)
    ...(state.pendingCapture?.seat === seat ? { pendingCapture: (({ q, r }) => ({ q, r }))(gridOf(state.map).coord(state.pendingCapture.tile)) } : {}),
    // val som väntar på att få effekt (avbruten vänlighet) och som rör spelaren
    pendingDiplomacy: (state.pendingDiplomacy ?? []).filter(d => d.from === seat || d.to === seat),
    // begäran till och från spelaren som väntar på svar
    proposals: openProposals(state).filter(p => p.from === seat || p.to === seat).map(({ id, from, to, choice, third }) => ({ id, from, to, choice, ...(third != null ? { third } : {}) })),
    // allianskallelser till spelaren (hedra alliansen?)
    calls: openCalls(state).filter(c => c.to === seat),
    // fri passage där spelaren är med (åt något håll)
    passage: Object.fromEntries(Object.entries(state.passage ?? {}).filter(([k]) => k.split(">").map(Number).includes(seat))),
    visible: [...visible].sort((a, b) => a - b),
    techs: playerTechs(state, seat),
    // varje spelares era (för boningarnas utseende, Gustafs önskemål 2026-12-15)
    eras: (state.techs ?? []).map((_, s) => playerEra(playerTechs(state, s), state.rulesVersion ?? 1)),
    research: playerResearch(state, seat),
    researchOptions: researchOffer(state, seat),   // de slumpade teknologierna spelaren kan välja mellan
    // andras enheter syns med sin hälsa (Gustafs beslut 2026-12-03), men inte hur mycket förflyttning de har kvar; en arbetare som förädlar
    // syns som arbetande (working), men inte vilken resurs det gäller; en förskansad figur syns som
    // förskansad (fortified), och en som just börjat som fortifying (dammoln)
    units: state.units.filter(seen).map(u => (u.owner === seat ? u
      : { id: u.id, owner: u.owner, type: u.type, q: u.q, r: u.r, ...(u.hp != null ? { hp: u.hp } : {}), ...(u.facing != null ? { facing: u.facing } : {}), ...(u.work ? { working: true } : {}),
        ...(u.aboard != null ? { aboard: u.aboard } : {}),   // står på en galärs däck (syns för alla)
        ...(u.raze ? { razing: true } : {}),   // bränner med en fackla (syns för alla som ser figuren, Gustafs önskemål 2026-12-07)
        // färdig utrustning syns för alla (yxan, hästen), men inte varifrån resursen kommer
        ...(Object.values(u.gear ?? {}).some(v => v.ready) ? { gear: Object.fromEntries(Object.entries(u.gear).filter(([, v]) => v.ready).map(([g]) => [g, { ready: true }])) } : {}),
        ...(u.fortify === "done" ? { fortified: true } : {}),
        // en figur som börjat förskansa sig syns som upptagen (dammoln), men får inte bonusen förrän den är klar (Gustafs önskemål 2026-12-06)
        ...(u.fortify === "pending" ? { fortifying: true } : {}) })),
    // ruiner efter raserade boningar, på rutor spelaren känner till
    ruins: Object.fromEntries(Object.entries(state.ruins ?? {}).filter(([i]) => explored.has(Number(i)))),
    // andras boningar syns med namn, storlek, område och byggnader (pallisaden syns på kartan), men inte vad de har samlat
    // andras boningar (och därmed gränser) syns på utforskade rutor, även i dunklet utom sikt (Gustafs beslut 2026-12-05)
    cities: state.cities.filter(c => c.owner === seat || explored.has(grid.index(c.q, c.r))).map(c => (c.owner === seat ? { ...c, name: cityLabel(state, c) }
      : { id: c.id, owner: c.owner, name: cityLabel(state, c), q: c.q, r: c.r, size: citySize(c), territory: cityTerritory(state.map, c),
        ...(isCapital(state.cities, c) ? { capital: true } : {}),
        ...(c.buildings?.length ? { buildings: c.buildings } : {}),
        ...(c.wallHp != null ? { wallHp: c.wallHp } : {}) })),   // murens hälsa syns för alla, som enheternas
    // gränser på utforskade rutor för andras boningar vars ruta spelaren inte känner till (Claudes rättelse 2026-12-10):
    // servern förklarar krig när man går in där, så varningen och gränslinjen behöver dem. Bara ägaren och rutorna.
    foreignBorders: state.cities.filter(c => c.owner !== seat && !explored.has(grid.index(c.q, c.r)))
      .map(c => ({ owner: c.owner, tiles: cityTerritory(state.map, c).filter(i => explored.has(i)) })).filter(b => b.tiles.length),
  };
}
