// Civalite: servern. Alla anrop från webbläsaren går hit; tabellerna är låsta för direkt åtkomst.
// Reglerna kommer från src/shared, samma kod som webbläsaren använder.
//
// Anrop: POST { action, ...data } med spelarens inloggning (Authorization: Bearer <token>).
//   create_game { settings: { shape, size, players, speed, tempo } }  -> { code }   (en lobby; världen skapas när spelet startar)
//   get_game    { code }                                 -> { game, seat, view, replay? }  (eller { game, notPlayer: true })
//               replay: andras drag sedan spelarens förra tur, det hen kunde se (bara när det är hens tur)
//               med watch: en datorspelares plats: dess vy i stället (watching: true), bara när man är ensam människa i spelet
//   join_game   { code }                                 -> { code }
//   choose_civ  { code, civ }                            -> { code }   (i lobbyn, unik per spel)
//   choose_color { code, color }                         -> { code }   (i lobbyn, en av PLAYER_COLORS, unik per spel)
//   rename_player { code, name }                         -> { code }   (i lobbyn: spelarens namn, unikt per spel)
//   add_bot     { code }                                 -> { code }   (i lobbyn: värden sätter en datorspelare på första lediga plats;
//                                                                       choose_civ { code, civ, seat } byter dess civilisation, kick_player tar bort den)
//   start_game  { code }                                 -> { code }   (bara den som skapade spelet, när alla valt civilisation;
//                                                                       skapar världen och lottar startplatserna)
//   move        { code, unitId, q, r }                   -> samma som get_game
//   found_city  { code, unitId }                         -> samma som get_game   (bosättaren anlägger en boning)
//   rename_city { code, cityId, name }                   -> samma som get_game   (döp om en egen boning)
//   set_build   { code, cityId, build }                  -> samma som get_game   (vad boningen bygger: "warrior", "worker", "settler" eller null)
//   disband     { code, unitId }                         -> samma som get_game   (enheten upplöses)
//   cancel_work { code, unitId }                         -> samma som get_game   (arbetarens pågående arbete avbryts)
//   set_capital { code, cityId }                         -> samma som get_game   (flytta sätet dit när nästa tur börjar; null ångrar)
//   improve     { code, unitId, resource }               -> samma som get_game   (arbetaren börjar förädla sin ruta)
//   attack      { code, unitId, q, r }                   -> samma som get_game   (anfall en fiende på en granne-ruta)
//   expand_border { code, cityId, q, r }                 -> samma som get_game   (boningen utökar sin gräns med rutan)
//   build_road  { code, unitId, kind? }                  -> samma som get_game   (arbetaren börjar bygga väg på sin ruta; kind "stone": stenbro)
//   fortify     { code, unitId }                         -> samma som get_game   (figuren förskansar sig eller vilar; klar när ägarens nästa tur börjar)
//   skip        { code, unitId }                         -> samma som get_game   (stå över: alla förflyttningspoäng går åt)
//   diplomacy   { code, other, choice, third? }          -> samma som get_game   (val i dialogrutan; ändrar relationen; third: gemensamt krig)
//   respond     { code, proposalId, accept }             -> samma som get_game   (svar på en begäran i diplomatin)
//   answer_call { code, callId, accept }                 -> samma som get_game   (hedra alliansen: krig mot den allierades fiende)
//   move: { code, unitId, q, r, choice? }  choice "take"/"raze" när figuren går in i en annan spelares boning
//   trade       { code, cityId, toId, resource, count?, end? }   -> samma som get_game   (handelsväg till en annan egen boning; end: avsluta den)
//   transfer    { code, unitId, cityId }                 -> samma som get_game   (arbetaren får boningen som hemboning)
//   equip       { code, unitId, item }                   -> samma som get_game   (flintyxa eller häst; tar 1 av resursen från hemboningen)
//   set_research { code, tech }                          -> samma som get_game   (vad spelaren forskar på, eller null)
//   choose_capture { code, choice }                      -> samma som get_game   ("take"/"raze": intagen boning efter vunnen närstrid;
//                                                                       inga andra drag tas emot förrän spelaren valt)
//   pillage     { code, unitId }                         -> samma som get_game   (stridande figur börjar bränna en annan spelares utvinning på sin ruta; klart om en runda)
//   destroy_fort { code, unitId }                        -> samma som get_game   (förstör träfästningen figuren står på; klar nästa tur)
//   destroy_harbor { code, unitId }                      -> samma som get_game   (förstör hamnen figuren står på; klar nästa tur)
//   destroy_bridge { code, unitId }                      -> samma som get_game   (figuren börjar bränna bron den står på; klart om en runda)
//   revoke      { code, cityId, claim }                  -> samma som get_game   (återkalla ett resursanspråk: { kind: "gear", unitId, item } |
//                                                                       { kind: "building", building } | { kind: "fort", tile })
//   build_fort  { code, unitId, kind? }                  -> samma som get_game   (arbetaren börjar bygga en träfästning, kind "stone": stenfästning)
//   repair_fort { code, unitId }                         -> samma som get_game   (arbetaren börjar laga den egna fästningen den står på)
//   build_lane  { code, unitId }                         -> samma som get_game   (arbetaren börjar anlägga en sjöväg på sin vattenruta)
//   build_harbor { code, unitId }                        -> samma som get_game   (arbetaren börjar bygga en hamn)
//   harbor_shore { code, tile, q, r }                    -> samma som get_game   (landrutan den färdiga hamnens brygga går ut från)
//   end_turn    { code }                                 -> samma som get_game
//   resign      { code }                                 -> samma som get_game   (spelaren ger upp: ute, boningarna blir ruiner; även utanför sin tur)
//   close_game  { code }                                 -> { closed: true }   (vinnaren stänger ett avslutat spel: det raderas)
//   mark_seen   { code, seen: { techs, diplomacy, replay } } -> { ok }   (vad spelaren fått visat, delas mellan enheterna)
//   vote_kick   { code, seat, yes }                      -> samma som get_game   (röstar om att kicka en spelare ur ett pågående spel;
//                                                                       den första ja-rösten startar omröstningen; även utanför sin tur)
//   kick_player { code, seat, name }                     -> { ok }   (värden kickar en spelare ur lobbyn; hen kan inte gå med igen)
//   player_info { code, seat } eller {}                  -> { name, createdAt, games, turnTime }   (rutan när man trycker på ett namn i lobbyn;
//                                                                       utan kod: det egna kontot, från startsidan)
//   my_games    {}                                       -> { games: [...] }
//   push_key    {}                                       -> { publicKey }   (serverns publika nyckel för webbnotiser)
//   push_subscribe { subscription, device? }                      -> { ok: true }    (webbläsarens prenumeration: { endpoint, keys: { p256dh, auth } })
//   push_unsubscribe { endpoint }                        -> { ok: true }
//   account_status {}                                    -> { name, turnTimes }   (spelarkontot den här enheten är inloggad på, eller null;
//                                                                       turnTimes { tempo: { seconds, count } }: snittid per drag för varje speltempo)
//   account_create { name, pin }                         -> { name }   (nytt spelarkonto; enheten loggas in på det)
//   account_login  { name, pin }                         -> { name }
//   account_logout {}                                    -> { name: null }
//   Alla andra anrop kräver ett spelarkonto (annars 403 med needLogin: true).
//   (rubriken x-remind-secret)                           -> { sent }   (påminnelser; anropas var 15:e minut av pg_cron, ingen inloggning)
// Webbnotiser (Gustafs önskemål 2026-12-08): när turen går över skickas en notis till den vars tur det blir, och bara till hen
// (inte till den som nyss spelade). Sändningen sker i bakgrunden och får aldrig stoppa draget.

