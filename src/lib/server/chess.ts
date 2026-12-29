import { createServerFn } from "@tanstack/react-start";
import { Chess } from "chess.js";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import * as games from "./games";
import type { GameDTO, Ok } from "./games";
import { readSettings } from "./settings";
import {
  asJson,
  ensureProfile,
  iso,
  loadSnap,
  num,
  numOrNull,
  syncAchievements,
  type Row,
} from "./profile";
import {
  ACHIEVEMENTS,
  START_FEN,
  buildPgn,
  detectOpening,
  factsOf,
  outcomeOf,
  parseResultHeader,
  sanitizePrefs,
  splitPgn,
  summarizeAnalysis,
  turnOf,
  type PlyNote,
  type Prefs,
  type StoredMove,
} from "@/lib/chess/domain";

export type { GameDTO, Ok };

export type MeDTO = {
  userId: string;
  displayName: string;
  rating: number;
  rd: number;
  peak: number;
  streak: number;
  bestStreak: number;
  playDays: number;
  prefs: Prefs;
  unlocked: string[];
};

function meFrom(row: Row, unlocked: string[]): MeDTO {
  return {
    userId: String(row.user_id),
    displayName: String(row.display_name),
    rating: num(row.rating, 1200),
    rd: num(row.rd, 220),
    peak: num(row.peak_rating, 1200),
    streak: num(row.current_streak),
    bestStreak: num(row.best_streak),
    playDays: num(row.play_days),
    prefs: sanitizePrefs(asJson(row.prefs, {})),
    unlocked,
  };
}

export const getMe = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Ok<MeDTO>> => {
    const sql = await getSql();
    const profile = await ensureProfile(sql, context.userId);
    const unlocked =
      await sql<Row>`select code from achievements where user_id = ${context.userId}`;
    return {
      ok: true,
      data: meFrom(
        profile,
        unlocked.map((r) => String(r.code)),
      ),
    };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name?: string; prefs?: Prefs }) => input)
  .handler(async ({ context, data }): Promise<Ok<MeDTO>> => {
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    if (typeof data.name === "string") {
      const name = data.name.trim().slice(0, 24);
      if (name.length < 1) return { ok: false, error: "Il nome è vuoto." };
      await sql`update profiles set display_name = ${name} where user_id = ${context.userId}`;
    }
    if (data.prefs) {
      const prefs = sanitizePrefs(data.prefs);
      await sql`update profiles set prefs = ${JSON.stringify(prefs)}::jsonb where user_id = ${context.userId}`;
    }
    const profile = await ensureProfile(sql, context.userId);
    const unlocked =
      await sql<Row>`select code from achievements where user_id = ${context.userId}`;
    return {
      ok: true,
      data: meFrom(
        profile,
        unlocked.map((r) => String(r.code)),
      ),
    };
  });

export const getLeaderboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    const showGuests = (await readSettings()).guestsInLeaderboard;
    const rows = await sql<Row>`select p.user_id, p.display_name, p.rating, p.rd, p.peak_rating,
      max(z.rating) as puzzles,
      count(g.id) filter (where g.rated and g.status = 'finished') as games,
      count(g.id) filter (where g.rated and g.status = 'finished' and ((g.white_user_id = p.user_id and g.result = '1-0') or (g.black_user_id = p.user_id and g.result = '0-1'))) as wins
      from profiles p
      left join "user" u on u.id = p.user_id
      left join puzzle_profile z on z.user_id = p.user_id
      left join games g on (g.white_user_id = p.user_id or g.black_user_id = p.user_id)
        and g.finished_at > coalesce(p.stats_since, '-infinity'::timestamptz)
      where ${showGuests} or not coalesce(u."isAnonymous", false)
      group by p.user_id, p.display_name, p.rating, p.rd, p.peak_rating
      order by p.rating desc, games desc
      limit 100`;
    const board = rows.map((r, i) => ({
      rank: i + 1,
      userId: String(r.user_id),
      name: String(r.display_name),
      rating: num(r.rating, 1200),
      rd: num(r.rd, 220),
      peak: num(r.peak_rating, 1200),
      games: num(r.games),
      wins: num(r.wins),
      puzzles: numOrNull(r.puzzles),
      you: r.user_id === context.userId,
    }));
    return { ok: true as const, data: board };
  });

