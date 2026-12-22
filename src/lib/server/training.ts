import { createServerFn } from "@tanstack/react-start";
import { getSql, type Sql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { validDate, type PlyNote, type StoredMove } from "@/lib/chess/domain";
import { openingById } from "@/lib/chess/openings";
import { THEMES, checkSolution, type Puzzle, type PuzzleTheme } from "@/lib/chess/puzzles";
import { asJson, ensureProfile, iso, num, numOrNull, syncAchievements, type Row } from "./profile";

/** Aperture imparate ed enigmi risolti. Ogni query filtra per l'utente della sessione. */

type Ok<T> = { ok: true; data: T } | { ok: false; error: string };

let cache: Puzzle[] | null = null;
async function puzzles(): Promise<Puzzle[]> {
  cache ??= (await import("./enigmi.json")).default as unknown as Puzzle[];
  return cache;
}

// ── Aperture ─────────────────────────────────────────────────────────────

export type OpeningProgress = {
  lineId: string;
  side: "w" | "b";
  runs: number;
  clean: number;
  bestErrors: number | null;
  lastAt: string | null;
  dueAt: string | null;
};

const progressOf = (r: Row): OpeningProgress => ({
  lineId: String(r.line_id),
  side: r.side === "b" ? "b" : "w",
  runs: num(r.runs),
  clean: num(r.clean),
  bestErrors: numOrNull(r.best_errors),
  lastAt: iso(r.last_at),
  dueAt: iso(r.due_at),
});

export const listOpeningProgress = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Ok<OpeningProgress[]>> => {
    const sql = await getSql();
    const rows = await sql<Row>`select * from opening_progress where user_id = ${context.userId}`;
    return { ok: true, data: rows.map(progressOf) };
  });

/** Giorni prima del prossimo ripasso, secondo quanti ne sono riusciti puliti di seguito. */
const GAPS = [0, 1, 3, 7, 16, 35, 70];

export const saveOpeningRun = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { lineId: string; side: "w" | "b"; errors: number }) => input)
  .handler(async ({ context, data }): Promise<Ok<OpeningProgress>> => {
    const line = openingById(String(data.lineId ?? ""));
    if (!line) return { ok: false, error: "Apertura sconosciuta." };
    const side = data.side === "b" ? "b" : "w";
    const errors = Math.max(0, Math.min(99, Math.round(Number(data.errors) || 0)));
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    const [old] =
      await sql<Row>`select clean, due_at from opening_progress where user_id = ${context.userId} and line_id = ${line.id} and side = ${side}`;
    // Ripetere la stessa linea dieci volte di fila non vale dieci ripassi: il conto sale
    // solo quando il ripasso era dovuto.
    const early = old?.due_at != null && new Date(String(iso(old.due_at))).getTime() > Date.now();
    const clean = errors > 0 ? 0 : early ? num(old?.clean) : num(old?.clean) + 1;
    const days = GAPS[Math.min(clean, GAPS.length - 1)];
    const due =
      early && errors === 0
        ? iso(old?.due_at)
        : new Date(Date.now() + days * 86_400_000).toISOString();
    const [row] = await sql<Row>`insert into opening_progress
        (user_id, line_id, side, runs, clean, best_errors, last_at, due_at)
      values (${context.userId}, ${line.id}, ${side}, 1, ${clean}, ${errors}, now(), ${due})
      on conflict (user_id, line_id, side) do update set
        runs = opening_progress.runs + 1, clean = ${clean},
        best_errors = least(opening_progress.best_errors, ${errors}),
        last_at = now(), due_at = ${due}
      returning *`;
    await syncAchievements(sql, context.userId);
    return { ok: true, data: progressOf(row) };
  });

// ── Enigmi ───────────────────────────────────────────────────────────────

export type PuzzleProfile = {
  rating: number;
  peak: number;
  streak: number;
  bestStreak: number;
  solved: number;
  failed: number;
};

const profileOf = (r: Row | undefined): PuzzleProfile => ({
  rating: num(r?.rating, 1000),
  peak: num(r?.peak, 1000),
  streak: num(r?.streak),
  bestStreak: num(r?.best_streak),
  solved: num(r?.solved),
  failed: num(r?.failed),
});

async function puzzleProfile(sql: Sql, uid: string): Promise<PuzzleProfile> {
  const [r] = await sql<Row>`select * from puzzle_profile where user_id = ${uid}`;
  return profileOf(r);
}

