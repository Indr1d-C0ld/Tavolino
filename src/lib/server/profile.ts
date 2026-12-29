import type { Sql } from "@/lib/db";
import { earnedCodes, type Snap } from "@/lib/chess/domain";
import { readSettings } from "./settings";

/** Profilo, statistiche e traguardi di un giocatore: li usano partite, enigmi e aperture. */

export type Row = Record<string, unknown>;

export function num(v: unknown, d: number | null = 0): number {
  if (v == null || v === "") return d ?? 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : (d ?? 0);
}
export function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
export function str(v: unknown): string | null {
  if (v == null) return null;
  return String(v);
}
export function iso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}
export function asJson<T>(v: unknown, fallback: T): T {
  if (v == null) return fallback;
  if (typeof v === "string") {
    try {
      return JSON.parse(v) as T;
    } catch {
      return fallback;
    }
  }
  return v as T;
}
export async function ensureProfile(sql: Sql, uid: string): Promise<Row> {
  const found = await sql<Row>`select * from profiles where user_id = ${uid}`;
  if (found[0]) return found[0];
  const users = await sql<Row>`select name from "user" where id = ${uid}`;
  const name =
    String(users[0]?.name || "Giocatore")
      .trim()
      .slice(0, 32) || "Giocatore";
  const board = (await readSettings()).defaultBoard;
  await sql`insert into profiles (user_id, display_name, prefs) values (${uid}, ${name}, ${JSON.stringify({ board })}::jsonb) on conflict (user_id) do nothing`;
  await sql`insert into rating_points (user_id, rating, delta)
    select ${uid}, 1200, 0 where not exists (select 1 from rating_points where user_id = ${uid})`;
  const again = await sql<Row>`select * from profiles where user_id = ${uid}`;
  return again[0];
}

const SNAP_SQL = `with me as (select $1::text as uid,
  coalesce((select stats_since from profiles where user_id = $1::text), '-infinity'::timestamptz) as since)
select
  count(*) filter (where g.status = 'finished' and g.mode <> 'import') as games,
  count(*) filter (where g.status = 'finished' and g.rated and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1'))) as wins,
  count(*) filter (where g.status = 'finished' and g.rated and ((g.white_user_id = me.uid and g.result = '0-1') or (g.black_user_id = me.uid and g.result = '1-0'))) as losses,
  count(*) filter (where g.status = 'finished' and g.rated and g.result = '1/2-1/2' and (g.white_user_id = me.uid or g.black_user_id = me.uid)) as draws,
  count(*) filter (where g.status = 'finished' and g.rated and g.white_user_id = me.uid and g.result = '1-0') as wins_white,
  count(*) filter (where g.status = 'finished' and g.rated and g.black_user_id = me.uid and g.result = '0-1') as wins_black,
  count(*) filter (where g.status = 'finished' and g.rated and g.white_user_id = me.uid) as games_white,
  count(*) filter (where g.status = 'finished' and g.rated and g.black_user_id = me.uid) as games_black,
  count(*) filter (where g.mode = 'engine' and g.status = 'finished' and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1'))) as engine_wins,
  max(g.engine_level) filter (where g.mode = 'engine' and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1'))) as max_engine,
  count(*) filter (where g.mode = 'engine' and g.result = '1/2-1/2' and g.engine_level >= 6 and (g.white_user_id = me.uid or g.black_user_id = me.uid)) as draws_strong,
  count(*) filter (where g.status = 'finished' and ((g.mode = 'local' and g.owner_id = me.uid) or g.mode = 'table')) as local_games,
  count(*) filter (where g.mode = 'online' and g.status = 'finished' and (g.white_user_id = me.uid or g.black_user_id = me.uid)) as online_games,
  count(*) filter (where g.mode = 'import' and g.owner_id = me.uid) as imports,
  count(*) filter (where g.analysis is not null and (g.white_user_id = me.uid or g.black_user_id = me.uid or g.owner_id = me.uid)) as analyzed,
  max(case
    when g.white_user_id = me.uid then g.accuracy_white
    when g.black_user_id = me.uid then g.accuracy_black
    when g.owner_id = me.uid and g.mode in ('local', 'import') then greatest(g.accuracy_white, g.accuracy_black)
  end) as best_accuracy,
  count(*) filter (where g.analysis is not null and g.move_count >= 15 and (
    (g.white_user_id = me.uid and coalesce(g.blunders_white, 0) = 0) or
    (g.black_user_id = me.uid and coalesce(g.blunders_black, 0) = 0) or
    (g.mode = 'local' and g.owner_id = me.uid and coalesce(g.blunders_white, 0) + coalesce(g.blunders_black, 0) = 0)
  )) as clean_games,
  count(*) filter (where (g.white_user_id = me.uid and g.accuracy_white >= 90) or (g.black_user_id = me.uid and g.accuracy_black >= 90)) as sharp_games,
  count(*) filter (where (g.white_user_id = me.uid and g.accuracy_white >= 97) or (g.black_user_id = me.uid and g.accuracy_black >= 97)) as perfect_games,
  coalesce(sum(g.promo) filter (where g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or (g.mode = 'local' and g.owner_id = me.uid))), 0) as promotions,
  coalesce(sum(g.underpromo) filter (where g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or (g.mode = 'local' and g.owner_id = me.uid))), 0) as underpromotions,
  coalesce(sum(g.ep) filter (where g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or (g.mode = 'local' and g.owner_id = me.uid))), 0) as en_passants,
  coalesce(sum(g.castles) filter (where g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or (g.mode = 'local' and g.owner_id = me.uid))), 0) as castles,
  count(*) filter (where g.mate_piece = 'p' and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1') or (g.mode = 'local' and g.owner_id = me.uid))) as pawn_mates,
  count(*) filter (where g.mate_piece = 'n' and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1') or (g.mode = 'local' and g.owner_id = me.uid))) as knight_mates,
  count(*) filter (where g.mate_piece = 'b' and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1') or (g.mode = 'local' and g.owner_id = me.uid))) as bishop_mates,
  count(*) filter (where g.mate_piece = 'r' and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1') or (g.mode = 'local' and g.owner_id = me.uid))) as rook_mates,
  count(*) filter (where g.mate_piece = 'q' and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1') or (g.mode = 'local' and g.owner_id = me.uid))) as queen_mates,
  count(*) filter (where g.mate_piece is not null and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1') or (g.mode = 'local' and g.owner_id = me.uid))) as mates,
  count(*) filter (where g.rated and g.status = 'finished' and g.move_count <= 20 and ((g.white_user_id = me.uid and g.result = '1-0') or (g.black_user_id = me.uid and g.result = '0-1'))) as short_wins,
  count(*) filter (where g.status = 'finished' and g.move_count >= 80 and g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or (g.mode = 'local' and g.owner_id = me.uid))) as long_games,
  count(*) filter (where g.status = 'finished' and g.time_bucket = 'bullet' and g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or g.owner_id = me.uid)) as bullet,
  count(*) filter (where g.status = 'finished' and g.time_bucket = 'blitz' and g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or g.owner_id = me.uid)) as blitz,
  count(*) filter (where g.status = 'finished' and g.time_bucket = 'rapid' and g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or g.owner_id = me.uid)) as rapid,
  count(*) filter (where g.status = 'finished' and g.time_bucket = 'classical' and g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or g.owner_id = me.uid)) as classical,
  count(*) filter (where g.status = 'finished' and g.finished_hour is not null and (g.finished_hour >= 22 or g.finished_hour < 5) and g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or g.owner_id = me.uid)) as night,
  count(*) filter (where g.status = 'finished' and g.finished_hour >= 5 and g.finished_hour <= 8 and g.mode <> 'import' and (g.white_user_id = me.uid or g.black_user_id = me.uid or g.owner_id = me.uid)) as morning
from games g, me
where greatest(g.created_at, coalesce(g.finished_at, g.created_at)) > me.since
  -- le partite annullate dal pannello non sono state giocate
  and coalesce(g.result_reason, '') <> 'annullata dall''amministratore'
  and (g.white_user_id = me.uid or g.black_user_id = me.uid or (g.owner_id = me.uid and g.mode in ('local', 'import')))`;