export const getGrowth = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const profile = await ensureProfile(sql, context.userId);
    await syncAchievements(sql, context.userId);
    const fresh = await ensureProfile(sql, context.userId);
    const snap = await loadSnap(
      sql,
      context.userId,
      num(fresh.peak_rating, 1200),
      num(fresh.play_days),
      num(fresh.best_streak),
    );
    const history =
      await sql<Row>`select id, rating, delta, created_at from rating_points where user_id = ${context.userId} order by id asc limit 500`;
    const openings = await sql<Row>`select opening, count(*) as n from games
      where opening is not null and status = 'finished'
      and coalesce(result_reason, '') <> 'annullata dall''amministratore'
      and greatest(created_at, coalesce(finished_at, created_at)) > coalesce((select stats_since from profiles where user_id = ${context.userId}), '-infinity'::timestamptz)
      and (
        white_user_id = ${context.userId} or black_user_id = ${context.userId} or (owner_id = ${context.userId} and mode in ('local', 'import'))
      )
      group by opening order by n desc limit 6`;
    const unlocked =
      await sql<Row>`select code, unlocked_at from achievements where user_id = ${context.userId}`;
    const have = new Map(unlocked.map((r) => [String(r.code), iso(r.unlocked_at)]));
    return {
      ok: true as const,
      data: {
        me: meFrom(fresh, [...have.keys()]),
        snap,
        history: history.map((r) => ({
          rating: num(r.rating, 1200),
          delta: num(r.delta),
          at: iso(r.created_at) ?? "",
        })),
        openings: openings.map((r) => ({ name: String(r.opening), n: num(r.n) })),
        achievements: ACHIEVEMENTS.map((item) => ({
          code: item.code,
          title: item.title,
          detail: item.detail,
          target: item.target,
          progress: Math.min(item.target, item.progress(snap)),
          unlockedAt: have.get(item.code) ?? null,
        })),
        profileRating: num(profile.rating, 1200),
      },
    };
  });

export const listGames = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Ok<GameDTO[]>> => {
    const sql = await getSql();
    const uid = context.userId;
    const rows = await sql<Row>`select * from games
      where (owner_id = ${uid} or white_user_id = ${uid} or black_user_id = ${uid})
        and not exists (select 1 from hidden_games h where h.user_id = ${uid} and h.game_id = games.id)
      order by id desc limit 60`;
    return { ok: true, data: rows.map((r) => games.mapGame(r, true)) };
  });

type When = { localDate?: string; hour?: number };

export const getGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: number } & When) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    return games.readGame(await getSql(), context, Number(data.id), games.stampOf(data));
  });

export const createGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: games.CreateInput) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    return games.createGame(await getSql(), context, data);
  });

export const joinRoom = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { code: string }) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const profile = await ensureProfile(sql, context.userId);
    const code = String(data.code || "")
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) return { ok: false, error: "Codice non valido." };
    const found =
      await sql<Row>`select * from games where room_code = ${code} order by id desc limit 1`;
    const game = found[0];
    if (!game) return { ok: false, error: "Nessuna stanza con questo codice." };
    if (game.white_user_id === context.userId || game.black_user_id === context.userId) {
      return { ok: true, data: games.mapGame(game) };
    }
    if (game.status !== "waiting") return { ok: false, error: "La stanza non è più aperta." };
    const name = String(profile.display_name);
    const rating = num(profile.rating, 1200);
    const now = game.time_initial_ms == null ? null : Date.now();
    let updated: Row[] = [];
    if (!game.white_user_id) {
      updated = await sql<Row>`update games set
        white_user_id = ${context.userId}, white_name = ${name}, status = 'playing',
        white_rating_before = ${rating}, clock_at_ms = ${now}
        where id = ${num(game.id)} and status = 'waiting' and white_user_id is null
        returning *`;
    } else if (!game.black_user_id) {
      updated = await sql<Row>`update games set
        black_user_id = ${context.userId}, black_name = ${name}, status = 'playing',
        black_rating_before = ${rating}, clock_at_ms = ${now}
        where id = ${num(game.id)} and status = 'waiting' and black_user_id is null
        returning *`;
    }
    if (!updated[0]) {
      const again = await games.loadGame(sql, num(game.id));
      if (
        again &&
        (again.white_user_id === context.userId || again.black_user_id === context.userId)
      ) {
        return { ok: true, data: games.mapGame(again) };
      }
      return { ok: false, error: "La stanza è piena." };
    }
    return { ok: true, data: games.mapGame(updated[0]) };
  });

export const pushMove = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: games.MoveInput & When) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    return games.pushMove(await getSql(), context, data, games.stampOf(data));
  });

export const endGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: games.EndInput & When) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    return games.endGame(await getSql(), context, data, games.stampOf(data));
  });

export const undoMove = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { gameId: number }) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    return games.undoMove(await getSql(), context, Number(data.gameId));
  });

