import { createServerFn } from "@tanstack/react-start";
import { Chess } from "chess.js";
import { getSql, type Sql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { readSettings } from "./settings";
import {
  ACHIEVEMENTS,
  START_FEN,
  bucketOf,
  buildPgn,
  detectOpening,
  earnedCodes,
  factsOf,
  levelById,
  outcomeOf,
  parseResultHeader,
  playUci,
  rate,
  replay,
  resultLabel,
  sanitizePrefs,
  scoreFor,
  splitPgn,
  summarizeAnalysis,
  timeControlTag,
  turnOf,
  validDate,
  type GameStatus,
  type Mode,
  type PlyNote,
  type Prefs,
  type Result,
  type Snap,
  type StoredMove,
} from "@/lib/chess/domain";

export type Ok<T> = { ok: true; data: T } | { ok: false; error: string };

export type GameDTO = {
  id: number;
  ownerId: string;
  whiteUserId: string | null;
  blackUserId: string | null;
  whiteName: string;
  blackName: string;
  mode: Mode;
  status: GameStatus;
  result: string | null;
  resultReason: string | null;
  rated: boolean;
  initialMs: number | null;
  incrementMs: number;
  bucket: string;
  whiteMs: number | null;
  blackMs: number | null;
  clockAt: number | null;
  engineLevel: number | null;
  engineRating: number | null;
  initialFen: string;
  fen: string;
  moves: StoredMove[];
  pgn: string;
  opening: string | null;
  moveCount: number;
  accuracyWhite: number | null;
  accuracyBlack: number | null;
  blundersWhite: number | null;
  blundersBlack: number | null;
  mistakesWhite: number | null;
  mistakesBlack: number | null;
  analysis: PlyNote[] | null;
  roomCode: string | null;
  drawOffer: string | null;
  whiteBefore: number | null;
  blackBefore: number | null;
  whiteDelta: number | null;
  blackDelta: number | null;
  createdAt: string;
  finishedAt: string | null;
};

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

type Row = Record<string, unknown>;

function num(v: unknown, d: number | null = 0): number {
  if (v == null || v === "") return d ?? 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : (d ?? 0);
}
function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
function str(v: unknown): string | null {
  if (v == null) return null;
  return String(v);
}
function iso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}
function asJson<T>(v: unknown, fallback: T): T {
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
function asMoves(v: unknown): StoredMove[] {
  const parsed = asJson<unknown>(v, []);
  return Array.isArray(parsed) ? (parsed as StoredMove[]) : [];
}
function asPlies(v: unknown): PlyNote[] | null {
  if (v == null) return null;
  const parsed = asJson<unknown>(v, null);
  return Array.isArray(parsed) ? (parsed as PlyNote[]) : null;
}

function mapGame(row: Row, slim = false): GameDTO {
  const mode = String(row.mode) as Mode;
  const status = String(row.status) as GameStatus;
  return {
    id: num(row.id),
    ownerId: String(row.owner_id),
    whiteUserId: str(row.white_user_id),
    blackUserId: str(row.black_user_id),
    whiteName: String(row.white_name),
    blackName: String(row.black_name),
    mode,
    status,
    result: str(row.result),
    resultReason: str(row.result_reason),
    rated: Boolean(row.rated),
    initialMs: numOrNull(row.time_initial_ms),
    incrementMs: num(row.time_increment_ms),
    bucket: String(row.time_bucket ?? "none"),
    whiteMs: numOrNull(row.white_ms),
    blackMs: numOrNull(row.black_ms),
    clockAt: numOrNull(row.clock_at_ms),
    engineLevel: numOrNull(row.engine_level),
    engineRating: numOrNull(row.engine_rating),
    initialFen: slim ? START_FEN : String(row.initial_fen),
    fen: String(row.fen),
    moves: slim ? [] : asMoves(row.moves),
    pgn: slim ? "" : String(row.pgn ?? ""),
    opening: str(row.opening),
    moveCount: num(row.move_count),
    accuracyWhite: numOrNull(row.accuracy_white),
    accuracyBlack: numOrNull(row.accuracy_black),
    blundersWhite: numOrNull(row.blunders_white),
    blundersBlack: numOrNull(row.blunders_black),
    mistakesWhite: numOrNull(row.mistakes_white),
    mistakesBlack: numOrNull(row.mistakes_black),
    analysis: slim ? null : asPlies(row.analysis),
    roomCode: str(row.room_code),
    drawOffer: str(row.draw_offer),
    whiteBefore: numOrNull(row.white_rating_before),
    blackBefore: numOrNull(row.black_rating_before),
    whiteDelta: numOrNull(row.white_rating_delta),
    blackDelta: numOrNull(row.black_rating_delta),
    createdAt: iso(row.created_at) ?? "",
    finishedAt: iso(row.finished_at),
  };
}

function involved(row: Row, uid: string): boolean {
  return row.owner_id === uid || row.white_user_id === uid || row.black_user_id === uid;
}

async function ensureProfile(sql: Sql, uid: string): Promise<Row> {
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

const SNAP_SQL = `with me as (select $1::text as uid)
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
  count(*) filter (where g.mode = 'local' and g.status = 'finished' and g.owner_id = me.uid) as local_games,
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
where g.white_user_id = me.uid or g.black_user_id = me.uid or (g.owner_id = me.uid and g.mode in ('local', 'import'))`;

async function loadSnap(
  sql: Sql,
  uid: string,
  peak: number,
  playDays: number,
  bestStreak: number,
): Promise<Snap> {
  const rows = await sql.query<Row>(SNAP_SQL, [uid]);
  const r = rows[0] ?? {};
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
  };
}

async function syncAchievements(sql: Sql, uid: string) {
  const profile = await ensureProfile(sql, uid);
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

async function touchDay(sql: Sql, uid: string, playedOn: string | null) {
  if (!playedOn || !validDate(playedOn)) return;
  const rows =
    await sql<Row>`select last_played_on, play_days from profiles where user_id = ${uid}`;
  const row = rows[0];
  if (!row) return;
  if (str(row.last_played_on) === playedOn) return;
  await sql`update profiles set play_days = play_days + 1, last_played_on = ${playedOn} where user_id = ${uid}`;
}

function participants(row: Row): string[] {
  const ids = new Set<string>();
  if (row.white_user_id) ids.add(String(row.white_user_id));
  if (row.black_user_id) ids.add(String(row.black_user_id));
  if (row.mode === "local" || row.mode === "import") ids.add(String(row.owner_id));
  return [...ids];
}

async function loadGame(sql: Sql, id: number): Promise<Row | null> {
  const rows = await sql<Row>`select * from games where id = ${id}`;
  return rows[0] ?? null;
}

function pgnOf(row: Row, moves: StoredMove[], result: string | null): string {
  return buildPgn({
    initialFen: String(row.initial_fen),
    white: String(row.white_name),
    black: String(row.black_name),
    result,
    moves,
    time: timeControlTag(numOrNull(row.time_initial_ms), num(row.time_increment_ms)),
  });
}

async function writePosition(
  sql: Sql,
  row: Row,
  moves: StoredMove[],
  clocks: { whiteMs: number | null; blackMs: number | null; clockAt: number | null },
  drawOffer: string | null,
) {
  const chess = replay(String(row.initial_fen), moves);
  const facts = factsOf(chess);
  const opening = facts.sans.length ? detectOpening(facts.sans) : null;
  const fen = chess.fen();
  const pgn = pgnOf(row, moves, str(row.result));
  const updated = await sql<Row>`update games set
    fen = ${fen},
    moves = ${JSON.stringify(moves)}::jsonb,
    pgn = ${pgn},
    opening = ${opening},
    move_count = ${facts.plies},
    promo = ${facts.promotions},
    underpromo = ${facts.under},
    ep = ${facts.ep},
    castles = ${facts.castles},
    mate_piece = ${facts.matePiece},
    white_ms = ${clocks.whiteMs},
    black_ms = ${clocks.blackMs},
    clock_at_ms = ${clocks.clockAt},
    draw_offer = ${drawOffer}
    where id = ${num(row.id)}
    returning *`;
  return { row: updated[0], chess, facts };
}

async function ratedCount(sql: Sql, uid: string): Promise<number> {
  const rows =
    await sql<Row>`select count(*) as n from games where rated and status = 'finished' and (white_user_id = ${uid} or black_user_id = ${uid})`;
  return num(rows[0]?.n);
}

async function finalize(
  sql: Sql,
  row: Row,
  result: Result,
  reason: string,
  hour: number | null,
  playedOn: string | null,
  clocks?: { whiteMs: number | null; blackMs: number | null },
) {
  const id = num(row.id);
  const moves = asMoves(row.moves);
  const pgn = buildPgn({
    initialFen: String(row.initial_fen),
    white: String(row.white_name),
    black: String(row.black_name),
    result,
    moves,
    time: timeControlTag(numOrNull(row.time_initial_ms), num(row.time_increment_ms)),
  });
  let whiteDelta: number | null = null;
  let blackDelta: number | null = null;
  const rated = Boolean(row.rated);
  const whiteId = str(row.white_user_id);
  const blackId = str(row.black_user_id);
  const whiteProfile = whiteId ? await ensureProfile(sql, whiteId) : null;
  const blackProfile = blackId ? await ensureProfile(sql, blackId) : null;
  const whiteRating = whiteProfile ? num(whiteProfile.rating, 1200) : num(row.engine_rating, 1200);
  const blackRating = blackProfile ? num(blackProfile.rating, 1200) : num(row.engine_rating, 1200);
  const plans: { uid: string; opp: number; score: number; color: "w" | "b" }[] = [];
  if (rated && whiteId)
    plans.push({ uid: whiteId, opp: blackRating, score: scoreFor("w", result), color: "w" });
  if (rated && blackId)
    plans.push({ uid: blackId, opp: whiteRating, score: scoreFor("b", result), color: "b" });
  const gamesBefore = new Map<string, number>();
  for (const plan of plans) {
    if (!gamesBefore.has(plan.uid)) gamesBefore.set(plan.uid, await ratedCount(sql, plan.uid));
  }
  await sql`update games set
    status = 'finished',
    result = ${result},
    result_reason = ${reason},
    pgn = ${pgn},
    finished_at = now(),
    finished_hour = ${hour},
    played_on = ${playedOn},
    white_ms = ${clocks?.whiteMs ?? numOrNull(row.white_ms)},
    black_ms = ${clocks?.blackMs ?? numOrNull(row.black_ms)},
    draw_offer = ${null}
    where id = ${id}`;
  for (const plan of plans) {
    const profile = plan.color === "w" ? whiteProfile : blackProfile;
    if (!profile) continue;
    const before = num(profile.rating, 1200);
    const computed = rate(before, plan.opp, plan.score, gamesBefore.get(plan.uid) ?? 0);
    const win = plan.score === 1;
    const streak = win ? num(profile.current_streak) + 1 : 0;
    const best = Math.max(num(profile.best_streak), streak);
    const peak = Math.max(num(profile.peak_rating, before), computed.next);
    const rd = Math.max(45, Math.round(num(profile.rd, 220) * 0.94));
    await sql`update profiles set rating = ${computed.next}, rd = ${rd}, peak_rating = ${peak}, current_streak = ${streak}, best_streak = ${best} where user_id = ${plan.uid}`;
    await sql`insert into rating_points (user_id, rating, delta, game_id) values (${plan.uid}, ${computed.next}, ${computed.delta}, ${id})`;
    if (plan.color === "w") whiteDelta = computed.delta;
    else blackDelta = computed.delta;
  }
  if (whiteDelta != null || blackDelta != null) {
    await sql`update games set white_rating_delta = ${whiteDelta}, black_rating_delta = ${blackDelta} where id = ${id}`;
  }
  const fresh = await loadGame(sql, id);
  for (const uid of participants(fresh ?? row)) {
    await touchDay(sql, uid, playedOn);
    await syncAchievements(sql, uid);
  }
  return loadGame(sql, id);
}

async function expireIfNeeded(
  sql: Sql,
  row: Row,
  hour: number | null,
  playedOn: string | null,
): Promise<Row> {
  if (
    row.mode !== "online" ||
    row.status !== "playing" ||
    row.time_initial_ms == null ||
    row.clock_at_ms == null
  )
    return row;
  const elapsed = Date.now() - num(row.clock_at_ms);
  const turn = turnOf(String(row.fen));
  const remain = (turn === "w" ? num(row.white_ms) : num(row.black_ms)) - elapsed;
  if (remain > 0) return row;
  const result: Result = turn === "w" ? "0-1" : "1-0";
  const clocks = {
    whiteMs: turn === "w" ? 0 : numOrNull(row.white_ms),
    blackMs: turn === "b" ? 0 : numOrNull(row.black_ms),
  };
  const done = await finalize(sql, row, result, "tempo", hour, playedOn, clocks);
  return done ?? row;
}

function roomCode(): string {
  const alph = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alph[b % alph.length]).join("");
}

function cleanName(value: unknown, fallback: string): string {
  const name = String(value ?? "")
    .trim()
    .slice(0, 24);
  return name || fallback;
}

function stampOf(input: { localDate?: unknown; hour?: unknown }): {
  playedOn: string | null;
  hour: number | null;
} {
  const playedOn =
    typeof input.localDate === "string" && validDate(input.localDate) ? input.localDate : null;
  const hour =
    typeof input.hour === "number" && input.hour >= 0 && input.hour <= 23
      ? Math.floor(input.hour)
      : null;
  return { playedOn, hour };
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
      count(g.id) filter (where g.rated and g.status = 'finished') as games,
      count(g.id) filter (where g.rated and g.status = 'finished' and ((g.white_user_id = p.user_id and g.result = '1-0') or (g.black_user_id = p.user_id and g.result = '0-1'))) as wins
      from profiles p
      left join "user" u on u.id = p.user_id
      left join games g on g.white_user_id = p.user_id or g.black_user_id = p.user_id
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
      where opening is not null and status = 'finished' and (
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
      where owner_id = ${uid} or white_user_id = ${uid} or black_user_id = ${uid}
      order by id desc limit 60`;
    return { ok: true, data: rows.map((r) => mapGame(r, true)) };
  });

export const getGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: number; localDate?: string; hour?: number }) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const row = await loadGame(sql, Number(data.id));
    if (!row || !involved(row, context.userId)) return { ok: false, error: "Partita non trovata." };
    const stamp = stampOf(data);
    const current = await expireIfNeeded(sql, row, stamp.hour, stamp.playedOn);
    return { ok: true, data: mapGame(current) };
  });

type CreateInput = {
  mode: "engine" | "local" | "online";
  color: "white" | "black" | "random";
  rated: boolean;
  initialMs: number | null;
  incrementMs: number;
  level: number;
  guest: string;
  fen: string;
};

export const createGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: CreateInput) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const profile = await ensureProfile(sql, context.userId);
    const me = String(profile.display_name);
    if (data.mode !== "engine" && data.mode !== "local" && data.mode !== "online") {
      return { ok: false, error: "Modalità non valida." };
    }
    let fen = START_FEN;
    if (data.fen && data.fen.trim() && data.fen.trim() !== START_FEN) {
      try {
        const chess = new Chess(data.fen.trim());
        if (chess.isGameOver()) return { ok: false, error: "La posizione è già conclusa." };
        fen = chess.fen();
      } catch {
        return { ok: false, error: "FEN non valido." };
      }
    }
    const initialMs = data.initialMs == null ? null : Math.round(data.initialMs);
    const incrementMs = Math.round(data.incrementMs || 0);
    if (initialMs != null && (initialMs < 10_000 || initialMs > 3 * 60 * 60 * 1000)) {
      return { ok: false, error: "Tempo non valido." };
    }
    if (incrementMs < 0 || incrementMs > 180_000)
      return { ok: false, error: "Incremento non valido." };
    const level = levelById(data.level || 3);
    let color: "white" | "black" = data.color === "black" ? "black" : "white";
    if (data.color === "random") color = Math.random() < 0.5 ? "white" : "black";
    const guest = cleanName(data.guest, "Ospite");
    let whiteName = "Bianco";
    let blackName = "Nero";
    let whiteId: string | null = null;
    let blackId: string | null = null;
    let room: string | null = null;
    let status: GameStatus = "playing";
    if (data.mode === "engine") {
      const opp = `Stockfish · ${level.name}`;
      if (color === "white") {
        whiteName = me;
        blackName = opp;
        whiteId = context.userId;
      } else {
        blackName = me;
        whiteName = opp;
        blackId = context.userId;
      }
    } else if (data.mode === "local") {
      whiteName = color === "black" ? guest : me;
      blackName = color === "black" ? me : guest;
    } else {
      status = "waiting";
      room = roomCode();
      if (color === "white") {
        whiteName = me;
        blackName = "In attesa";
        whiteId = context.userId;
      } else {
        blackName = me;
        whiteName = "In attesa";
        blackId = context.userId;
      }
    }
    const rated = data.mode === "local" ? false : Boolean(data.rated);
    const bucket = bucketOf(initialMs, incrementMs);
    const rating = num(profile.rating, 1200);
    const rows = await sql<Row>`insert into games (
      owner_id, white_user_id, black_user_id, white_name, black_name, mode, status, rated,
      time_initial_ms, time_increment_ms, time_bucket, white_ms, black_ms, clock_at_ms,
      engine_level, engine_rating, initial_fen, fen, moves, pgn, room_code,
      white_rating_before, black_rating_before
    ) values (
      ${context.userId}, ${whiteId}, ${blackId}, ${whiteName}, ${blackName}, ${data.mode}, ${status}, ${rated},
      ${initialMs}, ${incrementMs}, ${bucket}, ${initialMs}, ${initialMs}, ${null},
      ${data.mode === "engine" ? level.level : null}, ${data.mode === "engine" ? level.rating : null},
      ${fen}, ${fen}, ${JSON.stringify([])}::jsonb, ${""}, ${room},
      ${whiteId ? rating : null}, ${blackId ? rating : null}
    ) returning *`;
    const game = rows[0];
    const moves: StoredMove[] = [];
    const pgn = pgnOf(game, moves, null);
    const named =
      await sql<Row>`update games set pgn = ${pgn} where id = ${num(game.id)} returning *`;
    return { ok: true, data: mapGame(named[0] ?? game) };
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
      return { ok: true, data: mapGame(game) };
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
      const again = await loadGame(sql, num(game.id));
      if (
        again &&
        (again.white_user_id === context.userId || again.black_user_id === context.userId)
      ) {
        return { ok: true, data: mapGame(again) };
      }
      return { ok: false, error: "La stanza è piena." };
    }
    return { ok: true, data: mapGame(updated[0]) };
  });

type MoveInput = {
  gameId: number;
  uci: string;
  expected: number;
  whiteMs: number | null;
  blackMs: number | null;
  localDate?: string;
  hour?: number;
};

export const pushMove = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: MoveInput) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const row = await loadGame(sql, Number(data.gameId));
    if (!row || !involved(row, context.userId)) return { ok: false, error: "Partita non trovata." };
    const stamp = stampOf(data);
    const live = await expireIfNeeded(sql, row, stamp.hour, stamp.playedOn);
    if (live.status !== "playing") return { ok: true, data: mapGame(live) };
    if (num(live.move_count) !== Number(data.expected)) {
      return { ok: false, error: "La posizione è cambiata. Ricarica la partita." };
    }
    const turn = turnOf(String(live.fen));
    if (live.mode === "online") {
      const seat = turn === "w" ? live.white_user_id : live.black_user_id;
      if (seat !== context.userId) return { ok: false, error: "Non è il tuo turno." };
    } else if (live.owner_id !== context.userId) {
      return { ok: false, error: "Non puoi muovere in questa partita." };
    }
    const moves = asMoves(live.moves);
    let chess: Chess;
    try {
      chess = replay(String(live.initial_fen), moves);
    } catch {
      return { ok: false, error: "Partita illeggibile." };
    }
    const played = playUci(chess, String(data.uci || ""));
    if (!played) return { ok: false, error: "Mossa illegale." };
    let whiteMs = numOrNull(live.white_ms);
    let blackMs = numOrNull(live.black_ms);
    let clockAt = numOrNull(live.clock_at_ms);
    if (live.mode === "online" && live.time_initial_ms != null) {
      const now = Date.now();
      const elapsed = clockAt ? now - clockAt : 0;
      if (turn === "w") whiteMs = num(whiteMs) - elapsed;
      else blackMs = num(blackMs) - elapsed;
      if ((whiteMs ?? 0) <= 0 || (blackMs ?? 0) <= 0) {
        const result: Result = turn === "w" ? "0-1" : "1-0";
        const done = await finalize(sql, live, result, "tempo", stamp.hour, stamp.playedOn, {
          whiteMs: turn === "w" ? 0 : whiteMs,
          blackMs: turn === "b" ? 0 : blackMs,
        });
        return { ok: true, data: mapGame(done ?? live) };
      }
      if (turn === "w") whiteMs = (whiteMs ?? 0) + num(live.time_increment_ms);
      else blackMs = (blackMs ?? 0) + num(live.time_increment_ms);
      clockAt = now;
    } else if (live.time_initial_ms != null) {
      whiteMs = data.whiteMs == null ? whiteMs : Math.max(0, Math.round(data.whiteMs));
      blackMs = data.blackMs == null ? blackMs : Math.max(0, Math.round(data.blackMs));
      if (turn === "w" && whiteMs != null) whiteMs += num(live.time_increment_ms);
      if (turn === "b" && blackMs != null) blackMs += num(live.time_increment_ms);
    }
    const next: StoredMove = {
      san: played.san,
      uci: played.lan,
      from: played.from,
      to: played.to,
      fen: played.after,
      whiteMs,
      blackMs,
    };
    const all = [...moves, next];
    const saved = await writePosition(sql, live, all, { whiteMs, blackMs, clockAt }, null);
    const outcome = outcomeOf(saved.chess);
    if (!outcome) return { ok: true, data: mapGame(saved.row) };
    const done = await finalize(
      sql,
      saved.row,
      outcome.result,
      outcome.reason,
      stamp.hour,
      stamp.playedOn,
      { whiteMs, blackMs },
    );
    return { ok: true, data: mapGame(done ?? saved.row) };
  });

export const endGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    (input: {
      gameId: number;
      kind: "resign" | "timeout" | "draw";
      loser?: "w" | "b";
      localDate?: string;
      hour?: number;
    }) => input,
  )
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const row = await loadGame(sql, Number(data.gameId));
    if (!row || !involved(row, context.userId)) return { ok: false, error: "Partita non trovata." };
    if (row.status !== "playing") return { ok: true, data: mapGame(row) };
    const stamp = stampOf(data);
    if (data.kind === "draw") {
      if (row.mode === "local" && row.owner_id === context.userId) {
        const done = await finalize(sql, row, "1/2-1/2", "accordo", stamp.hour, stamp.playedOn);
        return { ok: true, data: mapGame(done ?? row) };
      }
      if (row.mode === "engine" && row.owner_id === context.userId) {
        const chess = replay(String(row.initial_fen), asMoves(row.moves));
        const calm = Math.abs(materialBalance(chess)) <= 2 && num(row.move_count) >= 30;
        const long = num(row.move_count) >= 60;
        if (!calm && !long) return { ok: false, error: "Stockfish rifiuta la patta." };
        const done = await finalize(sql, row, "1/2-1/2", "accordo", stamp.hour, stamp.playedOn);
        return { ok: true, data: mapGame(done ?? row) };
      }
      if (row.mode === "online") {
        const my =
          row.white_user_id === context.userId
            ? "w"
            : row.black_user_id === context.userId
              ? "b"
              : null;
        if (!my) return { ok: false, error: "Non sei seduto a questo tavolo." };
        if (row.draw_offer && row.draw_offer !== my) {
          const done = await finalize(sql, row, "1/2-1/2", "accordo", stamp.hour, stamp.playedOn);
          return { ok: true, data: mapGame(done ?? row) };
        }
        const updated =
          await sql<Row>`update games set draw_offer = ${my} where id = ${num(row.id)} returning *`;
        return { ok: true, data: mapGame(updated[0] ?? row) };
      }
      return { ok: false, error: "Patta non disponibile." };
    }
    let loser: "w" | "b" | null = data.loser === "w" || data.loser === "b" ? data.loser : null;
    if (row.mode === "online") {
      if (data.kind === "timeout") {
        const current = await expireIfNeeded(sql, row, stamp.hour, stamp.playedOn);
        return { ok: true, data: mapGame(current) };
      }
      loser =
        row.white_user_id === context.userId
          ? "w"
          : row.black_user_id === context.userId
            ? "b"
            : null;
    } else if (row.owner_id !== context.userId) {
      return { ok: false, error: "Non puoi chiudere questa partita." };
    } else if (row.mode === "engine") {
      loser = row.white_user_id === context.userId ? "w" : "b";
      if (data.kind === "timeout")
        loser = data.loser === "w" || data.loser === "b" ? data.loser : loser;
    } else if (!loser) {
      loser = turnOf(String(row.fen));
    }
    if (!loser) return { ok: false, error: "Manca il colore." };
    const result: Result = loser === "w" ? "0-1" : "1-0";
    const reason = data.kind === "timeout" ? "tempo" : "abbandono";
    const clocks =
      data.kind === "timeout"
        ? {
            whiteMs: loser === "w" ? 0 : numOrNull(row.white_ms),
            blackMs: loser === "b" ? 0 : numOrNull(row.black_ms),
          }
        : undefined;
    const done = await finalize(sql, row, result, reason, stamp.hour, stamp.playedOn, clocks);
    return { ok: true, data: mapGame(done ?? row) };
  });

function materialBalance(chess: Chess): number {
  const val: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let s = 0;
  for (const line of chess.board()) {
    for (const p of line) {
      if (!p) continue;
      s += (p.color === "w" ? 1 : -1) * (val[p.type] ?? 0);
    }
  }
  return s;
}

export const undoMove = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { gameId: number }) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const row = await loadGame(sql, Number(data.gameId));
    if (!row || row.owner_id !== context.userId)
      return { ok: false, error: "Non puoi ritirare la mossa." };
    if (row.status !== "playing" || (row.mode !== "engine" && row.mode !== "local")) {
      return { ok: false, error: "Ritiro non disponibile." };
    }
    const moves = asMoves(row.moves);
    if (!moves.length) return { ok: false, error: "Non c'è nulla da ritirare." };
    let drop = 1;
    if (row.mode === "engine") {
      const humanWhite = row.white_user_id === context.userId;
      const turn = turnOf(String(row.fen));
      const humanTurn = humanWhite ? turn === "w" : turn === "b";
      if (humanTurn && moves.length >= 2) drop = 2;
    }
    const next = moves.slice(0, moves.length - drop);
    const prev = next[next.length - 1];
    const clocks = {
      whiteMs: prev ? prev.whiteMs : numOrNull(row.time_initial_ms),
      blackMs: prev ? prev.blackMs : numOrNull(row.time_initial_ms),
      clockAt: numOrNull(row.clock_at_ms),
    };
    const saved = await writePosition(sql, row, next, clocks, null);
    return { ok: true, data: mapGame(saved.row) };
  });

export const saveAnalysis = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { gameId: number; plies: PlyNote[] }) => input)
  .handler(async ({ context, data }): Promise<Ok<GameDTO>> => {
    const sql = await getSql();
    const row = await loadGame(sql, Number(data.gameId));
    if (!row || !involved(row, context.userId)) return { ok: false, error: "Partita non trovata." };
    if (row.status !== "finished") return { ok: false, error: "Analizza una partita conclusa." };
    const moves = asMoves(row.moves);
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
    for (const uid of participants(updated[0] ?? row)) await syncAchievements(sql, uid);
    return { ok: true, data: mapGame(updated[0] ?? row) };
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
    const stamp = stampOf(data);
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
      const white = cleanName(headers.White, "Bianco");
      const black = cleanName(headers.Black, "Nero");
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
    if (stamp.playedOn) await touchDay(sql, context.userId, stamp.playedOn);
    await syncAchievements(sql, context.userId);
    return { ok: true, data: { count } };
  });

export const deleteGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { gameId: number }) => input)
  .handler(async ({ context, data }): Promise<Ok<{ id: number }>> => {
    const sql = await getSql();
    const row = await loadGame(sql, Number(data.gameId));
    if (!row || row.owner_id !== context.userId)
      return { ok: false, error: "Non puoi eliminare questa partita." };
    if (row.mode === "online" && row.status === "playing") {
      return { ok: false, error: "Partita online in corso." };
    }
    await sql`delete from games where id = ${num(row.id)} and owner_id = ${context.userId}`;
    return { ok: true, data: { id: num(row.id) } };
  });

export { resultLabel };
