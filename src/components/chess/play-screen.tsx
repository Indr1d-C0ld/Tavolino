import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Chess } from "chess.js";
import { Board, type Arrow } from "./board";
import { GamePanel } from "./game-panel";
import { PieceDefs, PieceSvg } from "./pieces";
import { Setup, type PlayMode } from "./setup";
import { useSeats, useTableLayout } from "./table-setup";
import { frameTexture, squareTexture } from "./textures";
import { Btn, Field, FieldGroup, Panel, TextInput } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { remaining, serverClock, sharedScreen } from "@/lib/chess/clock";
import { engine, whiteEval, type EngineState } from "@/lib/chess/engine";
import { playWood } from "@/lib/chess/sound";
import {
  BOARD_THEMES,
  DEFAULT_PREFS,
  LEVELS,
  START_FEN,
  PIECE_SETS,
  TIME_PRESETS,
  formatClock,
  levelById,
  localStamp,
  playUci,
  themeById,
  turnOf,
  type BoardTheme,
  type PieceSetId,
  type Prefs,
} from "@/lib/chess/domain";
import {
  createGame,
  endGame,
  getGame,
  getMe,
  joinRoom,
  listGames,
  pushMove,
  undoMove,
  updateProfile,
  type GameDTO,
} from "@/lib/server/chess";
import { useWakeLock } from "@/lib/use-wake-lock";

/** Partita in memoria, con l'istante (di questo dispositivo) in cui è arrivata dal server. */
type LiveGame = GameDTO & { seenAt: number };

const seen = (game: GameDTO): LiveGame => ({ ...game, seenAt: Date.now() });

/** Quanto spesso si richiede la partita quando a muoverla può essere un altro dispositivo. */
function pollEvery(game: GameDTO | undefined, uid: string | undefined): number | false {
  if (!game || game.status === "finished") return false;
  if (game.mode === "online") return 1200;
  // Allo stesso tavolo muove solo chi ospita: l'altro, dal suo dispositivo, guarda o abbandona.
  if (game.mode === "table") return game.ownerId === uid ? 10_000 : 2_500;
  return false;
}