import { createClient } from "npm:@supabase/supabase-js@2.119.1";
import webpush from "npm:web-push@3.6.7";
import { createGame, checkSettings, applyMove, foundCity, renameCity, setCityBuild, setCapital, startTrade, endTrade, cancelWork, disbandUnit, startImprove, startRoad, startLane, startFortify, skipUnit, pillage, startFort, startRepair, startHarbor, chooseHarborShore, destroyStructure, revokeClaim, equipUnit, transferUnit, applyDiplomacy, respondProposal, answerCall, chooseCapture, resign, voteKick, settleKicks, expandBorder, setResearch, endTurn, updateContacts, playerView, replayFor, REPLAY_TYPES, PLAYER_COLORS } from "../../../src/shared/game.js";
import { CIVS } from "../../../src/shared/civs.js";
import { cleanPlayerName, DEFAULT_TEMPO, turnSeconds, gameTurnTime, playerStats, mergeSeen } from "../../../src/shared/players.js";
import { applyAttack } from "../../../src/shared/combat.js";
import { playBots, gameEnded, humansLeft } from "../../../src/shared/bot.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class UserError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Datorspelarna (Gustafs beslut 2026-12-25) har inget spelarkonto och därför ingen rad i game_players. De står i spelets inställningar,
// settings.bots = [{ seat, name, civ, color }], och loadGame lägger dem bland spelarna med user_id null. Servern gör deras turer direkt
// efter människans drag (playAction). De får inga notiser och syns inte i turloggen eller statistiken.
const isBotPlayer = (p: any) => p.user_id == null;
const withBots = (players: any[], settings: any) =>
  [...players, ...(settings?.bots ?? []).map((b: any) => ({ ...b, user_id: null, seen: null }))].sort((a, b) => a.seat - b.seat);
// Sparar lobbyns datorspelare; false om lobbyn ändrades samtidigt (games.version)
async function saveBots(game: any, bots: any[]) {
  const { data, error } = await db.from("games").update({ settings: { ...game.settings, bots }, version: game.version + 1 })
    .eq("id", game.id).eq("status", "lobby").eq("version", game.version).select("id");
  if (error) throw error;
  return !!data?.length;
}

const randomU32 = () => crypto.getRandomValues(new Uint32Array(1))[0];

// Spelkod: fyra tecken utan förväxlingsbara (0/O, 1/I/L)
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => CODE_CHARS[b % CODE_CHARS.length]).join("");

async function createGameAction(userId: string, body: any, playerName: string) {
  const s = body?.settings ?? {};
  const settings = { shape: String(s.shape), size: String(s.size), players: Number(s.players), speed: String(s.speed ?? "medium"),
    tempo: String(s.tempo ?? DEFAULT_TEMPO) };
  try {
    checkSettings(settings);
  } catch (e) {
    throw new UserError((e as Error).message);
  }

  // Spara lobbyn; ny kod om den råkar vara upptagen. Världen finns inte förrän spelet startar.
  let game = null;
  for (let attempt = 0; attempt < 6 && !game; attempt++) {
    const { data, error } = await db.from("games").insert({
      code: randomCode(),
      status: "lobby",
      settings,
      state: null,
      turn: 1,
      current_seat: 0,
      created_by: userId,
    }).select("id, code").single();
    if (error && error.code !== "23505") throw error;   // 23505 = koden finns redan
    game = data;
  }
  if (!game) throw new Error("Kunde inte skapa en spelkod");

  const { error: playerError } = await db.from("game_players").insert({
    game_id: game.id, user_id: userId, seat: 0, name: playerName, color: PLAYER_COLORS[0],
  });
  if (playerError) {
    await db.from("games").delete().eq("id", game.id);
    throw playerError;
  }
  await db.from("game_events").insert({ game_id: game.id, turn: 1, seat: 0, type: "create_game", payload: { settings } });
  return { code: game.code };
}

// Spelet och spelarna hämtas i ett anrop (2026-12-22, docs/prestanda.md)
async function loadGame(codeInput: unknown) {
  const code = String(codeInput ?? "").trim().toUpperCase();
  const { data, error } = await db.from("games")
    .select("id, code, status, settings, state, turn, current_seat, created_by, version, turn_started_at, game_players(seat, name, color, civ, user_id, seen)")
    .eq("code", code).order("seat", { referencedTable: "game_players" }).maybeSingle();
  if (error) throw error;
  if (!data) throw new UserError("Det finns inget spel med koden " + code, 404);
  const { game_players: people, ...game } = data;
  return { game, players: withBots(people, game.settings) };
}

// Spelet börjar hämtas samtidigt som spelarkontot. Åtgärden tar det med takeGame, först när kontot är klart; bara en gång,
// så att ett nytt försök läser om spelet
const early = new WeakMap<object, ReturnType<typeof loadGame>>();
function loadEarly(body: any) {
  if (typeof body?.code !== "string") return;
  const game = loadGame(body.code);
  game.catch(() => {});   // felet visas när åtgärden tar spelet
  early.set(body, game);
}
function takeGame(body: any) {
  const game = early.get(body);
  if (!game) return loadGame(body?.code);
  early.delete(body);
  return game;
}

// Snittid per drag i spelet för varje spelare (Gustafs önskemål 2026-12-18): { konto: { seconds, count } }. Loggen ändras bara när
// turen går över, så summorna hålls i minnet en stund (sidan frågar var femte sekund medan man väntar).
const turnSums = new Map<string, { at: number; sums: Map<string, { total: number; count: number }> }>();
async function gameTurnTimes(game: any, players: any[]) {
  if (game.status !== "active") return {};
  const key = `${game.id}|${game.turn}|${game.current_seat}`;
  let hit = turnSums.get(key);
  if (!hit || Date.now() - hit.at > 60000) {
    let data: any[];
    try { data = await turnLogRows("game_code", game.code); }
    catch (e) { console.error("snittid:", e); return {}; }   // får aldrig stoppa spelet
    const sums = new Map<string, { total: number; count: number }>();
    for (const r of data) {
      const seconds = turnSeconds(game.settings?.tempo, Date.parse(r.started_at), Date.parse(r.ended_at));
      if (seconds == null) continue;   // gjort helt på natten
      const s = sums.get(r.account_id) ?? { total: 0, count: 0 };
      s.total += seconds;
      s.count++;
      sums.set(r.account_id, s);
    }
    if (turnSums.size > 200) turnSums.clear();
    turnSums.set(key, hit = { at: Date.now(), sums });
  }
  const out: Record<string, any> = {};
  for (const p of players) {
    if (isBotPlayer(p)) continue;
    const s = hit.sums.get(p.user_id) ?? { total: 0, count: 0 };
    const running = p.seat === game.current_seat && game.turn_started_at ? turnSeconds(game.settings?.tempo, Date.parse(game.turn_started_at), Date.now()) : null;
    const t = gameTurnTime(s.total, s.count, running);
    if (t) out[p.user_id] = t;
  }
  return out;
}

const publicGame = (game: any, players: any[], times: Record<string, any> = {}) => ({
  code: game.code,
  hostSeat: players.find(p => p.user_id === game.created_by)?.seat ?? 0,
  status: game.status,
  settings: game.settings,
  turn: game.turn,
  currentSeat: game.current_seat,
  turnStartedAt: game.turn_started_at ?? null,   // när turen gick över till den som har den nu (rutan "Väntar på")
  players: players.map(p => ({ seat: p.seat, name: p.name, color: p.color, civ: p.civ, ...(isBotPlayer(p) ? { bot: true } : {}), ...(times[p.user_id] ? { turnTime: times[p.user_id] } : {}) })),
});