/** Enigma del giorno: lo stesso per tutta la casa, scelto dalla data fra quelli di mezzo. */
function dailyOf(all: Puzzle[], date: string): Puzzle | null {
  const pool = all.filter((p) => p.rating >= 1000 && p.rating <= 1700);
  if (!pool.length) return null;
  let h = 2166136261;
  for (const ch of date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return pool[h % pool.length];
}

const today = (v: unknown) =>
  typeof v === "string" && validDate(v) ? v : new Date().toISOString().slice(0, 10);

export type PuzzleHome = {
  me: PuzzleProfile;
  total: number;
  themes: { id: PuzzleTheme; total: number; solved: number }[];
  daily: { id: string; done: boolean | null } | null;
  toReview: number;
  recent: { id: string; ok: boolean; delta: number }[];
};

export const puzzleHome = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { localDate?: string }) => input)
  .handler(async ({ context, data }): Promise<Ok<PuzzleHome>> => {
    const sql = await getSql();
    const all = await puzzles();
    const rows =
      await sql<Row>`select puzzle_id, ok, delta from puzzle_attempts where user_id = ${context.userId} order by at desc`;
    const done = new Map(rows.map((r) => [String(r.puzzle_id), Boolean(r.ok)]));
    const daily = dailyOf(all, today(data.localDate));
    return {
      ok: true,
      data: {
        me: await puzzleProfile(sql, context.userId),
        total: all.length,
        themes: THEMES.map((t) => {
          const list = all.filter((p) => p.themes.includes(t.id));
          return {
            id: t.id,
            total: list.length,
            solved: list.filter((p) => done.get(p.id)).length,
          };
        }).filter((t) => t.total >= 8),
        daily: daily ? { id: daily.id, done: done.get(daily.id) ?? null } : null,
        toReview: rows.filter((r) => !r.ok).length,
        recent: rows
          .slice(0, 12)
          .map((r) => ({ id: String(r.puzzle_id), ok: Boolean(r.ok), delta: num(r.delta) })),
      },
    };
  });

export type PuzzlePick = { puzzle: Puzzle; seen: boolean; me: PuzzleProfile };

export const nextPuzzle = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { mode: string; skip?: string; localDate?: string }) => input)
  .handler(async ({ context, data }): Promise<Ok<PuzzlePick>> => {
    const sql = await getSql();
    const all = await puzzles();
    const me = await puzzleProfile(sql, context.userId);
    const rows =
      await sql<Row>`select puzzle_id, ok from puzzle_attempts where user_id = ${context.userId}`;
    const done = new Map(rows.map((r) => [String(r.puzzle_id), Boolean(r.ok)]));
    const give = (p: Puzzle): Ok<PuzzlePick> => ({
      ok: true,
      data: { puzzle: p, seen: done.has(p.id), me },
    });
    if (data.mode === "giorno") {
      const p = dailyOf(all, today(data.localDate));
      return p ? give(p) : { ok: false, error: "Nessun enigma per oggi." };
    }
    if (data.mode === "ripasso") {
      const failed = all.filter((p) => done.get(p.id) === false && p.id !== data.skip);
      if (!failed.length) return { ok: false, error: "Niente da ripassare: li hai risolti tutti." };
      return give(failed[Math.floor(Math.random() * failed.length)]);
    }
    const list =
      data.mode === "misti" ? all : all.filter((p) => p.themes.includes(data.mode as PuzzleTheme));
    if (!list.length) return { ok: false, error: "Tema sconosciuto." };
    const fresh = list.filter((p) => !done.has(p.id) && p.id !== data.skip);
    // Finiti quelli nuovi si ricomincia da capo, senza punti.
    const pool = fresh.length ? fresh : list.filter((p) => p.id !== data.skip);
    // Uno a caso fra i dodici più vicini alla forza del giocatore.
    const near = [...(pool.length ? pool : list)]
      .sort((a, b) => Math.abs(a.rating - me.rating) - Math.abs(b.rating - me.rating))
      .slice(0, 12);
    return give(near[Math.floor(Math.random() * near.length)]);
  });