export async function loadSnap(
  sql: Sql,
  uid: string,
  peak: number,
  playDays: number,
  bestStreak: number,
): Promise<Snap> {
  const rows = await sql.query<Row>(SNAP_SQL, [uid]);
  const r = rows[0] ?? {};
  const [pz] =
    await sql<Row>`select solved, best_streak, peak from puzzle_profile where user_id = ${uid}`;
  const [op] = await sql<Row>`select
      count(distinct line_id) filter (where best_errors = 0) as learned,
      count(distinct line_id) filter (where clean >= 3) as mastered
    from opening_progress where user_id = ${uid}`;
  return {
    games: num(r.games),
    wins: num(r.wins),
    losses: num(r.losses),
    draws: num(r.draws),
    winsWhite: num(r.wins_white),
    winsBlack: num(r.wins_black),
    gamesWhite: num(r.games_white),
    gamesBlack: num(r.games_black),
    engineWins: num(r.engine_wins),
    maxEngineBeaten: num(r.max_engine),
    drawsVsStrong: num(r.draws_strong),
    localGames: num(r.local_games),
    onlineGames: num(r.online_games),
    imports: num(r.imports),
    analyzed: num(r.analyzed),
    bestAccuracy: num(r.best_accuracy),
    cleanGames: num(r.clean_games),
    sharpGames: num(r.sharp_games),
    perfectGames: num(r.perfect_games),
    promotions: num(r.promotions),
    underpromotions: num(r.underpromotions),
    enPassants: num(r.en_passants),
    castles: num(r.castles),
    pawnMates: num(r.pawn_mates),
    knightMates: num(r.knight_mates),
    bishopMates: num(r.bishop_mates),
    rookMates: num(r.rook_mates),
    queenMates: num(r.queen_mates),
    mates: num(r.mates),
    shortWins: num(r.short_wins),
    longGames: num(r.long_games),
    bullet: num(r.bullet),
    blitz: num(r.blitz),
    rapid: num(r.rapid),
    classical: num(r.classical),
    night: num(r.night),
    morning: num(r.morning),
    peak,
    playDays,
    bestStreak,
    puzzlesSolved: num(pz?.solved),
    puzzleStreak: num(pz?.best_streak),
    puzzlePeak: num(pz?.peak),
    openingsLearned: num(op?.learned),
    openingsMastered: num(op?.mastered),
  };
}

export async function syncAchievements(sql: Sql, uid: string) {
  // Il profilo non si crea qui: chi ha giocato ce l'ha già, e per un account eliminato
  // rinascerebbe come «Giocatore» in classifica.
  const [profile] = await sql<Row>`select * from profiles where user_id = ${uid}`;
  if (!profile) return;
  const snap = await loadSnap(
    sql,
    uid,
    num(profile.peak_rating, 1200),
    num(profile.play_days),
    num(profile.best_streak),
  );
  for (const code of earnedCodes(snap)) {
    await sql`insert into achievements (user_id, code) values (${uid}, ${code}) on conflict do nothing`;
  }
}