/** Partita rimasta aperta, proposta mentre se ne prepara un'altra. */
function OpenGame({ uid, onResume }: { uid: string | undefined; onResume: (id: number) => void }) {
  const games = useQuery({
    queryKey: ["games"],
    enabled: Boolean(uid),
    queryFn: async () => {
      const res = await listGames();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  const open = games.data?.find((g) => g.status === "playing" || g.status === "waiting");
  if (!open) return null;
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2">
      <p className="min-w-0 text-sm">
        <span className="block text-xs text-muted">
          {open.status === "waiting" ? "Stanza aperta" : "Partita in corso"}
        </span>
        <span className="block truncate">
          {open.whiteName} — {open.blackName}
        </span>
      </p>
      <Btn onClick={() => onResume(open.id)}>Riprendi</Btn>
    </div>
  );
}

export function PlayScreen({
  gameId: id,
  room,
  startFen,
  onGame,
}: {
  /** Partita aperta: sta nell'indirizzo, così resta la stessa ricaricando la pagina. */
  gameId: number | null;
  room?: string;
  startFen?: string;
  onGame: (id: number | null) => void;
}) {
  const qc = useQueryClient();
  const user = useCurrentUser();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await getMe();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  const uid = me.data?.userId;
  const [error, setError] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [engineLabel, setEngineLabel] = useState("Stockfish 19");
  const [engineState, setEngineState] = useState<EngineState>(engine.state);
  const [liveCp, setLiveCp] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  /** Quando è cambiata la posizione, e quando si è detto al server che un tempo è finito. */
  const anchor = useRef(Date.now());
  const flagged = useRef(0);
  const joined = useRef(false);

  const [mode, setMode] = useState<PlayMode>("engine");
  const [color, setColor] = useState<"white" | "black" | "random">(
    startFen && turnOf(startFen) === "b" ? "black" : "white",
  );
  const [preset, setPreset] = useState("none");
  const [customMin, setCustomMin] = useState(10);
  const [customInc, setCustomInc] = useState(0);
  const [useCustom, setUseCustom] = useState(false);
  const [chosenLevel, setLevel] = useState<number | null>(null);
  const [rated, setRated] = useState(true);
  const [guest, setGuest] = useState("Ospite");
  const [rivalPick, setRivalPick] = useState<string | null>(null);
  const [fen, setFen] = useState(startFen ?? "");
  const [code, setCode] = useState(room ?? "");
  const [copied, setCopied] = useState(false);

  const prefs: Prefs = me.data?.prefs ?? DEFAULT_PREFS;

  // Finché non si sceglie, l'avversario proposto è quello più vicino al proprio punteggio.
  const level =
    chosenLevel ??
    [...LEVELS].sort(
      (a, b) =>
        Math.abs(a.rating - (me.data?.rating ?? 1200)) -
        Math.abs(b.rating - (me.data?.rating ?? 1200)),
    )[0].level;

  /** Mossa appena giocata, mostrata subito mentre il server la registra. */
  const [ahead, setAhead] = useState<{
    count: number;
    fen: string;
    last: { from: string; to: string };
  } | null>(null);
  /** Semimossa che si sta riguardando; null = la posizione attuale. */
  const [look, setLook] = useState<number | null>(null);
  const [hint, setHint] = useState<Arrow | null>(null);
  const [hinting, setHinting] = useState(false);

  const gameQuery = useQuery({
    queryKey: ["live", id],
    enabled: id != null,
    queryFn: async () => {
      const res = await getGame({ data: { id: id as number, ...localStamp() } });
      if (!res.ok) throw new Error(res.error);
      // Una risposta partita prima dell'ultima mossa può arrivare dopo: non la cancella.
      const held = qc.getQueryData<LiveGame>(["live", id]);
      return held && held.serverNow > res.data.serverNow ? held : seen(res.data);
    },
    refetchInterval: (query) => pollEvery(query.state.data, uid),
  });
  const game = id != null ? (gameQuery.data ?? null) : null;
  const host = Boolean(game && uid && game.ownerId === uid);
  const shared = Boolean(game && sharedScreen(game.mode));

  /** Mette in memoria la partita appena ricevuta e, se è finita, aggiorna punteggi ed elenchi. */
  function keep(next: GameDTO) {
    qc.setQueryData(["live", next.id], seen(next));
    if (next.status !== "finished") return;
    for (const key of ["me", "games", "growth"]) void qc.invalidateQueries({ queryKey: [key] });
    // Al tavolo cambiano anche i punti dell'altro, mostrati accanto al suo nome.
    if (next.mode === "table") void qc.invalidateQueries({ queryKey: ["seats"] });
  }

  function open(next: GameDTO) {
    keep(next);
    void qc.invalidateQueries({ queryKey: ["games"] });
    setError(null);
    setLiveCp(null);
    onGame(next.id);
  }

  /** Tempi rimasti ai due in questo momento. */
  const clocks = (g: LiveGame, at: number) =>
    remaining(g, Math.max(0, at - g.seenAt), Math.max(0, at - anchor.current));

  const seats = useSeats(
    Boolean(user && !user.isAnonymous) &&
      (game ? game.mode === "table" && host : mode === "table" && id == null),
  );
  const rivalId = game?.whiteUserId === uid ? game?.blackUserId : game?.whiteUserId;
  const seated = seats.data ? seats.data.some((s) => s.userId === rivalId) : null;
  const chosenRival =
    seats.data?.find((s) => s.userId === rivalPick)?.userId ?? seats.data?.[0]?.userId ?? null;

  const [layout, setLayout] = useTableLayout();
  /** Girata a mano: vale per la partita che si sta guardando. */
  const [flipped, setFlipped] = useState(false);
  const base = baseSide(game, me.data, color);
  // Chi guarda da un altro dispositivo ha la scacchiera dal suo lato e basta.
  const arranged = shared && host ? layout : "ferma";
  const [facing, setFacing] = useState<"w" | "b">("w");
  const facingFor = useRef<number | null>(null);
  const bottom = arranged === "gira" && game ? facing : flipped ? other(base) : base;
  const top = other(bottom);

  useWakeLock(shared && game?.status === "playing");

  useEffect(() => {
    setFlipped(false);
    setError(null);
  }, [id]);

  // Dopo la mossa si lascia vedere dov'è finito il pezzo, poi la scacchiera si volta.
  useEffect(() => {
    if (!game || arranged !== "gira" || game.status !== "playing") return;
    const wait = facingFor.current === game.id ? 450 : 0;
    facingFor.current = game.id;
    const timer = window.setTimeout(() => setFacing(turnOf(game.fen)), wait);
    return () => window.clearTimeout(timer);
  }, [game?.id, game?.fen, game?.status, arranged]);

  useEffect(() => {
    anchor.current = Date.now();
    flagged.current = 0;
    setAhead(null);
    setLook(null);
    setHint(null);
  }, [game?.id, game?.moveCount, game?.status]);

  useEffect(() => {
    if (!game || game.status !== "playing" || game.initialMs == null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [game?.id, game?.status, game?.initialMs]);

  // Tempo finito. A distanza se ne accorge la richiesta periodica; negli altri casi lo si dice
  // al server, che decide lui: se secondo lui manca ancora un attimo si ridomanda.
  useEffect(() => {
    if (!game || !host || game.mode === "online") return;
    if (game.status !== "playing" || game.initialMs == null) return;
    const left = clocks(game, now);
    const turn = turnOf(game.fen);
    if (((turn === "w" ? left.w : left.b) ?? 1) > 0 || now - flagged.current < 1000) return;
    flagged.current = now;
    if (serverClock(game.mode)) {
      void gameQuery.refetch().then((res) => {
        if (res.data?.status === "finished") keep(res.data);
      });
      return;
    }
    void endGame({
      data: { gameId: game.id, kind: "timeout", loser: turn, ...localStamp() },
    }).then((res) => {
      if (res.ok) keep(res.data);
    });
  }, [game, host, now]);

  useEffect(() => {
    if (!room || joined.current || !me.data) return;
    joined.current = true;
    void joinRoom({ data: { code: room } }).then((res) => {
      if (!res.ok) setError(res.error);
      else open(res.data);
    });
  }, [room, me.data]);

  // Stockfish pesa 1,8 MB: si comincia a scaricarlo appena si apre il tavolo.
  useEffect(() => {
    const off = engine.subscribe(setEngineState);
    setEngineState(engine.state);
    engine.preload();
    return () => {
      off();
    };
  }, []);

  useEffect(() => {
    if (!game || game.mode !== "engine" || game.status !== "playing" || !host) {
      setThinking(false);
      return;
    }
    const turn = turnOf(game.fen);
    const mine =
      (turn === "w" && game.whiteUserId === uid) || (turn === "b" && game.blackUserId === uid);
    if (mine) {
      setThinking(false);
      return;
    }
    let cancel = false;
    setThinking(true);
    const levelSpec = levelById(game.engineLevel ?? 3);
    void (async () => {
      try {
        const began = performance.now();
        const found = await engine.playLevel(
          game.fen,
          levelSpec,
          game.initialFen === START_FEN ? game.moves.map((m) => m.san) : null,
        );
        // Una risposta istantanea disorienta: senza fretta di orologio si aspetta un attimo.
        const pause = game.initialMs == null || game.initialMs >= 300_000 ? 550 : 150;
        await new Promise((r) => setTimeout(r, pause - (performance.now() - began)));
        if (cancel) return;
        setEngineLabel(
          found.kind === "stockfish"
            ? found.book
              ? "Stockfish 19 · dal repertorio"
              : "Stockfish 19"
            : "Motore interno di riserva (Stockfish non è partito: ricarica la pagina)",
        );
        setLiveCp(found.info ? whiteEval(game.fen, found.info).cp : null);
        const uci = found.uci;
        if (!uci || uci === "0000" || cancel) return;
        const left = clocks(game, Date.now());
        const res = await pushMove({
          data: {
            gameId: game.id,
            uci,
            expected: game.moveCount,
            whiteMs: left.w,
            blackMs: left.b,
            ...localStamp(),
          },
        });
        if (cancel) return;
        if (!res.ok) setError(res.error);
        else {
          keep(res.data);
          if (prefs.sound)
            playWood(uci.length > 4 || res.data.moves.at(-1)?.san.includes("x") === true);
        }
      } catch (err) {
        if (!cancel && !(err instanceof Error && err.message === "annullata")) {
          setError("Il motore non ha risposto.");
        }
      } finally {
        if (!cancel) setThinking(false);
      }
    })();
    return () => {
      cancel = true;
      engine.stop();
    };
  }, [game?.id, game?.fen, game?.status, game?.moveCount, host, uid, prefs.sound, qc]);

  const start = useMutation({
    mutationFn: async (rematch?: GameDTO) => {
      if (rematch) {
        // Rivincita: stesse regole, colori scambiati.
        const wasWhite = baseSide(rematch, me.data, "white") === "w";
        return createGame({
          data: {
            mode: rematch.mode === "table" ? "table" : "local",
            color: wasWhite ? "black" : "white",
            rated: rematch.rated,
            initialMs: rematch.initialMs,
            incrementMs: rematch.incrementMs,
            level,
            guest: wasWhite ? rematch.blackName : rematch.whiteName,
            fen: rematch.initialFen === START_FEN ? "" : rematch.initialFen,
            rivalId: (wasWhite ? rematch.blackUserId : rematch.whiteUserId) ?? undefined,
          },
        });
      }
      const chosen = TIME_PRESETS.find((p) => p.id === preset) ?? TIME_PRESETS[0];
      const initialMs = useCustom ? Math.round(customMin * 60_000) : chosen.initialMs;
      const incrementMs = useCustom ? Math.round(customInc * 1000) : chosen.incrementMs;
      return createGame({
        data: {
          mode,
          color,
          rated: mode === "local" ? false : rated,
          initialMs,
          incrementMs,
          level,
          guest,
          fen: fen.trim(),
          rivalId: chosenRival ?? undefined,
        },
      });
    },
    onError: () => setError("Il server non risponde: controlla la connessione e riprova."),
    onSuccess: (res) => {
      if (res.ok) open(res.data);
      else refused(res.error);
    },
  });

  /** Il server ha detto di no: se manca l'altro giocatore si rimostra il modulo per sedersi. */
  function refused(message: string) {
    setError(message);
    void qc.invalidateQueries({ queryKey: ["seats"] });
  }

  const move = useMutation({
    onMutate: (uci: string) => {
      if (!game) return;
      const chess = new Chess(game.fen);
      const m = playUci(chess, uci);
      if (!m) return;
      setHint(null);
      setAhead({ count: game.moveCount, fen: m.after, last: { from: m.from, to: m.to } });
      if (prefs.sound) playWood(m.isCapture() || m.isEnPassant());
    },
    onError: () => {
      setAhead(null);
      setError("Mossa non registrata: controlla la connessione e riprova.");
    },
    mutationFn: async (uci: string) => {
      if (!game) throw new Error("Nessuna partita");
      const left = clocks(game, Date.now());
      return pushMove({
        data: {
          gameId: game.id,
          uci,
          expected: game.moveCount,
          whiteMs: left.w,
          blackMs: left.b,
          ...localStamp(),
        },
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        setError(null);
        keep(res.data);
        return;
      }
      setAhead(null);
      refused(res.error);
      void gameQuery.refetch();
    },
  });

  async function finish(kind: "resign" | "draw", loser?: "w" | "b") {
    if (!game) return;
    const res = await endGame({ data: { gameId: game.id, kind, loser, ...localStamp() } });
    if (!res.ok) refused(res.error);
    else {
      setError(null);
      keep(res.data);
    }
  }

  const left = game ? clocks(game, now) : { w: null, b: null };
  const turn = game ? turnOf(game.fen) : "w";
  const myTurn = Boolean(
    game &&
    uid &&
    game.status === "playing" &&
    (shared
      ? host && (game.mode === "local" || seated === true)
      : (turn === "w" ? game.whiteUserId : game.blackUserId) === uid),
  );
  const optimistic = ahead && game && ahead.count === game.moveCount ? ahead : null;
  const past = game && look != null && look < game.moves.length ? look : null;
  const movable = Boolean(
    myTurn && !thinking && !optimistic && past == null && game?.status === "playing",
  );
  const shownFen = !game
    ? validFen(fen)
    : past != null
      ? past === 0
        ? game.initialFen
        : game.moves[past - 1].fen
      : (optimistic?.fen ?? game.fen);
  const shownLast = !game
    ? null
    : past != null
      ? (game.moves[past - 1] ?? null)
      : (optimistic?.last ?? game.moves.at(-1) ?? null);
  const taken = materialOf(shownFen);
  // Dall'altra parte dello schermo c'è una persona: i suoi pezzi e il suo orologio sono suoi.
  const turned = arranged === "fronte" ? top : null;

  async function askHint() {
    if (!game || hinting) return;
    setHinting(true);
    try {
      const found = await engine.bestMove(game.fen, { depth: 14, movetime: 1200 });
      if (found.uci.length >= 4)
        setHint({ from: found.uci.slice(0, 2), to: found.uci.slice(2, 4), tone: "hint" });
    } catch {
      /* posizione cambiata nel frattempo */
    } finally {
      setHinting(false);
    }
  }

  const row = (side: "w" | "b") =>
    game ? (
      <ClockRow
        name={side === "w" ? game.whiteName : game.blackName}
        taken={taken[side]}
        pieceSet={prefs.pieces}
        ms={left[side]}
        active={game.status === "playing" && turn === side}
        you={!(shared && host) && (side === "w" ? game.whiteUserId : game.blackUserId) === uid}
        turned={turned === side}
      />
    ) : null;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div
        className={`mx-auto w-full ${
          // Un tablet sdraiato è basso: la scacchiera e i due orologi devono starci tutti.
          shared && host ? "max-w-[min(44rem,max(20rem,calc(100dvh-14rem)))]" : "max-w-[44rem]"
        }`}
      >
        {row(top)}
        <Board
          fen={shownFen}
          orientation={bottom === "w" ? "white" : "black"}
          themeId={prefs.board}
          pieceSet={prefs.pieces}
          coords={prefs.coords}
          dots={prefs.dots && movable}
          lastMove={shownLast}
          arrows={hint && past == null ? [hint] : []}
          movable={movable}
          turned={turned}
          onMove={(from, to, promotion) => move.mutate(from + to + (promotion ?? ""))}
        />
        {game ? (
          row(bottom)
        ) : (
          <p className="mt-3 text-sm text-muted">Scegli come sederti. Il punteggio resta tuo.</p>
        )}
        {game?.mode === "engine" && game.status === "playing" ? (
          <p className="mt-2 text-xs text-muted">
            {thinking && engineState === "loading"
              ? "Carico Stockfish… la prima volta può volerci un minuto"
              : thinking
                ? `${engineLabel} sta calcolando`
                : engineLabel}
            {liveCp != null && !game.rated
              ? ` · ${liveCp > 0 ? "+" : ""}${(liveCp / 100).toFixed(1)}`
              : ""}
          </p>
        ) : null}
      </div>
      <Panel className="p-4">
        {game ? (
          <GamePanel
            game={game}
            uid={uid ?? null}
            seated={seated}
            error={error}
            thinking={thinking}
            onResign={(loser) => void finish("resign", loser)}
            onDraw={() => void finish("draw")}
            onUndo={() =>
              void undoMove({ data: { gameId: game.id } }).then((res) => {
                if (!res.ok) refused(res.error);
                else {
                  engine.stop();
                  setError(null);
                  keep(res.data);
                }
              })
            }
            look={past}
            onLook={(n) => setLook(n === game.moves.length ? null : n)}
            onHint={
              game.mode === "engine" && !game.rated && movable ? () => void askHint() : undefined
            }
            hinting={hinting}
            onFlip={arranged === "gira" ? undefined : () => setFlipped((f) => !f)}
            onNew={() => {
              engine.stop();
              setLiveCp(null);
              onGame(null);
            }}
            onRematch={
              shared &&
              host &&
              game.status === "finished" &&
              (game.mode === "local" || seated === true) &&
              !start.isPending
                ? () => start.mutate(game)
                : undefined
            }
            onCopy={async () => {
              if (!game.roomCode) return;
              try {
                await navigator.clipboard.writeText(game.roomCode);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1200);
              } catch {
                setCopied(false);
              }
            }}
            copied={copied}
            layout={layout}
            onLayout={setLayout}
          />
        ) : id != null ? (
          <div className="space-y-3">
            <p className={`text-sm ${gameQuery.error ? "text-bad" : "text-muted"}`}>
              {gameQuery.error instanceof Error ? gameQuery.error.message : "Apro la partita…"}
            </p>
            {gameQuery.error ? <Btn onClick={() => onGame(null)}>Nuova partita</Btn> : null}
          </div>
        ) : (
          <>
            <OpenGame uid={uid} onResume={onGame} />
            <Setup
              mode={mode}
              setMode={(next) => {
                setMode(next);
                setError(null);
              }}
              name={me.data?.displayName ?? "chi ospita"}
              anonymous={user?.isAnonymous !== false}
              seats={seats.data ?? []}
              rivalId={chosenRival}
              setRivalId={setRivalPick}
              layout={layout}
              setLayout={setLayout}
              color={color}
              setColor={setColor}
              preset={preset}
              setPreset={(next) => {
                setPreset(next);
                setUseCustom(false);
              }}
              useCustom={useCustom}
              setUseCustom={setUseCustom}
              customMin={customMin}
              setCustomMin={setCustomMin}
              customInc={customInc}
              setCustomInc={setCustomInc}
              level={level}
              setLevel={setLevel}
              rated={rated}
              setRated={setRated}
              guest={guest}
              setGuest={setGuest}
              fen={fen}
              setFen={setFen}
              code={code}
              setCode={setCode}
              busy={start.isPending}
              error={error}
              onStart={() => start.mutate(undefined)}
              onJoin={() => {
                void joinRoom({ data: { code } }).then((res) => {
                  if (!res.ok) setError(res.error);
                  else open(res.data);
                });
              }}
              onSettings={() => setSettings(true)}
            />
          </>
        )}
        {game ? (
          <button
            type="button"
            className="mt-4 text-sm text-muted underline-offset-4 hover:underline"
            onClick={() => setSettings(true)}
          >
            Aspetto del tavolo
          </button>
        ) : null}
      </Panel>
      {settings && me.data ? (
        <Settings
          prefs={prefs}
          name={me.data.displayName}
          onClose={() => setSettings(false)}
          onSave={async (next, name) => {
            const res = await updateProfile({ data: { prefs: next, name } });
            if (res.ok) qc.setQueryData(["me"], res.data);
            setSettings(false);
          }}
        />
      ) : null}
    </div>
  );
}

const other = (side: "w" | "b"): "w" | "b" => (side === "w" ? "b" : "w");

/** Il lato di chi guarda: quello che sta in basso quando la scacchiera non è girata a mano. */
function baseSide(
  game: GameDTO | null,
  me: { userId: string; displayName: string } | undefined,
  chosen: "white" | "black" | "random",
): "w" | "b" {
  if (!game) return chosen === "black" ? "b" : "w";
  if (game.mode === "local" || game.mode === "import")
    // Qui i giocatori sono solo nomi: chi ospita si riconosce dal suo.
    return me && game.blackName === me.displayName && game.whiteName !== me.displayName ? "b" : "w";
  return me && game.blackUserId === me.userId ? "b" : "w";
}

/** La posizione scritta nel campo FEN, se sta in piedi; altrimenti quella di partenza. */
function validFen(text: string): string {
  const t = text.trim();
  if (!t) return START_FEN;
  try {
    return new Chess(t).fen();
  } catch {
    return START_FEN;
  }
}

const WORTH: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
const FULL: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };

/** Pezzi catturati da ciascuno e vantaggio di materiale, letti dalla posizione. */
function materialOf(fen: string) {
  const count: Record<string, number> = {};
  for (const ch of fen.split(" ")[0]) if (/[a-z]/i.test(ch)) count[ch] = (count[ch] ?? 0) + 1;
  let white = 0;
  const w: string[] = [];
  const b: string[] = [];
  for (const t of ["q", "r", "b", "n", "p"]) {
    const nw = count[t.toUpperCase()] ?? 0;
    const nb = count[t] ?? 0;
    white += (nw - nb) * WORTH[t];
    for (let i = nb; i < FULL[t]; i += 1) w.push(`b${t}`);
    for (let i = nw; i < FULL[t]; i += 1) b.push(`w${t}`);
  }
  return { w: { codes: w, lead: white }, b: { codes: b, lead: -white } };
}

function ClockRow({
  name,
  ms,
  active,
  you,
  taken,
  pieceSet,
  turned,
}: {
  name: string;
  taken: { codes: string[]; lead: number };
  pieceSet: PieceSetId;
  ms: number | null;
  active: boolean;
  you: boolean;
  /** Rivolto a chi siede dall'altra parte dello schermo. */
  turned: boolean;
}) {
  const low = ms != null && ms < 20_000;
  return (
    <div
      className={`my-2 flex items-center justify-between rounded-xl border px-3 py-2 ${active ? "border-primary bg-raised" : "border-line bg-surface"} ${turned ? "rotate-180" : ""}`}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm">
          {name}
          {you ? <span className="ml-2 text-xs text-muted">tu</span> : null}
        </span>
        <span className="flex h-5 items-center" aria-label="Pezzi catturati">
          {taken.codes.map((code, i) => (
            <span
              key={i}
              className={`size-5 ${i > 0 && taken.codes[i - 1] === code ? "-ml-2.5" : ""}`}
            >
              <PieceSvg code={code} set={pieceSet} />
            </span>
          ))}
          {taken.lead > 0 ? (
            <span className="ml-1 text-xs text-muted tabular-nums">+{taken.lead}</span>
          ) : null}
        </span>
      </span>
      <span className={`font-display text-lg tabular-nums ${low ? "text-bad" : "text-fg"}`}>
        {ms == null ? "∞" : formatClock(ms)}
      </span>
    </div>
  );
}

/** Angolo di scacchiera 4×4 con cornice, per scegliere il tema a colpo d'occhio. */
function BoardSwatch({ theme, pieces }: { theme: BoardTheme; pieces: PieceSetId }) {
  const sample: Record<number, string> = { 1: "bk", 6: "wq", 9: "bn", 14: "wp" };
  return (
    <span
      className="block rounded p-[6%]"
      style={{
        background: theme.frame
          ? theme.texture
            ? `${frameTexture(theme.texture)} center / cover, ${theme.frame.base}`
            : theme.frame.base
          : "transparent",
        padding: theme.frame ? undefined : 0,
      }}
    >
      <span className="grid grid-cols-4 overflow-hidden rounded-[2px]">
        {Array.from({ length: 16 }, (_, i) => {
          const f = i % 4;
          const r = Math.floor(i / 4);
          const light = (f + r) % 2 === 0;
          const base = light ? theme.light : theme.dark;
          return (
            <span
              key={i}
              className="grid aspect-square place-items-center"
              style={{
                background: theme.texture
                  ? `${squareTexture(theme.texture, light)} ${(f / 7) * 100}% ${(r / 7) * 100}% / 800% 800%, ${base}`
                  : base,
              }}
            >
              {sample[i] ? <PieceSvg code={sample[i]} set={pieces} /> : null}
            </span>
          );
        })}
      </span>
    </span>
  );
}

function Settings({
  prefs,
  name,
  onClose,
  onSave,
}: {
  prefs: Prefs;
  name: string;
  onClose: () => void;
  onSave: (prefs: Prefs, name: string) => void;
}) {
  const [draft, setDraft] = useState(prefs);
  const [label, setLabel] = useState(name);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aspetto del tavolo"
      className="fixed inset-0 z-50 grid place-items-end bg-bg/80 p-4 sm:place-items-center"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <Panel className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-auto p-4">
        <h2 className="font-display text-2xl">Il tavolo</h2>
        <Field label="Il tuo nome">
          <TextInput value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <PieceDefs />
        <FieldGroup label="Scacchiera">
          <div className="grid grid-cols-3 gap-2">
            {BOARD_THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                onClick={() => setDraft({ ...draft, board: theme.id })}
                className={`rounded-xl border p-2 text-left text-xs transition ${
                  draft.board === theme.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-line hover:border-muted"
                }`}
              >
                <BoardSwatch theme={theme} pieces={draft.pieces} />
                <span className="mt-1.5 block truncate">{theme.name}</span>
              </button>
            ))}
          </div>
        </FieldGroup>
        <FieldGroup label="Pezzi">
          <div className="grid grid-cols-3 gap-2">
            {PIECE_SETS.map((set) => {
              const theme = themeById(draft.board);
              return (
                <button
                  key={set.id}
                  type="button"
                  title={set.detail}
                  onClick={() => setDraft({ ...draft, pieces: set.id })}
                  className={`rounded-xl border p-2 text-left text-xs transition ${
                    draft.pieces === set.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-line hover:border-muted"
                  }`}
                >
                  <span className="grid grid-cols-2 overflow-hidden rounded">
                    {(["wn", "bk"] as const).map((code, i) => (
                      <span
                        key={code}
                        className="grid aspect-square place-items-center"
                        style={{
                          background: theme.texture
                            ? `${squareTexture(theme.texture, i === 0)} ${i * 30}% 40% / 800% 800%, ${i === 0 ? theme.light : theme.dark}`
                            : i === 0
                              ? theme.light
                              : theme.dark,
                        }}
                      >
                        <PieceSvg code={code} set={set.id} />
                      </span>
                    ))}
                  </span>
                  <span className="mt-1.5 block truncate">{set.name}</span>
                </button>
              );
            })}
          </div>
        </FieldGroup>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.coords}
            onChange={(e) => setDraft({ ...draft, coords: e.target.checked })}
          />
          Coordinate
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.dots}
            onChange={(e) => setDraft({ ...draft, dots: e.target.checked })}
          />
          Mosse legali
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.sound}
            onChange={(e) => setDraft({ ...draft, sound: e.target.checked })}
          />
          Suono dei pezzi
        </label>
        <div className="flex gap-2">
          <Btn kind="ghost" className="flex-1" onClick={onClose}>
            Chiudi
          </Btn>
          <Btn kind="primary" className="flex-1" onClick={() => onSave(draft, label)}>
            Salva
          </Btn>
        </div>
      </Panel>
    </div>
  );
}