async function getGameAction(userId: string, body: any) {
  const { game, players } = await takeGame(body);
  const me = players.find(p => p.user_id === userId);
  // Den som inte är med får bara veta om det går att gå med; den som värden just kickat får veta det en gång
  if (!me) {
    const { data: kick } = await db.from("game_kicks").delete().eq("game_id", game.id).eq("user_id", userId).select("user_id");
    return { game: publicGame(game, players), notPlayer: true, ...(kick?.length ? { kicked: true } : {}),
      ...(game.status === "lobby" && await isBanned(game.id, userId) ? { banned: true } : {}) };
  }
  // se en datorspelares karta, för att prova den (Gustafs önskemål 2026-12-25). Bara i spel utan andra människor: där luras ingen
  if (body?.watch != null) {
    const bot = players.find(p => p.seat === Number(body.watch));
    if (!game.state || !bot || !isBotPlayer(bot) || players.filter(p => !isBotPlayer(p)).length > 1)
      throw new UserError("Du kan bara se en AI-spelares karta när du är den enda människan i spelet", 403);
    return { game: publicGame(game, players), seat: bot.seat, view: playerView(game.state, bot.seat), watching: true };
  }
  // kickad ur ett pågående spel (omröstningen): beskedet en gång, sedan kan hen titta på spelet som den som gett upp
  if (game.state?.eliminated?.includes(me.seat)) {
    const { data: kick } = await db.from("game_kicks").delete().eq("game_id", game.id).eq("user_id", userId).select("user_id");
    if (kick?.length) return { game: publicGame(game, players), notPlayer: true, kicked: true, inactive: true };
  }
  await db.from("game_players").update({ last_seen_at: new Date().toISOString() }).eq("game_id", game.id).eq("user_id", userId);

  const replay = game.status === "active" && game.current_seat === me.seat ? await loadReplay(game.id, me.seat) : undefined;
  const view = game.state ? playerView(game.state, me.seat) : null;   // i lobbyn finns ingen värld än
  return { game: publicGame(game, players, await gameTurnTimes(game, players)), seat: me.seat, view, replay, seen: me.seen ?? null };
}

// Rutor och uppspelningar som spelaren fått visade, så att de inte kommer igen på en annan enhet (Gustafs önskemål 2026-12-19)
async function markSeenAction(userId: string, body: any) {
  const { game, players } = await takeGame(body);
  const me = players.find(p => p.user_id === userId);
  if (!me) throw new UserError("Du är inte med i det här spelet", 403);
  const { error } = await db.from("game_players").update({ seen: mergeSeen(me.seen, body?.seen) }).eq("game_id", game.id).eq("user_id", userId);
  if (error) throw error;
  return { ok: true };
}

// Andras drag sedan spelaren senast avslutade sin tur (eller sedan spelet startade)
async function loadReplay(gameId: string, seat: number) {
  const { data: last, error } = await db.from("game_events").select("id")
    .eq("game_id", gameId).eq("seat", seat).eq("type", "end_turn").order("id", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  let query = db.from("game_events").select("id, seat, type, payload").eq("game_id", gameId).in("type", REPLAY_TYPES);
  // andras drag, och spelarens eget senaste turslut (där kan en förstörelse hos spelaren ha blivit klar; replayFor)
  query = last ? query.gte("id", last.id).or(`seat.neq.${seat},id.eq.${last.id}`) : query.neq("seat", seat);
  const { data: events, error: eErr } = await query.order("id").limit(500);
  if (eErr) throw eErr;
  return replayFor(events, seat);
}

// Kickad ur lobbyn av värden: kan inte gå med i spelet igen (Gustafs beslut 2026-12-19). Händelsen kick_player minns kontot;
// game_kicks håller bara beskedet och töms när det har visats.
async function isBanned(gameId: string, userId: string) {
  const { data, error } = await db.from("game_events").select("id")
    .eq("game_id", gameId).eq("type", "kick_player").eq("payload->>user", userId).limit(1);
  if (error) throw error;
  return data.length > 0;
}

// Gå med i ett spel som väntar på spelare (lobbyn). Får den första lediga platsen.
async function joinGameAction(userId: string, body: any, playerName: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { game, players } = await takeGame(body);
    if (players.some(p => p.user_id === userId)) return { code: game.code };
    if (game.status !== "lobby") throw new UserError("Spelet har redan börjat");
    if (await isBanned(game.id, userId)) throw new UserError("Värden har kickat dig, så du kan inte gå med i det här spelet igen", 403);
    const total = game.settings.players;
    const taken = new Set(players.map(p => p.seat));
    const seat = [...Array(total).keys()].find(s => !taken.has(s));
    if (seat === undefined) throw new UserError("Spelet är fullt");

    const { error } = await db.from("game_players").insert({
      // första lediga färgen (någon kan ha valt platsens färg i lobbyn, Gustafs önskemål 2026-12-12)
      game_id: game.id, user_id: userId, seat, name: playerName,
      color: [PLAYER_COLORS[seat], ...PLAYER_COLORS].find(c => !players.some(p => p.color === c)) ?? PLAYER_COLORS[seat],
    });
    if (error?.code === "23505") continue;   // någon annan tog platsen samtidigt: försök igen
    if (error) throw error;

    // Startade spelet precis innan vi kom in, utan oss? Då tar vi bort platsen igen.
    const { data: now } = await db.from("games").select("status, settings").eq("id", game.id).single();
    if (now && now.status !== "lobby" && seat >= now.settings.players) {
      await db.from("game_players").delete().eq("game_id", game.id).eq("user_id", userId);
      throw new UserError("Spelet har redan börjat");
    }
    if (now?.settings?.bots?.some((b: any) => b.seat === seat)) {   // värden satte en datorspelare där samtidigt: en annan plats
      await db.from("game_players").delete().eq("game_id", game.id).eq("user_id", userId);
      continue;
    }
    await db.from("game_events").insert({ game_id: game.id, turn: game.turn, seat, type: "join_game", payload: {} });
    return { code: game.code };
  }
  throw new UserError("Kunde inte gå med, försök igen");
}

// Värden lägger till en datorspelare på första lediga plats (Gustafs beslut 2026-12-25): så många det finns plats för, med slumpad civilisation
async function addBotAction(userId: string, body: any) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { game, players } = await takeGame(body);
    if (game.created_by !== userId) throw new UserError("Bara värden kan lägga till en AI-spelare", 403);
    if (game.status !== "lobby") throw new UserError("Spelet har redan börjat");
    const seat = [...Array(game.settings.players).keys()].find(s => !players.some(p => p.seat === s));
    if (seat === undefined) throw new UserError("Spelet är fullt");
    const free = Object.keys(CIVS).filter(c => !players.some(p => p.civ === c));
    let n = 1;
    while (players.some(p => p.name === `AI ${n}`)) n++;
    const bot = { seat, name: `AI ${n}`, civ: free[randomU32() % free.length],
      color: [PLAYER_COLORS[seat], ...PLAYER_COLORS].find(c => !players.some(p => p.color === c)) ?? PLAYER_COLORS[seat] };
    const bots = game.settings.bots ?? [];
    if (!(await saveBots(game, [...bots, bot]))) continue;   // lobbyn ändrades samtidigt: försök igen
    // tog en människa platsen precis innan? Då får hen den, och datorspelaren en annan
    const { data: taken, error } = await db.from("game_players").select("seat").eq("game_id", game.id).eq("seat", seat);
    if (error) throw error;
    if (taken.length) { await saveBots({ ...game, version: game.version + 1 }, bots); continue; }
    return { code: game.code };
  }
  throw new UserError("Kunde inte lägga till en AI-spelare, försök igen");
}