export const saveAnalysis = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { gameId: number; plies: PlyNote[] }) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const row = await games.loadGame(sql, Number(data.gameId));
    if (!row || !games.participants(row).includes(context.userId))
      return { ok: false, error: "Partita non trovata." };
    if (row.status !== "finished") return { ok: false, error: "Analizza una partita conclusa." };
    const moves = games.asMoves(row.moves);
    const plies = Array.isArray(data.plies) ? data.plies.slice(0, 600) : [];
    if (plies.length !== moves.length)
      return { ok: false, error: "L'analisi non copre la partita." };
    const clean: PlyNote[] = plies.map((p, i) => {
      const drop = Number(p.drop);
      return {
        san: moves[i]?.san ?? String(p.san ?? ""),
        loss: Math.max(0, Math.min(2000, Math.round(Number(p.loss) || 0))),
        best: Boolean(p.best),
        cp:
          p.cp == null || !Number.isFinite(Number(p.cp))
            ? null
            : Math.max(-1000, Math.min(1000, Math.round(Number(p.cp)))),
        ...(p.drop != null && Number.isFinite(drop)
          ? { drop: Math.round(Math.max(0, Math.min(100, drop)) * 10) / 10 }
          : {}),
        ...(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(String(p.bestUci ?? ""))
          ? { bestUci: String(p.bestUci) }
          : {}),
      };
    });
    const sum = summarizeAnalysis(clean, turnOf(String(row.initial_fen)));
    const updated = await sql<Row>`update games set
      analysis = ${JSON.stringify(clean)}::jsonb,
      accuracy_white = ${sum.accuracyWhite},
      accuracy_black = ${sum.accuracyBlack},
      blunders_white = ${sum.blundersWhite},
      blunders_black = ${sum.blundersBlack},
      mistakes_white = ${sum.mistakesWhite},
      mistakes_black = ${sum.mistakesBlack},
      inaccuracies_white = ${sum.inaccuraciesWhite},
      inaccuracies_black = ${sum.inaccuraciesBlack}
      where id = ${num(row.id)}
      returning *`;
    for (const uid of games.participants(updated[0] ?? row)) await syncAchievements(sql, uid);
    return { ok: true, data: games.mapGame(updated[0] ?? row) };
  });

export const importPgn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { pgn: string; localDate?: string; hour?: number }) => input)
  .handler(async ({ context, data }): Promise<Ok<{ count: number }>> => {
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    const text = String(data.pgn || "");
    if (text.length < 4) return { ok: false, error: "PGN vuoto." };
    if (text.length > 150_000) return { ok: false, error: "PGN troppo lungo." };
    const stamp = games.stampOf(data);
    const chunks = splitPgn(text).slice(0, 20);
    let count = 0;
    for (const chunk of chunks) {
      const chess = new Chess();
      try {
        chess.loadPgn(chunk, { strict: false });
      } catch {
        continue;
      }
      const verbose = chess.history({ verbose: true });
      if (!verbose.length && !chess.getHeaders().FEN) continue;
      const initialFen = verbose[0]?.before || START_FEN;
      const moves: StoredMove[] = verbose.map((m) => ({
        san: m.san,
        uci: m.lan,
        from: m.from,
        to: m.to,
        fen: m.after,
        whiteMs: null,
        blackMs: null,
      }));
      const headers = chess.getHeaders();
      const headerResult = parseResultHeader(headers.Result);
      const outcome = outcomeOf(chess);
      const result = headerResult ?? outcome?.result ?? null;
      const reason = outcome?.reason ?? "importata";
      const facts = factsOf(chess);
      const white = games.cleanName(headers.White, "Bianco");
      const black = games.cleanName(headers.Black, "Nero");
      const pgn = buildPgn({
        initialFen,
        white,
        black,
        result,
        moves,
        time: "-",
      });
      await sql`insert into games (
        owner_id, white_name, black_name, mode, status, result, result_reason, rated,
        time_bucket, initial_fen, fen, moves, pgn, opening, move_count,
        promo, underpromo, ep, castles, mate_piece, finished_hour, played_on, finished_at
      ) values (
        ${context.userId}, ${white}, ${black}, 'import', 'finished', ${result}, ${reason}, ${false},
        'none', ${initialFen}, ${chess.fen()}, ${JSON.stringify(moves)}::jsonb, ${pgn},
        ${facts.sans.length ? detectOpening(facts.sans) : null}, ${facts.plies},
        ${facts.promotions}, ${facts.under}, ${facts.ep}, ${facts.castles}, ${facts.matePiece},
        ${stamp.hour}, ${stamp.playedOn}, now()
      )`;
      count += 1;
    }
    if (!count) return { ok: false, error: "Nessuna partita riconosciuta nel PGN." };
    if (stamp.playedOn) await games.touchDay(sql, context.userId, stamp.playedOn);
    await syncAchievements(sql, context.userId);
    return { ok: true, data: { count } };
  });

export const deleteGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { gameId: number }) => input)
  .handler(async ({ context, data }): Promise<Ok<{ id: number }>> => {
    return games.deleteGame(await getSql(), context, Number(data.gameId));
  });
