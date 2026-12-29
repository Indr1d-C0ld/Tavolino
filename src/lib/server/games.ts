import { Chess } from "chess.js";
import type { Sql } from "@/lib/db";
import { flagResult, serverClock } from "@/lib/chess/clock";
import {
  START_FEN,
  bucketOf,
  buildPgn,
  detectOpening,
  factsOf,
  levelById,
  materialScore,
  outcomeOf,
  playUci,
  rate,
  replay,
  scoreFor,
  timeControlTag,
  turnOf,
  validDate,
  type GameStatus,
  type Mode,
  type PlyNote,
  type Result,
  type StoredMove,
} from "@/lib/chess/domain";
import {
  asJson,
  ensureProfile,
  iso,
  num,
  numOrNull,
  str,
  syncAchievements,
  type Row,
} from "./profile";
import { holdSeat, type Caller } from "./seats";

/**
 * Le regole delle partite, senza niente di HTTP: le funzioni server di `chess.ts` verificano
 * la sessione e chiamano queste, i test le chiamano con un database temporaneo.
 *
 * Ogni modifica passa da `changeGame`: riga bloccata e una sola transazione, così due
 * richieste arrivate insieme non assegnano due volte i punti e una mossa che dà matto non può
 * restare registrata in una partita ancora aperta.
 */

export type Ok<T> = { ok: true; data: T } | { ok: false; error: string };
export type Stamp = { playedOn: string | null; hour: number | null };

const NOT_FOUND = "Partita non trovata.";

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
  /** Ora del server al momento della risposta: l'orologio non si fida di quella del dispositivo. */
  serverNow: number;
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

export function asMoves(v: unknown): StoredMove[] {
  const parsed = asJson<unknown>(v, []);
  return Array.isArray(parsed) ? (parsed as StoredMove[]) : [];
}
function asPlies(v: unknown): PlyNote[] | null {
  if (v == null) return null;
  const parsed = asJson<unknown>(v, null);
  return Array.isArray(parsed) ? (parsed as PlyNote[]) : null;
}