// Välj civilisation i lobbyn (värden också åt en datorspelare: seat). En civilisation kan bara tas av en spelare per spel.
async function chooseCivAction(userId: string, body: any) {
  const civ = String(body?.civ ?? "");
  if (!CIVS[civ as keyof typeof CIVS]) throw new UserError("Okänd civilisation");
  const { game, players } = await takeGame(body);
  const me = players.find(p => p.user_id === userId);
  if (!me) throw new UserError("Du är inte med i det här spelet", 403);
  if (game.status !== "lobby") throw new UserError("Spelet har redan börjat");
  const target = body?.seat == null ? me : players.find(p => p.seat === Number(body.seat));
  if (!target || (target !== me && !(isBotPlayer(target) && game.created_by === userId))) throw new UserError("Du kan inte välja civilisation åt den spelaren", 403);
  const other = players.find(p => p.civ === civ && p !== target);
  if (other && (isBotPlayer(target) || isBotPlayer(other))) throw new UserError(`${CIVS[civ as keyof typeof CIVS].name} är redan vald av ${other.name}`);
  if (isBotPlayer(target)) {
    if (!(await saveBots(game, game.settings.bots.map((b: any) => (b.seat === target.seat ? { ...b, civ } : b))))) throw new UserError("Lobbyn ändrades samtidigt, försök igen", 409);
    return { code: game.code };
  }
  const { error } = await db.from("game_players").update({ civ }).eq("game_id", game.id).eq("user_id", userId);
  if (error?.code === "23505") {
    const taker = players.find(p => p.civ === civ);
    throw new UserError(`${CIVS[civ as keyof typeof CIVS].name} är redan vald${taker ? " av " + taker.name : ""}`);
  }
  if (error) throw error;
  return { code: game.code };
}

// Välj färg i lobbyn (Gustafs önskemål 2026-12-12): en av spelarfärgerna, som ingen annan i spelet har.
async function chooseColorAction(userId: string, body: any) {
  const color = String(body?.color ?? "");
  if (!PLAYER_COLORS.includes(color)) throw new UserError("Okänd färg");
  const { game, players } = await takeGame(body);
  const me = players.find(p => p.user_id === userId);
  if (!me) throw new UserError("Du är inte med i det här spelet", 403);
  if (game.status !== "lobby") throw new UserError("Spelet har redan börjat");
  const taker = players.find(p => p.color === color && p.user_id !== userId);
  if (taker) throw new UserError(`Färgen är redan vald av ${taker.name}`);
  const { error } = await db.from("game_players").update({ color }).eq("game_id", game.id).eq("user_id", userId);
  if (error) throw error;
  return { code: game.code };
}

