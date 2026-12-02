// Civalite: servern. Alla anrop från webbläsaren går hit; tabellerna är låsta för direkt åtkomst.
// Reglerna kommer från src/shared, samma kod som webbläsaren använder.
//
// Anrop: POST { action, ...data } med spelarens inloggning (Authorization: Bearer <token>).
//   create_game { settings: { shape, size, players } }  -> { code }
//   get_game    { code }                                 -> { game, seat, view }
//   my_games    {}                                       -> { games: [...] }

import { createClient } from "npm:@supabase/supabase-js@2.119.1";
import { createGame, playerView, PLAYER_COLORS } from "../../../src/shared/game.js";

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

const randomU32 = () => crypto.getRandomValues(new Uint32Array(1))[0];

// Spelkod: fyra tecken utan förväxlingsbara (0/O, 1/I/L)
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => CODE_CHARS[b % CODE_CHARS.length]).join("");

async function createGameAction(userId: string, body: any) {
  const s = body?.settings ?? {};
  const settings = { shape: String(s.shape), size: String(s.size), players: Number(s.players) };
  let state;
  try {
    state = createGame({ settings, seed: randomU32(), decoSalt: randomU32() });
  } catch (e) {
    throw new UserError((e as Error).message);
  }

  // Spara partiet; ny kod om den råkar vara upptagen
  let game = null;
  for (let attempt = 0; attempt < 6 && !game; attempt++) {
    const { data, error } = await db.from("games").insert({
      code: randomCode(),
      status: "lobby",
      settings,
      state,
      turn: state.turn,
      current_seat: state.currentSeat,
      created_by: userId,
    }).select("id, code").single();
    if (error && error.code !== "23505") throw error;   // 23505 = koden finns redan
    game = data;
  }
  if (!game) throw new Error("Kunde inte skapa en spelkod");

  const { error: playerError } = await db.from("game_players").insert({
    game_id: game.id, user_id: userId, seat: 0, name: "Spelare 1", color: PLAYER_COLORS[0],
  });
  if (playerError) {
    await db.from("games").delete().eq("id", game.id);
    throw playerError;
  }
  await db.from("game_events").insert({ game_id: game.id, turn: state.turn, seat: 0, type: "create_game", payload: { settings } });
  return { code: game.code };
}

async function getGameAction(userId: string, body: any) {
  const code = String(body?.code ?? "").toUpperCase();
  const { data: game, error } = await db.from("games")
    .select("id, code, status, settings, state, turn, current_seat").eq("code", code).maybeSingle();
  if (error) throw error;
  if (!game) throw new UserError("Det finns inget spel med koden " + code, 404);

  const { data: players, error: pErr } = await db.from("game_players")
    .select("seat, name, color, user_id").eq("game_id", game.id).order("seat");
  if (pErr) throw pErr;
  const me = players.find(p => p.user_id === userId);
  if (!me) throw new UserError("Du är inte med i det här spelet", 403);
  await db.from("game_players").update({ last_seen_at: new Date().toISOString() }).eq("game_id", game.id).eq("user_id", userId);

  return {
    game: {
      code: game.code,
      status: game.status,
      settings: game.settings,
      turn: game.turn,
      currentSeat: game.current_seat,
      players: players.map(p => ({ seat: p.seat, name: p.name, color: p.color })),
    },
    seat: me.seat,
    view: playerView(game.state, me.seat),
  };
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
      joined: counts[r.games.id] ?? 1,
      updatedAt: r.games.updated_at,
    }))
    .sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt));
  return { games };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Använd POST" }, 405);
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth?.user) return json({ error: "Du är inte inloggad" }, 401);
    const userId = auth.user.id;

    const body = await req.json().catch(() => ({}));
    switch (body?.action) {
      case "create_game": return json(await createGameAction(userId, body));
      case "get_game": return json(await getGameAction(userId, body));
      case "my_games": return json(await myGamesAction(userId));
      default: return json({ error: "Okänd åtgärd" }, 400);
    }
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Något gick fel på servern" }, 500);
  }
});