export const submitPuzzle = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string; moves: string[]; clean: boolean; hint: boolean }) => input)
  .handler(async ({ context, data }): Promise<Ok<{ me: PuzzleProfile; delta: number }>> => {
    const p = (await puzzles()).find((x) => x.id === data.id);
    if (!p) return { ok: false, error: "Enigma sconosciuto." };
    const moves = Array.isArray(data.moves) ? data.moves.map(String).slice(0, 8) : [];
    const ok = Boolean(data.clean) && checkSolution(p, moves);
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    const me = await puzzleProfile(sql, context.userId);
    const [old] =
      await sql<Row>`select ok from puzzle_attempts where user_id = ${context.userId} and puzzle_id = ${p.id}`;
    if (old) {
      // Già visto: niente punti, ma un enigma sbagliato e poi risolto esce dal ripasso.
      await sql`update puzzle_attempts set tries = tries + 1, ok = ok or ${ok}, at = now()
        where user_id = ${context.userId} and puzzle_id = ${p.id}`;
      if (ok && !old.ok)
        await sql`update puzzle_profile set solved = solved + 1 where user_id = ${context.userId}`;
      await syncAchievements(sql, context.userId);
      return { ok: true, data: { me: await puzzleProfile(sql, context.userId), delta: 0 } };
    }
    const expected = 1 / (1 + 10 ** ((p.rating - me.rating) / 400));
    const k = me.solved + me.failed < 20 ? 40 : 20;
    // Con un aiuto l'enigma conta come risolto, ma non dà punti.
    const delta = ok && data.hint ? 0 : Math.round(k * ((ok ? 1 : 0) - expected));
    const rating = Math.max(400, me.rating + delta);
    const streak = ok ? me.streak + (data.hint ? 0 : 1) : 0;
    const inserted = await sql<Row>`insert into puzzle_attempts (user_id, puzzle_id, ok, delta)
      values (${context.userId}, ${p.id}, ${ok}, ${rating - me.rating})
      on conflict do nothing returning puzzle_id`;
    if (inserted.length)
      await sql`insert into puzzle_profile (user_id, rating, peak, streak, best_streak, solved, failed)
        values (${context.userId}, ${rating}, ${Math.max(1000, rating)}, ${streak}, ${streak}, ${ok ? 1 : 0}, ${ok ? 0 : 1})
        on conflict (user_id) do update set
          rating = ${rating}, peak = greatest(puzzle_profile.peak, ${rating}),
          streak = ${streak}, best_streak = greatest(puzzle_profile.best_streak, ${streak}),
          solved = puzzle_profile.solved + ${ok ? 1 : 0},
          failed = puzzle_profile.failed + ${ok ? 0 : 1}`;
    await syncAchievements(sql, context.userId);
    return {
      ok: true,
      data: { me: await puzzleProfile(sql, context.userId), delta: rating - me.rating },
    };
  });

// ── I tuoi errori ────────────────────────────────────────────────────────

export type OwnMistake = {
  gameId: number;
  ply: number;
  fen: string;
  played: string;
  best: string;
  drop: number;
  title: string;
};

/** Le sviste nelle proprie partite analizzate, da rigiocare come enigmi. */
export const ownMistakes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Ok<OwnMistake[]>> => {
    const sql = await getSql();
    const uid = context.userId;
    const rows = await sql<Row>`select id, white_user_id, black_user_id, white_name, black_name,
        initial_fen, moves, analysis from games
      where analysis is not null and (white_user_id = ${uid} or black_user_id = ${uid})
      order by id desc limit 40`;
    const out: OwnMistake[] = [];
    for (const r of rows) {
      const moves = asJson<StoredMove[]>(r.moves, []);
      const notes = asJson<PlyNote[]>(r.analysis, []);
      notes.forEach((n, i) => {
        if (!n.bestUci || (n.drop ?? 0) < 12 || !moves[i]) return;
        const fen = i === 0 ? String(r.initial_fen) : moves[i - 1].fen;
        const mover = fen.split(" ")[1] === "b" ? r.black_user_id : r.white_user_id;
        if (mover !== uid || n.bestUci === moves[i].uci) return;
        out.push({
          gameId: num(r.id),
          ply: i,
          fen,
          played: n.san,
          best: n.bestUci,
          drop: Math.round(n.drop ?? 0),
          title: `${String(r.white_name)} — ${String(r.black_name)}`,
        });
      });
    }
    return { ok: true, data: out.slice(0, 60) };
  });