// Spelarkonton (Gustafs önskemål 2026-12-09): spelarnamn och fyrsiffrig kod. Varje enhet loggar in anonymt hos
// Supabase; account_sessions kopplar den anonyma inloggningen till ett konto, så att alla enheter som loggat in på
// kontot är samma spelare. Spelen och notiserna hör till kontot: userId i resten av funktionen är kontots id.
// Claudes val: fem fel i rad spärrar kontot i 15 minuter; koden lagras som PBKDF2-SHA256 med salt.
const PIN_TRIES = 5, PIN_LOCK_MIN = 15;
const nameKey = (name: string) => name.toLocaleLowerCase("sv");
function checkName(raw: unknown) {
  const name = cleanPlayerName(raw);
  if ([...name].length < 2) throw new UserError("Spelarnamnet behöver minst två tecken");
  return name;
}
function checkPin(raw: unknown) {
  const pin = String(raw ?? "");
  if (!/^\d{4}$/.test(pin)) throw new UserError("Koden ska vara fyra siffror");
  return pin;
}
async function hashPin(pin: string, salt: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
async function accountFor(authId: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await db.from("account_sessions").select("account_id, accounts(name)").eq("user_id", authId).maybeSingle();
  if (error) throw error;
  return data ? { id: data.account_id, name: (data as any).accounts?.name ?? "" } : null;
}
async function linkSession(authId: string, accountId: string) {
  const { error } = await db.from("account_sessions").upsert({ user_id: authId, account_id: accountId }, { onConflict: "user_id" });
  if (error) throw error;
}
async function accountCreateAction(authId: string, body: any) {
  const name = checkName(body?.name), pin = checkPin(body?.pin);
  const salt = crypto.randomUUID();
  const { data, error } = await db.from("accounts")
    .insert({ name, name_key: nameKey(name), pin_salt: salt, pin_hash: await hashPin(pin, salt) }).select("id, name").single();
  if (error?.code === "23505") throw new UserError(`Spelarnamnet ${name} är redan taget`);
  if (error) throw error;
  await linkSession(authId, data.id);
  return { name: data.name };
}
async function accountLoginAction(authId: string, body: any) {
  const name = checkName(body?.name), pin = checkPin(body?.pin);
  const { data: acc, error } = await db.from("accounts").select("*").eq("name_key", nameKey(name)).maybeSingle();
  if (error) throw error;
  if (!acc) throw new UserError("Fel spelarnamn eller kod");
  const lockedFor = acc.locked_until ? Date.parse(acc.locked_until) - Date.now() : 0;
  if (lockedFor > 0) throw new UserError(`För många felaktiga försök. Försök igen om ${Math.ceil(lockedFor / 60000)} min.`, 429);
  if (await hashPin(pin, acc.pin_salt) !== acc.pin_hash) {
    const failed = (acc.failed ?? 0) + 1, lock = failed >= PIN_TRIES;
    await db.from("accounts").update(lock ? { failed: 0, locked_until: new Date(Date.now() + PIN_LOCK_MIN * 60000).toISOString() } : { failed }).eq("id", acc.id);
    throw new UserError(lock ? `För många felaktiga försök. Försök igen om ${PIN_LOCK_MIN} min.` : "Fel spelarnamn eller kod");
  }
  if (acc.failed || acc.locked_until) await db.from("accounts").update({ failed: 0, locked_until: null }).eq("id", acc.id);
  await linkSession(authId, acc.id);
  return { name: acc.name };
}
async function accountLogoutAction(authId: string) {
  const { error } = await db.from("account_sessions").delete().eq("user_id", authId);
  if (error) throw error;
  return { name: null };
}

// Värden startar spelet med dem som gått med. Därefter kan ingen fler gå med.
async function startGameAction(userId: string, body: any) {
  const { game } = await takeGame(body);
  if (game.created_by !== userId) throw new UserError("Bara den som skapade spelet kan starta det", 403);
  if (game.status !== "lobby") throw new UserError("Spelet har redan börjat");

  // Stäng lobbyn först, så att ingen hinner gå med under tiden; läs sedan vilka som är med
  const { data: closed, error } = await db.from("games").update({ status: "active" })
    .eq("id", game.id).eq("status", "lobby").select("id, settings");
  if (error) throw error;
  if (!closed?.length) throw new UserError("Spelet har redan börjat");
  const { data: people, error: pErr } = await db.from("game_players").select("seat, civ, color, user_id").eq("game_id", game.id).order("seat");
  if (pErr) throw pErr;
  const players = withBots(people, closed[0].settings);
  // valde en människa samma civilisation eller färg i samma ögonblick som datorspelaren fick den: datorspelaren byter
  for (const b of players.filter(isBotPlayer)) {
    const others = players.filter(p => p !== b);
    if (others.some(p => p.civ === b.civ)) b.civ = Object.keys(CIVS).find(c => !others.some(p => p.civ === c));
    if (others.some(p => p.color === b.color)) b.color = PLAYER_COLORS.find(c => !others.some(p => p.color === c)) ?? b.color;
  }
  const count = players.length;
  const problem = count < 2 ? "Minst två spelare behövs för att starta"
    : players.some(p => !p.civ) ? "Alla spelare måste välja civilisation först" : null;
  if (problem) {
    await db.from("games").update({ status: "lobby" }).eq("id", game.id);
    throw new UserError(problem);
  }

  // Platserna numreras om utan luckor: tillståndet räknar spelarna 0, 1, 2 …, och någon kan ha lämnat en plats i mitten (kickad ur lobbyn)
  for (const [seat, p] of players.entries()) {
    if (p.seat === seat) continue;
    const { error: sErr } = isBotPlayer(p) ? { error: null } : await db.from("game_players").update({ seat }).eq("game_id", game.id).eq("user_id", p.user_id);
    if (sErr) {
      await db.from("games").update({ status: "lobby" }).eq("id", game.id);
      throw sErr;
    }
    p.seat = seat;
  }

  // Skapa världen för just de här spelarna och lotta startplatserna
  let state;
  try {
    const { bots: _bots, ...settings } = game.settings;
    state = createGame({ settings: { ...settings, players: count }, seed: randomU32(), decoSalt: randomU32(), civs: players.map(p => p.civ),
      bots: players.filter(isBotPlayer).map(p => p.seat) } as any);
  } catch (e) {
    await db.from("games").update({ status: "lobby" }).eq("id", game.id);
    throw new UserError((e as Error).message);
  }
  const bots = players.filter(isBotPlayer).map(({ seat, name, civ, color }) => ({ seat, name, civ, color }));
  const { error: uErr } = await db.from("games").update({
    state, settings: { ...state.settings, ...(bots.length ? { bots } : {}) }, turn: state.turn, current_seat: state.currentSeat,
    turn_started_at: new Date().toISOString(),   // klockan för spelets första tur börjar när spelet startar (Gustafs önskemål 2026-12-18)
  }).eq("id", game.id);
  if (uErr) throw uErr;
  await db.from("game_events").insert({ game_id: game.id, turn: state.turn, seat: null, type: "start_game", payload: { players: count } });
  // alla utom värden får en notis om att spelet har startat; den som börjar får veta det i samma notis (Gustafs önskemål 2026-12-19)
  for (const p of players) if (p.user_id !== userId && !isBotPlayer(p)) inBackground(notifyStart(p.user_id, game.code, p.seat === state.currentSeat));
  return { code: game.code };
}

// ---- Drag under spelet ----

// ---- Webbnotiser ----

// Serverns nyckelpar (VAPID) ligger i den låsta tabellen push_config och skapas första gången det behövs.
let vapid: { publicKey: string; privateKey: string } | null = null;
async function vapidKeys() {
  if (vapid) return vapid;
  const read = async () => {
    const { data, error } = await db.from("push_config").select("public_key, private_key").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data ? { publicKey: data.public_key, privateKey: data.private_key } : null;
  };
  let keys = await read();
  if (!keys) {
    const k = webpush.generateVAPIDKeys();
    // två samtidiga anrop: den första vinner, och båda läser sedan samma par
    await db.from("push_config").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
    keys = await read();
    if (!keys) throw new Error("Kunde inte skapa nycklar för notiser");
  }
  return (vapid = keys);
}

async function pushKeyAction() {
  return { publicKey: (await vapidKeys()).publicKey };
}

async function pushSubscribeAction(userId: string, body: any) {
  const s = body?.subscription, endpoint = String(s?.endpoint ?? ""), p256dh = String(s?.keys?.p256dh ?? ""), auth = String(s?.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 2000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100)
    throw new UserError("Ogiltig prenumeration");
  // enhetens id: en ny prenumeration från samma enhet ersätter den gamla, annars kan samma telefon få dubbla notiser (2026-12-13)
  const device = typeof body?.device === "string" && /^[\w-]{8,64}$/.test(body.device) ? body.device : null;
  const { error } = await db.from("push_subscriptions").upsert({ endpoint, user_id: userId, p256dh, auth, device_id: device }, { onConflict: "endpoint" });
  if (error) throw error;
  if (device) {
    const { error: dErr } = await db.from("push_subscriptions").delete().eq("device_id", device).neq("endpoint", endpoint);
    if (dErr) throw dErr;
  }
  return { ok: true };
}

async function pushUnsubscribeAction(userId: string, body: any) {
  const { error } = await db.from("push_subscriptions").delete().eq("endpoint", String(body?.endpoint ?? "")).eq("user_id", userId);
  if (error) throw error;
  return { ok: true };
}

// Skicka "Din tur" till alla webbläsare där spelaren slagit på notiser. Prenumerationer som inte finns längre tas bort.
async function notifyTurn(userId: string, code: string, turn: number, reminder = false) {
  // "Din tur! (KOD)" (Gustafs önskemål 2026-12-08): koden visar vilket spel det gäller; trycket öppnar spelet
  const title = reminder ? `Påminnelse: din tur! (${code})` : `Din tur! (${code})`;
  await sendPush(userId, { title, body: "", url: `#spel-${code}`, tag: `civalite-${code}` });
}
// Värden har startat spelet från lobbyn (2026-12-19). Samma tag som "Din tur!", som ersätter den när turen kommer
async function notifyStart(userId: string, code: string, first: boolean) {
  await sendPush(userId, { title: `Spelet har startat! (${code})`, body: first ? "Du börjar – det är din tur." : "", url: `#spel-${code}`, tag: `civalite-${code}` });
}
// Omröstning om att kicka någon (2026-12-18): de som ska rösta får en notis, annars öppnar de inte spelet medan någon dröjer
async function notifyKickVote(userId: string, code: string, name: string) {
  await sendPush(userId, { title: `Omröstning (${code})`, body: `Ska ${name} kickas på grund av inaktivitet? Öppna spelet och rösta.`,
    url: `#spel-${code}`, tag: `civalite-${code}-rost` });
}
async function sendPush(userId: string, message: { title: string; body: string; url: string; tag: string }) {
  const { data: subs, error } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId);
  if (error) throw error;
  if (!subs?.length) return;
  const { publicKey, privateKey } = await vapidKeys();
  const payload = JSON.stringify(message);
  await Promise.all(subs.map(async (s: any) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
        { TTL: 24 * 60 * 60, vapidDetails: { subject: "https://guto83.github.io/civalite/", publicKey, privateKey } });
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      else console.error("notis kunde inte skickas:", e?.statusCode ?? "", e?.body ?? e?.message ?? e);
    }
  }));
}

// Kör i bakgrunden efter svaret (fel loggas bara)
function inBackground(p: Promise<unknown>) {
  const safe = p.catch(e => console.error("notis:", e));
  (globalThis as any).EdgeRuntime?.waitUntil?.(safe);
}

// Har turen gått över till någon annan? Då får den spelaren en notis.
function notifyIfTurnPassed(code: string, players: any[], before: number | null, state: any, actorId: string | null) {
  const next = state?.currentSeat;
  if (state?.winner != null || next == null || next === before) return;
  const p = players.find(x => x.seat === next);
  if (p && p.user_id !== actorId && !isBotPlayer(p)) inBackground(notifyTurn(p.user_id, code, state.turn));
}