export function mapGame(row: Row, slim = false): GameDTO {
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
    serverNow: Date.now(),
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

/** Il colore di un giocatore in questa partita, se è seduto a uno dei due lati. */
function sideOf(row: Row, uid: string): "w" | "b" | null {
  return row.white_user_id === uid ? "w" : row.black_user_id === uid ? "b" : null;
}

export function stampOf(input: { localDate?: unknown; hour?: unknown }): Stamp {
  const playedOn =
    typeof input.localDate === "string" && validDate(input.localDate) ? input.localDate : null;
  const hour =
    typeof input.hour === "number" && input.hour >= 0 && input.hour < 24
      ? Math.floor(input.hour)
      : null;
  return { playedOn, hour };
}

export async function touchDay(sql: Sql, uid: string, playedOn: string | null) {
  if (!playedOn) return;
  await sql`update profiles set play_days = play_days + 1, last_played_on = ${playedOn}
    where user_id = ${uid} and last_played_on is distinct from ${playedOn}::date`;
}

export function participants(row: Row): string[] {
  const ids = new Set<string>();
  if (row.white_user_id) ids.add(String(row.white_user_id));
  if (row.black_user_id) ids.add(String(row.black_user_id));
  if (row.mode === "local" || row.mode === "import") ids.add(String(row.owner_id));
  return [...ids];
}

export async function loadGame(sql: Sql, id: number): Promise<Row | null> {
  if (!Number.isInteger(id)) return null;
  const rows = await sql<Row>`select * from games where id = ${id}`;
  return rows[0] ?? null;
}

/**
 * Cambia una partita: `work` riceve la riga bloccata e restituisce quella nuova, oppure il
 * motivo del rifiuto (prima di aver scritto qualcosa). Giorni di gioco e traguardi si contano
 * dopo, a partita salvata: se falliscono non si perde la mossa, e si ricalcolano comunque.
 */
async function changeGame(
  sql: Sql,
  id: number,
  stamp: Stamp,
  work: (tx: Sql, row: Row) => Promise<Row | string>,
): Promise<Ok<GameDTO>> {
  if (!Number.isInteger(id)) return { ok: false, error: NOT_FOUND };
  let closed = false;
  const out = await sql.transaction(async (tx) => {
    const [row] = await tx<Row>`select * from games where id = ${id} for update`;
    if (!row) return NOT_FOUND;
    const next = await work(tx, row);
    closed = typeof next !== "string" && row.status !== "finished" && next.status === "finished";
    return next;
  });
  if (typeof out === "string") return { ok: false, error: out };
  if (closed) {
    try {
      for (const uid of participants(out)) {
        await touchDay(sql, uid, stamp.playedOn);
        await syncAchievements(sql, uid);
      }
    } catch (err) {
      console.error("[tavolino] traguardi:", err instanceof Error ? err.message : err);
    }
  }
  return { ok: true, data: mapGame(out) };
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

type Clocks = { whiteMs: number | null; blackMs: number | null };

async function writePosition(
  tx: Sql,
  row: Row,
  moves: StoredMove[],
  clocks: Clocks & { clockAt: number | null },
) {
  const chess = replay(String(row.initial_fen), moves);
  const facts = factsOf(chess);
  const opening = facts.sans.length ? detectOpening(facts.sans) : null;
  const [updated] = await tx<Row>`update games set
    fen = ${chess.fen()},
    moves = ${JSON.stringify(moves)}::jsonb,
    pgn = ${pgnOf(row, moves, str(row.result))},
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
    draw_offer = null
    where id = ${num(row.id)}
    returning *`;
  return { row: updated, chess };
}

async function ratedCount(tx: Sql, uid: string): Promise<number> {
  const rows =
    await tx<Row>`select count(*) as n from games where rated and status = 'finished' and (white_user_id = ${uid} or black_user_id = ${uid})
      and finished_at > coalesce((select stats_since from profiles where user_id = ${uid}), '-infinity'::timestamptz)`;
  return num(rows[0]?.n);
}

/** Chiude la partita e, se è valutata, sposta i punteggi. Sempre dentro `changeGame`. */
async function finalize(
  tx: Sql,
  row: Row,
  end: { result: Result; reason: string },
  stamp: Stamp,
  clocks?: Clocks,
): Promise<Row> {
  const id = num(row.id);
  const { result, reason } = end;
  const delta: { w: number | null; b: number | null } = { w: null, b: null };
  if (row.rated) {
    const seats = (["w", "b"] as const).map((color) => ({
      color,
      uid: str(color === "w" ? row.white_user_id : row.black_user_id),
    }));
    // Le righe dei profili si bloccano in ordine fisso: due partite che finiscono insieme
    // non si sovrascrivono il punteggio e non si aspettano a vicenda.
    const profiles = new Map<string, Row>();
    for (const uid of seats.flatMap((s) => (s.uid ? [s.uid] : [])).sort()) {
      const [p] = await tx<Row>`select * from profiles where user_id = ${uid} for update`;
      if (p) profiles.set(uid, p);
    }
    const ratingOf = (uid: string | null) =>
      num(uid ? profiles.get(uid)?.rating : row.engine_rating, 1200);
    for (const [i, { color, uid }] of seats.entries()) {
      const profile = uid ? profiles.get(uid) : undefined;
      if (!uid || !profile) continue;
      const before = num(profile.rating, 1200);
      const score = scoreFor(color, result);
      const computed = rate(before, ratingOf(seats[1 - i].uid), score, await ratedCount(tx, uid));
      const streak = score === 1 ? num(profile.current_streak) + 1 : 0;
      await tx`update profiles set
        rating = ${computed.next},
        rd = ${Math.max(45, Math.round(num(profile.rd, 220) * 0.94))},
        peak_rating = ${Math.max(num(profile.peak_rating, before), computed.next)},
        current_streak = ${streak},
        best_streak = ${Math.max(num(profile.best_streak), streak)}
        where user_id = ${uid}`;
      await tx`insert into rating_points (user_id, rating, delta, game_id)
        values (${uid}, ${computed.next}, ${computed.delta}, ${id})`;
      delta[color] = computed.delta;
    }
  }
  const [done] = await tx<Row>`update games set
    status = 'finished',
    result = ${result},
    result_reason = ${reason},
    pgn = ${pgnOf(row, asMoves(row.moves), result)},
    finished_at = now(),
    finished_hour = ${stamp.hour},
    played_on = ${stamp.playedOn},
    white_ms = ${clocks ? clocks.whiteMs : numOrNull(row.white_ms)},
    black_ms = ${clocks ? clocks.blackMs : numOrNull(row.black_ms)},
    white_rating_delta = ${delta.w},
    black_rating_delta = ${delta.b},
    draw_offer = null
    where id = ${id}
    returning *`;
  return done;
}

/** Quanto resta a chi muove, se il tempo lo tiene il server; null se non sta scorrendo. */
function serverRemain(row: Row): number | null {
  if (
    !serverClock(String(row.mode)) ||
    row.status !== "playing" ||
    row.time_initial_ms == null ||
    row.clock_at_ms == null
  )
    return null;
  const mine = turnOf(String(row.fen)) === "w" ? row.white_ms : row.black_ms;
  return num(mine) - (Date.now() - num(row.clock_at_ms));
}

function flag(tx: Sql, row: Row, loser: "w" | "b", stamp: Stamp): Promise<Row> {
  return finalize(tx, row, flagResult(String(row.fen), loser), stamp, {
    whiteMs: loser === "w" ? 0 : numOrNull(row.white_ms),
    blackMs: loser === "b" ? 0 : numOrNull(row.black_ms),
  });
}

async function expireIfNeeded(tx: Sql, row: Row, stamp: Stamp): Promise<Row> {
  const remain = serverRemain(row);
  if (remain == null || remain > 0) return row;
  return flag(tx, row, turnOf(String(row.fen)), stamp);
}

function roomCode(): string {
  const alph = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alph[b % alph.length]).join("");
}

export function cleanName(value: unknown, fallback: string): string {
  const name = String(value ?? "")
    .trim()
    .slice(0, 24);
  return name || fallback;
}

/**
 * Chi ha aperto un tavolo in due agisce anche per l'altro giocatore: può farlo solo finché
 * l'altro è seduto a questo dispositivo. Restituisce il motivo del rifiuto, o null.
 */
async function tableDenied(tx: Sql, who: Caller, row: Row): Promise<string | null> {
  if (row.owner_id !== who.userId)
    return "Questa partita si gioca sul dispositivo di chi l'ha aperta.";
  const rivalWhite = row.black_user_id === who.userId;
  const rivalId = str(rivalWhite ? row.white_user_id : row.black_user_id);
  if (rivalId && (await holdSeat(tx, who, rivalId))) return null;
  const name = String(rivalWhite ? row.white_name : row.black_name);
  return `Manca ${name}: per continuare serve la sua password su questo dispositivo.`;
}

export async function readGame(
  sql: Sql,
  who: Caller,
  id: number,
  stamp: Stamp,
): Promise<Ok<GameDTO>> {
  const row = await loadGame(sql, id);
  // L'admin può aprire le partite dal pannello, senza toccarle.
  if (!row || !(involved(row, who.userId) || who.isAdmin)) return { ok: false, error: NOT_FOUND };
  const remain = serverRemain(row);
  if (remain == null || remain > 0) return { ok: true, data: mapGame(row) };
  return changeGame(sql, id, stamp, (tx, fresh) => expireIfNeeded(tx, fresh, stamp));
}

export type CreateInput = {
  mode: "engine" | "local" | "table" | "online";
  color: "white" | "black" | "random";
  rated: boolean;
  initialMs: number | null;
  incrementMs: number;
  level: number;
  guest: string;
  fen: string;
  /** Solo per `table`: l'altro giocatore, già seduto a questo dispositivo. */
  rivalId?: string;
};

export async function createGame(sql: Sql, who: Caller, data: CreateInput): Promise<Ok<GameDTO>> {
  if (!["engine", "local", "table", "online"].includes(data.mode))
    return { ok: false, error: "Modalità non valida." };
  let fen = START_FEN;
  const wanted = String(data.fen ?? "").trim();
  if (wanted && wanted !== START_FEN) {
    try {
      const chess = new Chess(wanted);
      if (chess.isGameOver()) return { ok: false, error: "La posizione è già conclusa." };
      fen = chess.fen();
    } catch {
      return { ok: false, error: "FEN non valido." };
    }
  }
  const initialMs = data.initialMs == null ? null : Math.round(Number(data.initialMs));
  const incrementMs = initialMs == null ? 0 : Math.round(Number(data.incrementMs ?? 0));
  // Scritto al positivo: NaN non supera nessun confronto e quindi viene respinto.
  if (initialMs != null && !(initialMs >= 10_000 && initialMs <= 3 * 60 * 60 * 1000))
    return { ok: false, error: "Tempo non valido." };
  if (!(incrementMs >= 0 && incrementMs <= 180_000))
    return { ok: false, error: "Incremento non valido." };

  const profile = await ensureProfile(sql, who.userId);
  const mine = {
    id: who.userId as string | null,
    name: String(profile.display_name),
    rating: num(profile.rating, 1200) as number | null,
  };
  const level = levelById(Number(data.level) || 3);
  let rival = { id: null as string | null, name: "In attesa", rating: null as number | null };
  if (data.mode === "engine") rival.name = `Stockfish · ${level.name}`;
  if (data.mode === "local") {
    // Con un nome scritto a mano la partita non è di nessun account: si conta fra quelle in casa.
    mine.id = null;
    mine.rating = null;
    rival.name = cleanName(data.guest, "Ospite");
  }
  if (data.mode === "table") {
    const rivalId = String(data.rivalId ?? "");
    if (
      who.isAnonymous ||
      !rivalId ||
      rivalId === who.userId ||
      !(await holdSeat(sql, who, rivalId))
    )
      return { ok: false, error: "L'altro giocatore deve prima sedersi con la sua password." };
    const other = await ensureProfile(sql, rivalId);
    rival = { id: rivalId, name: String(other.display_name), rating: num(other.rating, 1200) };
  }

  let color = data.color === "black" ? "black" : "white";
  if (data.color === "random") color = Math.random() < 0.5 ? "white" : "black";
  const [white, black] = color === "white" ? [mine, rival] : [rival, mine];
  // Valutata solo dalla posizione iniziale: con una FEN già vinta il punteggio non vorrebbe dire niente.
  const rated = data.mode !== "local" && fen === START_FEN && Boolean(data.rated);
  // Con il motore o un ospite l'orologio parte subito e lo mostra il dispositivo; il server
  // segna l'ora solo per controllare chi dichiara il tempo scaduto. Negli altri casi parte
  // quando i giocatori ci sono tutti e due: a distanza all'arrivo del secondo, allo stesso
  // tavolo con la prima mossa.
  const clockAt = initialMs != null && !serverClock(data.mode) ? Date.now() : null;
  const pgn = buildPgn({
    initialFen: fen,
    white: white.name,
    black: black.name,
    result: null,
    moves: [],
    time: timeControlTag(initialMs, incrementMs),
  });
  const [game] = await sql<Row>`insert into games (
      owner_id, white_user_id, black_user_id, white_name, black_name, mode, status, rated,
      time_initial_ms, time_increment_ms, time_bucket, white_ms, black_ms, clock_at_ms,
      engine_level, engine_rating, initial_fen, fen, moves, pgn, room_code,
      white_rating_before, black_rating_before
    ) values (
      ${who.userId}, ${white.id}, ${black.id}, ${white.name}, ${black.name}, ${data.mode},
      ${data.mode === "online" ? "waiting" : "playing"}, ${rated},
      ${initialMs}, ${incrementMs}, ${bucketOf(initialMs, incrementMs)}, ${initialMs}, ${initialMs}, ${clockAt},
      ${data.mode === "engine" ? level.level : null}, ${data.mode === "engine" ? level.rating : null},
      ${fen}, ${fen}, '[]'::jsonb, ${pgn}, ${data.mode === "online" ? roomCode() : null},
      ${white.rating}, ${black.rating}
    ) returning *`;
  return { ok: true, data: mapGame(game) };
}

export type MoveInput = {
  gameId: number;
  uci: string;
  expected: number;
  whiteMs: number | null;
  blackMs: number | null;
};

export function pushMove(
  sql: Sql,
  who: Caller,
  data: MoveInput,
  stamp: Stamp,
): Promise<Ok<GameDTO>> {
  return changeGame(sql, Number(data.gameId), stamp, async (tx, row) => {
    if (!involved(row, who.userId)) return NOT_FOUND;
    const live = await expireIfNeeded(tx, row, stamp);
    if (live.status !== "playing") return live;
    if (num(live.move_count) !== Number(data.expected))
      return "La posizione è cambiata. Ricarica la partita.";
    const turn = turnOf(String(live.fen));
    if (live.mode === "online") {
      if (sideOf(live, who.userId) !== turn) return "Non è il tuo turno.";
    } else if (live.mode === "table") {
      const denied = await tableDenied(tx, who, live);
      if (denied) return denied;
    } else if (live.owner_id !== who.userId) return "Non puoi muovere in questa partita.";

    const moves = asMoves(live.moves);
    let chess: Chess;
    try {
      chess = replay(String(live.initial_fen), moves);
    } catch {
      return "Partita illeggibile.";
    }
    const played = playUci(chess, String(data.uci || ""));
    if (!played) return "Mossa illegale.";

    let whiteMs = numOrNull(live.white_ms);
    let blackMs = numOrNull(live.black_ms);
    let clockAt = numOrNull(live.clock_at_ms);
    if (live.time_initial_ms != null) {
      const now = Date.now();
      const started = clockAt != null || !serverClock(String(live.mode));
      if (serverClock(String(live.mode))) {
        // `expireIfNeeded` ha già chiuso la partita se il tempo era finito.
        const elapsed = clockAt == null ? 0 : now - clockAt;
        if (turn === "w") whiteMs = Math.max(1, num(whiteMs) - elapsed);
        else blackMs = Math.max(1, num(blackMs) - elapsed);
      } else {
        whiteMs = declared(data.whiteMs, whiteMs);
        blackMs = declared(data.blackMs, blackMs);
      }
      // La prima mossa fa partire l'orologio: non ha consumato tempo e non ne guadagna.
      const bonus = started ? num(live.time_increment_ms) : 0;
      if (turn === "w") whiteMs = num(whiteMs) + bonus;
      else blackMs = num(blackMs) + bonus;
      clockAt = now;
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
    const saved = await writePosition(tx, live, [...moves, next], { whiteMs, blackMs, clockAt });
    const outcome = outcomeOf(saved.chess);
    return outcome ? finalize(tx, saved.row, outcome, stamp) : saved.row;
  });
}

/** Tempo dichiarato dal dispositivo (motore, ospite): mai più di quello che c'era. */
function declared(value: unknown, before: number | null): number | null {
  if (value == null || !Number.isFinite(Number(value)) || before == null) return before;
  return Math.max(0, Math.min(before, Math.round(Number(value))));
}

/** Tolleranza sul tempo scaduto dichiarato da un dispositivo. */
const FLAG_SLACK_MS = 2_000;

export type EndInput = {
  gameId: number;
  kind: "resign" | "timeout" | "draw";
  loser?: "w" | "b";
};

export function endGame(sql: Sql, who: Caller, data: EndInput, stamp: Stamp): Promise<Ok<GameDTO>> {
  return changeGame(sql, Number(data.gameId), stamp, async (tx, row) => {
    if (!involved(row, who.userId)) return NOT_FOUND;
    const live = await expireIfNeeded(tx, row, stamp);
    if (live.status !== "playing") return live;
    const mode = String(live.mode);
    const mine = sideOf(live, who.userId);
    const owner = live.owner_id === who.userId;
    const agreed = { result: "1/2-1/2" as const, reason: "accordo" };

    if (data.kind === "timeout") {
      // Il tempo lo tiene il server: se non è finito, non è finito.
      if (serverClock(mode)) return live;
      if (!owner) return "Non puoi chiudere questa partita.";
      const turn = turnOf(String(live.fen));
      if (live.time_initial_ms == null) return "Questa partita è senza orologio.";
      const left = num(turn === "w" ? live.white_ms : live.black_ms);
      const since = live.clock_at_ms == null ? Infinity : Date.now() - num(live.clock_at_ms);
      if (data.loser !== turn || since + FLAG_SLACK_MS < left)
        return "Il tempo non è ancora scaduto.";
      return flag(tx, live, turn, stamp);
    }

    if (data.kind === "draw") {
      if (mode === "table") {
        const denied = await tableDenied(tx, who, live);
        return denied ?? finalize(tx, live, agreed, stamp);
      }
      if (mode === "local" && owner) return finalize(tx, live, agreed, stamp);
      if (mode === "engine" && owner) {
        const chess = replay(String(live.initial_fen), asMoves(live.moves));
        const calm = Math.abs(materialScore(chess)) <= 2 && num(live.move_count) >= 30;
        if (!calm && num(live.move_count) < 60) return "Stockfish rifiuta la patta.";
        return finalize(tx, live, agreed, stamp);
      }
      if (mode === "online") {
        if (!mine) return "Non sei seduto a questo tavolo.";
        if (live.draw_offer && live.draw_offer !== mine) return finalize(tx, live, agreed, stamp);
        const [offered] =
          await tx<Row>`update games set draw_offer = ${mine} where id = ${num(live.id)} returning *`;
        return offered;
      }
      return "Patta non disponibile.";
    }

    if (data.kind !== "resign") return "Richiesta non valida.";
    const asked = data.loser === "w" || data.loser === "b" ? data.loser : null;
    let loser = mine;
    if (mode === "local") {
      if (!owner) return "Non puoi chiudere questa partita.";
      loser = asked ?? turnOf(String(live.fen));
    } else if (mode === "table" && asked && asked !== mine) {
      // Ognuno abbandona per sé, anche dal proprio dispositivo; per l'altro serve che sia seduto qui.
      const denied = await tableDenied(tx, who, live);
      if (denied) return denied;
      loser = asked;
    }
    if (!loser) return "Manca il colore.";
    return finalize(
      tx,
      live,
      { result: loser === "w" ? "0-1" : "1-0", reason: "abbandono" },
      stamp,
    );
  });
}

export function undoMove(sql: Sql, who: Caller, gameId: number): Promise<Ok<GameDTO>> {
  return changeGame(sql, Number(gameId), { playedOn: null, hour: null }, async (tx, row) => {
    if (row.owner_id !== who.userId) return "Non puoi ritirare la mossa.";
    const mode = String(row.mode);
    if (row.status !== "playing" || !["engine", "local", "table"].includes(mode))
      return "Ritiro non disponibile.";
    if (mode === "table") {
      if (row.rated) return "In una partita valutata fra due giocatori le mosse non si ritirano.";
      const denied = await tableDenied(tx, who, row);
      if (denied) return denied;
    }
    const moves = asMoves(row.moves);
    if (!moves.length) return "Non c'è nulla da ritirare.";
    let drop = 1;
    if (mode === "engine" && sideOf(row, who.userId) === turnOf(String(row.fen)))
      drop = Math.min(2, moves.length);
    const next = moves.slice(0, moves.length - drop);
    const prev = next.at(-1);
    const saved = await writePosition(tx, row, next, {
      whiteMs: prev ? prev.whiteMs : numOrNull(row.time_initial_ms),
      blackMs: prev ? prev.blackMs : numOrNull(row.time_initial_ms),
      // Allo stesso tavolo, tornati all'inizio, l'orologio riparte con la prima mossa.
      clockAt:
        row.time_initial_ms == null || (serverClock(mode) && !next.length) ? null : Date.now(),
    });
    if (!saved.row.rated) return saved.row;
    // Ritirare è permesso, ma la partita smette di contare per il punteggio.
    const [plain] =
      await tx<Row>`update games set rated = false where id = ${num(row.id)} returning *`;
    return plain;
  });
}

/** Toglie una partita dal proprio archivio; se è anche di un altro account, a lui resta. */
export async function deleteGame(
  sql: Sql,
  who: Caller,
  gameId: number,
): Promise<Ok<{ id: number }>> {
  const row = await loadGame(sql, Number(gameId));
  if (!row || !involved(row, who.userId)) return { ok: false, error: NOT_FOUND };
  const id = num(row.id);
  if (serverClock(String(row.mode)) && row.status === "playing")
    return { ok: false, error: "La partita è in corso: va prima conclusa." };
  if (row.white_user_id && row.black_user_id && row.white_user_id !== row.black_user_id) {
    await sql`insert into hidden_games (user_id, game_id) values (${who.userId}, ${id}) on conflict do nothing`;
    return { ok: true, data: { id } };
  }
  if (row.owner_id !== who.userId)
    return { ok: false, error: "Non puoi eliminare questa partita." };
  await sql`delete from games where id = ${id} and owner_id = ${who.userId}`;
  return { ok: true, data: { id } };
}