// Påminnelse (Gustafs önskemål 2026-12-08): den vars tur det är får en notis efter tre timmar utan aktivitet
// (inget sparat drag i spelet och ingen påminnelse sedan dess), dock inte 21.00–09.00 svensk tid; en påminnelse
// som infaller på natten skickas strax efter 09.00. Anropas var 15:e minut av pg_cron (jobbet civalite-remind)
// med hemligheten i den låsta tabellen cron_config. Påminnelserna noteras i tabellen turn_reminders.
const REMIND_AFTER_MS = 3 * 60 * 60 * 1000;
let cronSecret: string | null = null;
async function remindAction(req: Request) {
  if (!cronSecret) {
    const { data, error } = await db.from("cron_config").select("secret").eq("id", 1).maybeSingle();
    if (error) throw error;
    cronSecret = data?.secret ?? null;
  }
  if (!cronSecret || req.headers.get("x-remind-secret") !== cronSecret) throw new UserError("Ej tillåtet", 403);
  const hour = Number(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", hour12: false }).format(new Date()));
  if (hour < 9 || hour >= 21) return { sent: 0, night: true };
  const now = Date.now();
  const { data: games, error } = await db.from("games").select("id, code, turn, current_seat, updated_at")
    .eq("status", "active").not("current_seat", "is", null).lt("updated_at", new Date(now - REMIND_AFTER_MS).toISOString());
  if (error) throw error;
  if (!games?.length) return { sent: 0 };
  const ids = games.map((g: any) => g.id);
  const [{ data: players, error: pErr }, { data: sent, error: sErr }] = await Promise.all([
    db.from("game_players").select("game_id, seat, user_id").in("game_id", ids),
    db.from("turn_reminders").select("game_id, sent_at").in("game_id", ids),
  ]);
  if (pErr) throw pErr;
  if (sErr) throw sErr;
  let count = 0;
  for (const g of games) {
    const last = sent?.find((r: any) => r.game_id === g.id)?.sent_at;
    const since = Math.max(Date.parse(g.updated_at), last ? Date.parse(last) : 0);
    if (now - since < REMIND_AFTER_MS) continue;
    const p = players?.find((x: any) => x.game_id === g.id && x.seat === g.current_seat);
    if (!p) continue;   // också en datorspelare: de finns inte i game_players
    const { error: uErr } = await db.from("turn_reminders").upsert({ game_id: g.id, sent_at: new Date(now).toISOString() }, { onConflict: "game_id" });
    if (uErr) throw uErr;
    await notifyTurn(p.user_id, g.code, g.turn, true).catch(e => console.error("påminnelse:", e));
    count++;
  }
  return { sent: count };
}

const passedOn = (before: any, after: any) => after.currentSeat !== before.currentSeat || after.turn !== before.turn;

// Sparar nytt tillstånd och händelser. Versionsnumret ser till att två samtidiga drag inte
// skriver över varandra: den som kommer sist får ladda om och försöka igen.
async function saveState(game: any, state: any, events: any[]) {
  // rundan också: med bara datorspelare emellan är det samma spelares tur igen
  const handedOver = passedOn(game.state, state);
  const { data, error } = await db.from("games").update({
    state, turn: state.turn, current_seat: state.currentSeat, version: game.version + 1,
    // när turen lämnas över till en annan spelare börjar klockan för hens drag (turloggen)
    ...(handedOver ? { turn_started_at: new Date().toISOString() } : {}),
    // bara en spelare kvar: spelet är slut (Gustafs beslut 2026-12-05); eller bara datorspelare kvar
    ...(gameEnded(state) ? { status: "finished" } : {}),
  }).eq("id", game.id).eq("version", game.version).select("id");
  if (error) throw error;
  if (!data?.length) throw new UserError("Spelet ändrades samtidigt. Ladda om sidan och försök igen.", 409);
  if (events.length) {
    const { error: eErr } = await db.from("game_events").insert(events.map(e => ({
      game_id: game.id, turn: e.turn ?? game.state.turn, seat: e.seat, type: e.type, payload: e.payload,
    })));
    if (eErr) throw eErr;
  }
}

// Gemensamt för alla drag: kontrollera att spelet pågår och att spelaren är med,
// kör regeln, spara och svara med spelarens nya vy.
async function playAction(userId: string, body: any, rule: (state: any, seat: number) => { state: any; event: any }, capture = false) {
  const { game, players } = await takeGame(body);
  const me = players.find(p => p.user_id === userId);
  if (!me) throw new UserError("Du är inte med i det här spelet", 403);
  if (game.status !== "active") throw new UserError(game.status === "lobby" ? "Spelet har inte börjat än" : "Spelet är slut");
  // en intagen boning väntar på valet ta över/rasera: inget annat drag tas emot (Gustafs beslut 2026-12-04)
  if (!capture && game.state?.pendingCapture?.seat === me.seat) throw new UserError("Välj först om du vill ta över eller rasera boningen");
  let result;
  try {
    result = rule(game.state, me.seat);
  } catch (e) {
    throw new UserError((e as Error).message);
  }
  // civilisationer som har sett varandra har träffats (relationer, Gustafs beslut 2026-12-04)
  result = { ...result, state: updateContacts(result.state) };
  // omröstningar där alla röstat avgörs: en kickad spelare är ute som om hen gett upp (Gustafs önskemål 2026-12-18)
  const kicks = settleKicks(result.state);
  if (kicks.kicked.length) kicks.state = updateContacts(kicks.state);
  result = { ...result, state: kicks.state };
  // datorspelarna gör sina turer direkt, tills en människa står på tur (Gustafs beslut 2026-12-25); allt sparas på en gång
  const bots = playBots(result.state);
  result = { ...result, state: bots.state };
  await saveState(game, result.state, [result.event, ...kicks.events, ...bots.events]);
  // beskedet till den som kickats, visas nästa gång hen öppnar spelet eller startmenyn (game_kicks)
  if (kicks.kicked.length) {
    const { error } = await db.from("game_kicks").upsert(players.filter(p => kicks.kicked.includes(p.seat))
      .map(p => ({ game_id: game.id, user_id: p.user_id })), { onConflict: "game_id,user_id" });
    if (error) console.error("kickbesked:", error);
  }
  const vote = result.event?.type === "kick_vote" ? result.event.payload : null;
  if (vote?.started) {
    const name = players.find(p => p.seat === vote.target)?.name ?? "spelaren";
    for (const p of players) if (p.seat !== vote.target && p.seat !== me.seat && !isBotPlayer(p) && !result.state.eliminated?.includes(p.seat))
      inBackground(notifyKickVote(p.user_id, game.code, name));
  }
  if (result.event?.type === "end_turn") await logTurn(game, me.user_id);
  notifyIfTurnPassed(game.code, players, game.state.currentSeat, result.state, userId);
  const after = { ...game, state: result.state, turn: result.state.turn, current_seat: result.state.currentSeat,
    ...(passedOn(game.state, result.state) ? { turn_started_at: new Date().toISOString() } : {}),
    ...(gameEnded(result.state) ? { status: "finished" } : {}) };
  // turen är tillbaka hos samma spelare (bara datorspelare emellan): deras drag spelas upp, som när spelet hämtas
  const replay = bots.events.length && after.status === "active" && after.current_seat === me.seat ? await loadReplay(game.id, me.seat) : undefined;
  // efter ett anfall får anfallaren veta hur mycket skada den andras enhet tog (Gustafs önskemål 2026-12-15)
  const p = result.event?.type === "attack" ? result.event.payload : null;
  const attackOutcome = p?.defender ? { attacker: p.attacker.type, defender: p.defender.kind ?? p.defender.type, toDefender: p.toDefender,
    toAttacker: p.toAttacker, defenderDied: !!p.defenderDied, attackerDied: !!p.attackerDied, ranged: !!p.ranged, ...(p.wall ? { wall: p.wall } : {}) }
    : p?.wall ? { attacker: p.attacker.type, wall: p.wall, ranged: !!p.ranged } : null;   // bara muren anfölls (regelversion 60)
  return { game: publicGame(after, players, await gameTurnTimes(after, players)), seat: me.seat, view: playerView(result.state, me.seat), ...(replay ? { replay } : {}), ...(attackOutcome ? { attackOutcome } : {}) };
}

// Turloggen (Gustafs önskemål 2026-12-13): tiden från att turen lämnades över till spelaren tills hen avslutar den.
// Spelets första tur räknas från att spelet startade (2026-12-18; förut räknades den inte). Får aldrig stoppa draget.
async function logTurn(game: any, accountId: string) {
  if (!game.turn_started_at) return;
  const start = Date.parse(game.turn_started_at), end = Date.now();
  const { error } = await db.from("turn_log").insert({ account_id: accountId, game_code: game.code, turn: game.state.turn,
    tempo: game.settings?.tempo ?? null,   // för statistiken per speltempo
    started_at: new Date(start).toISOString(), ended_at: new Date(end).toISOString(), seconds: Math.max(0, Math.round((end - start) / 1000)) });
  if (error) console.error("turlogg:", error);
}

// Rader ur turloggen, alla sidor (databasen ger högst 1000 rader åt gången)
async function turnLogRows(column: "account_id" | "game_code", value: string) {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("turn_log").select("account_id, game_code, tempo, started_at, ended_at")
      .eq(column, value).order("id").range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}
// Snittiden per drag för varje speltempo: { tempo: { seconds, count } }, bara tempon med loggade drag. Avgör rutan när man går
// med i ett spel med samma tempo (Gustafs önskemål 2026-12-18)
async function turnTimesFor(accountId: string) {
  return Object.fromEntries(playerStats(await turnLogRows("account_id", accountId)).tempos
    .filter((t: any) => t.turnTime).map((t: any) => [t.tempo, t.turnTime]));
}

// Värden kickar en spelare ur lobbyn (Gustafs önskemål 2026-12-14): platsen blir ledig och den kickade får beskedet
// "Du har blivit kickad av värden" nästa gång spelet hämtas (game_kicks).
async function kickPlayerAction(userId: string, body: any) {
  const { game, players } = await takeGame(body);
  if (game.created_by !== userId) throw new UserError("Bara värden kan kicka en spelare", 403);
  if (game.status !== "lobby") throw new UserError("Spelet har redan börjat");
  const p = players.find(x => x.seat === Number(body?.seat));
  if (!p) throw new UserError("Ingen spelare på den platsen", 404);
  if (p.user_id === userId) throw new UserError("Värden kan inte kicka sig själv");
  // platsen kan ha bytt spelare medan värden hade frågan uppe
  if (body?.name != null && body.name !== p.name) throw new UserError("Platsen har bytt spelare, försök igen");
  if (isBotPlayer(p)) {   // en datorspelare tas bara bort; platsen blir ledig
    if (!(await saveBots(game, game.settings.bots.filter((b: any) => b.seat !== p.seat)))) throw new UserError("Lobbyn ändrades samtidigt, försök igen", 409);
    return { ok: true };
  }
  // spärren först, så att den kickade aldrig hinner gå med igen (isBanned)
  const { error: eErr } = await db.from("game_events").insert({ game_id: game.id, turn: game.turn, seat: p.seat, type: "kick_player", payload: { user: p.user_id } });
  if (eErr) throw eErr;
  const { error } = await db.from("game_players").delete().eq("game_id", game.id).eq("user_id", p.user_id);
  if (error) throw error;
  const { error: kErr } = await db.from("game_kicks").upsert({ game_id: game.id, user_id: p.user_id }, { onConflict: "game_id,user_id" });
  if (kErr) throw kErr;
  return { ok: true };
}

// Om en spelare (Gustafs önskemål 2026-12-13): när kontot skapades, antal spel och snittid per drag, totalt och per speltempo
// (2026-12-18). Antal spel: startade spel som finns kvar plus raderade spel i turloggen (lobbyer räknas inte; Claudes val).
async function playerInfoAction(userId: string, body: any) {
  let p = { user_id: userId };
  if (body?.code != null) {
    const { players } = await takeGame(body);
    const found = players.find(x => x.seat === Number(body?.seat));
    if (!found) throw new UserError("Ingen spelare på den platsen", 404);
    if (isBotPlayer(found)) throw new UserError("Det är en AI-spelare");
    p = found;
  }
  const [{ data: acc, error }, { data: rows, error: gErr }, log] = await Promise.all([
    db.from("accounts").select("name, created_at").eq("id", p.user_id).single(),
    db.from("game_players").select("games(code, status, settings)").eq("user_id", p.user_id),
    turnLogRows("account_id", p.user_id),
  ]);
  if (error) throw error;
  if (gErr) throw gErr;
  const games = (rows ?? []).map((r: any) => r.games).filter((g: any) => g && g.status !== "lobby")
    .map((g: any) => ({ code: g.code, tempo: g.settings?.tempo ?? null }));
  const stats = playerStats(log, games);
  return { name: acc.name, createdAt: acc.created_at, games: stats.total.games, turnTime: stats.total.turnTime, tempos: stats.tempos };
}

const moveAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => applyMove(state, seat, Number(body?.unitId), Number(body?.q), Number(body?.r), body?.choice ?? null));
const foundCityAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => foundCity(state, seat, Number(body?.unitId)));
const renameCityAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => renameCity(state, seat, Number(body?.cityId), String(body?.name ?? "")));
const setBuildAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => setCityBuild(state, seat, Number(body?.cityId), body?.build == null ? null : String(body.build)));
const disbandAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => disbandUnit(state, seat, Number(body?.unitId)));
const cancelWorkAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => cancelWork(state, seat, Number(body?.unitId)));
const setCapitalAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => setCapital(state, seat, body?.cityId == null ? null : Number(body.cityId)));
const improveAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => startImprove(state, seat, Number(body?.unitId), String(body?.resource ?? "")));
const setResearchAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => setResearch(state, seat, body?.tech == null ? null : String(body.tech)));
const attackAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => applyAttack(state, seat, Number(body?.unitId), Number(body?.q), Number(body?.r), body?.shoot === true));
const resignAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => resign(state, seat), true);
const voteKickAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => voteKick(state, seat, Number(body?.seat), body?.yes === true), true);
const chooseCaptureAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => chooseCapture(state, seat, String(body?.choice ?? "")), true);
const expandBorderAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => expandBorder(state, seat, Number(body?.cityId), Number(body?.q), Number(body?.r)));
const harborShoreAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => chooseHarborShore(state, seat, Number(body?.tile), Number(body?.q), Number(body?.r)));
const buildRoadAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => startRoad(state, seat, Number(body?.unitId), body?.kind === "stone" ? "stone" : "wood"));
const destroyAction = (userId: string, body: any, kind: "bridge" | "fort" | "harbor") =>
  playAction(userId, body, (state, seat) => destroyStructure(state, seat, Number(body?.unitId), kind));
const revokeAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => revokeClaim(state, seat, Number(body?.cityId), {
    kind: String(body?.claim?.kind ?? ""), unitId: Number(body?.claim?.unitId), item: String(body?.claim?.item ?? ""),
    building: String(body?.claim?.building ?? ""), tile: Number(body?.claim?.tile) }));
const buildFortAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => startFort(state, seat, Number(body?.unitId), body?.kind === "stone" ? "stone" : "wood"));
const repairFortAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => startRepair(state, seat, Number(body?.unitId)));
const buildLaneAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => startLane(state, seat, Number(body?.unitId)));
const buildHarborAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => startHarbor(state, seat, Number(body?.unitId)));
const pillageAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => pillage(state, seat, Number(body?.unitId)));
const fortifyAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => startFortify(state, seat, Number(body?.unitId)));
const skipAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => skipUnit(state, seat, Number(body?.unitId)));
const diplomacyAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => applyDiplomacy(state, seat, Number(body?.other), String(body?.choice ?? ""), body?.third == null ? null : Number(body.third)));
const respondAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => respondProposal(state, seat, Number(body?.proposalId), body?.accept === true));
const answerCallAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => answerCall(state, seat, Number(body?.callId), body?.accept === true));
const tradeAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => (body?.end
    ? endTrade(state, seat, Number(body?.cityId), Number(body?.toId), String(body?.resource ?? ""))
    : startTrade(state, seat, Number(body?.cityId), Number(body?.toId), String(body?.resource ?? ""), Number(body?.count ?? 1))));
const transferAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => transferUnit(state, seat, Number(body?.unitId), Number(body?.cityId)));
const equipAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => equipUnit(state, seat, Number(body?.unitId), String(body?.item ?? "")));
const endTurnAction = (userId: string, body: any) =>
  playAction(userId, body, (state, seat) => endTurn(state, seat));

// Vinnaren trycker OK i vinstrutan: det avslutade spelet raderas helt (Gustafs beslut 2026-12-05)
async function closeGameAction(userId: string, body: any) {
  const { game, players } = await takeGame(body);
  const me = players.find(p => p.user_id === userId);
  if (!me) throw new UserError("Du är inte med i det här spelet", 403);
  // har bara datorspelare blivit kvar finns ingen vinnare som kan stänga det: då får de som var med göra det
  const onlyBots = game.state?.bots?.length && !humansLeft(game.state).length;
  if (game.status !== "finished" || (game.state?.winner !== me.seat && !onlyBots)) throw new UserError("Bara vinnaren kan stänga ett avslutat spel", 403);
  for (const table of ["game_events", "game_players"]) {
    const { error } = await db.from(table).delete().eq("game_id", game.id);
    if (error) throw error;
  }
  const { error } = await db.from("games").delete().eq("id", game.id);
  if (error) throw error;
  return { closed: true };
}

async function myGamesAction(userId: string) {
  const { data, error } = await db.from("game_players")
    .select("seat, games(id, code, status, settings, turn, current_seat, updated_at)")
    .eq("user_id", userId);
  if (error) throw error;
  const ids = data.map((r: any) => r.games.id);
  const counts: Record<string, number> = {};
  if (ids.length) {
    const { data: all, error: cErr } = await db.from("game_players").select("game_id").in("game_id", ids);
    if (cErr) throw cErr;
    for (const r of all) counts[r.game_id] = (counts[r.game_id] ?? 0) + 1;
  }
  const games = data
    .map((r: any) => ({
      code: r.games.code,
      status: r.games.status,
      settings: r.games.settings,
      turn: r.games.turn,
      currentSeat: r.games.current_seat,
      seat: r.seat,
      joined: (counts[r.games.id] ?? 1) + (r.games.settings?.bots?.length ?? 0),
      updatedAt: r.games.updated_at,
    }))
    .sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt));
  // kickad ur ett pågående spel sedan sist: beskedet visas i startmenyn, en gång (Gustafs önskemål 2026-12-18)
  const { data: kicks } = await db.from("game_kicks").select("game_id").eq("user_id", userId);
  const mine = data.filter((r: any) => r.games.status !== "lobby" && kicks?.some((k: any) => k.game_id === r.games.id));
  if (mine.length) await db.from("game_kicks").delete().eq("user_id", userId).in("game_id", mine.map((r: any) => r.games.id));
  return { games, ...(mine.length ? { kickedFrom: mine.map((r: any) => r.games.code) } : {}) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Använd POST" }, 405);
  try {
    if (req.headers.has("x-remind-secret")) return json(await remindAction(req));
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth?.user) return json({ error: "Du är inte inloggad" }, 401);
    const authId = auth.user.id;

    const body = await req.json().catch(() => ({}));
    // spelarkontot: utan konto går bara inloggningen (Gustafs önskemål 2026-12-09)
    switch (body?.action) {
      case "account_status": {
        const acc = await accountFor(authId);
        return json({ name: acc?.name ?? null, turnTimes: acc ? await turnTimesFor(acc.id) : {} });
      }
      case "account_create": return json(await accountCreateAction(authId, body));
      case "account_login": return json(await accountLoginAction(authId, body));
      case "account_logout": return json(await accountLogoutAction(authId));
    }
    loadEarly(body);
    const account = await accountFor(authId);
    if (!account) return json({ error: "Logga in med ditt spelarkonto", needLogin: true }, 403);
    const userId = account.id;
    switch (body?.action) {
      case "create_game": return json(await createGameAction(userId, body, account.name));
      case "get_game": return json(await getGameAction(userId, body));
      case "join_game": return json(await joinGameAction(userId, body, account.name));
      case "choose_civ": return json(await chooseCivAction(userId, body));
      case "choose_color": return json(await chooseColorAction(userId, body));
      case "add_bot": return json(await addBotAction(userId, body));
      case "start_game": return json(await startGameAction(userId, body));
      case "move": return json(await moveAction(userId, body));
      case "found_city": return json(await foundCityAction(userId, body));
      case "rename_city": return json(await renameCityAction(userId, body));
      case "set_build": return json(await setBuildAction(userId, body));
      case "set_capital": return json(await setCapitalAction(userId, body));
      case "cancel_work": return json(await cancelWorkAction(userId, body));
      case "disband": return json(await disbandAction(userId, body));
      case "improve": return json(await improveAction(userId, body));
      case "set_research": return json(await setResearchAction(userId, body));
      case "attack": return json(await attackAction(userId, body));
      case "expand_border": return json(await expandBorderAction(userId, body));
      case "build_road": return json(await buildRoadAction(userId, body));
      case "fortify": return json(await fortifyAction(userId, body));
      case "skip": return json(await skipAction(userId, body));
      case "pillage": return json(await pillageAction(userId, body));
      case "repair_fort": return json(await repairFortAction(userId, body));
      case "build_fort": return json(await buildFortAction(userId, body));
      case "build_lane": return json(await buildLaneAction(userId, body));
      case "build_harbor": return json(await buildHarborAction(userId, body));
      case "harbor_shore": return json(await harborShoreAction(userId, body));
      case "revoke": return json(await revokeAction(userId, body));
      case "destroy_bridge": return json(await destroyAction(userId, body, "bridge"));
      case "destroy_fort": return json(await destroyAction(userId, body, "fort"));
      case "destroy_harbor": return json(await destroyAction(userId, body, "harbor"));
      case "equip": return json(await equipAction(userId, body));
      case "trade": return json(await tradeAction(userId, body));
      case "transfer": return json(await transferAction(userId, body));
      case "diplomacy": return json(await diplomacyAction(userId, body));
      case "respond": return json(await respondAction(userId, body));
      case "answer_call": return json(await answerCallAction(userId, body));
      case "choose_capture": return json(await chooseCaptureAction(userId, body));
      case "end_turn": return json(await endTurnAction(userId, body));
      case "close_game": return json(await closeGameAction(userId, body));
      case "resign": return json(await resignAction(userId, body));
      case "mark_seen": return json(await markSeenAction(userId, body));
      case "vote_kick": return json(await voteKickAction(userId, body));
      case "player_info": return json(await playerInfoAction(userId, body));
      case "kick_player": return json(await kickPlayerAction(userId, body));
      case "my_games": return json(await myGamesAction(userId));
      case "push_key": return json(await pushKeyAction());
      case "push_subscribe": return json(await pushSubscribeAction(userId, body));
      case "push_unsubscribe": return json(await pushUnsubscribeAction(userId, body));
      default: return json({ error: "Okänd åtgärd" }, 400);
    }
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Något gick fel på servern" }, 500);
  }
});
