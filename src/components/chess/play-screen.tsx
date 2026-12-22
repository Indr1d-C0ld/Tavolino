import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Chess } from "chess.js";
import { Board, type Arrow } from "./board";
import { MoveList, StepButtons } from "./move-list";
import { PieceDefs, PieceSvg } from "./pieces";
import { frameTexture, squareTexture } from "./textures";
import { Btn, Field, FieldGroup, Panel, TextInput } from "@/components/ui";
import { engine, whiteEval, type EngineState } from "@/lib/chess/engine";
import { playWood } from "@/lib/chess/sound";
import {
  BOARD_THEMES,
  LEVELS,
  START_FEN,
  PIECE_SETS,
  TIME_PRESETS,
  bucketLabel,
  bucketOf,
  clockLabel,
  formatClock,
  levelById,
  localStamp,
  playUci,
  resultLabel,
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
  pushMove,
  undoMove,
  updateProfile,
  type GameDTO,
} from "@/lib/server/chess";

type Orientation = "white" | "black";

function clocksOf(
  game: GameDTO,
  now: number,
  anchor: number,
): { w: number | null; b: number | null } {
  if (game.initialMs == null || game.status !== "playing")
    return { w: game.whiteMs, b: game.blackMs };
  const turn = turnOf(game.fen);
  if (game.mode === "online" && game.clockAt) {
    const elapsed = Date.now() - game.clockAt;
    return {
      w: turn === "w" ? (game.whiteMs ?? 0) - elapsed : game.whiteMs,
      b: turn === "b" ? (game.blackMs ?? 0) - elapsed : game.blackMs,
    };
  }
  const elapsed = now - anchor;
  return {
    w: turn === "w" ? (game.whiteMs ?? 0) - elapsed : game.whiteMs,
    b: turn === "b" ? (game.blackMs ?? 0) - elapsed : game.blackMs,
  };
}

export function PlayScreen({
  resumeId,
  room,
  startFen,
}: {
  resumeId?: string;
  room?: string;
  startFen?: string;
}) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await getMe();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  const [id, setId] = useState<number | null>(resumeId ? Number(resumeId) : null);
  const [error, setError] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [engineLabel, setEngineLabel] = useState("Stockfish 19");
  const [engineState, setEngineState] = useState<EngineState>(engine.state);
  const [liveCp, setLiveCp] = useState<number | null>(null);
  const [orientation, setOrientation] = useState<Orientation>("white");
  const [settings, setSettings] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [now, setNow] = useState(() => performance.now());
  const anchor = useRef(performance.now());
  const flagged = useRef(false);
  const joined = useRef(false);

  const [mode, setMode] = useState<"engine" | "local" | "online">("engine");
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
  const [fen, setFen] = useState(startFen ?? "");
  const [code, setCode] = useState(room ?? "");
  const [copied, setCopied] = useState(false);

  const prefs: Prefs = me.data?.prefs ?? {
    board: "noce",
    pieces: "legno",
    coords: true,
    dots: true,
    sound: true,
  };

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
    enabled: id != null && Number.isFinite(id),
    queryFn: async () => {
      const res = await getGame({ data: { id: id as number, ...localStamp() } });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    refetchInterval: (query) => {
      const g = query.state.data;
      return g && g.mode === "online" && g.status !== "finished" ? 1200 : false;
    },
  });
  const game = gameQuery.data ?? null;

  useEffect(() => {
    if (resumeId && Number(resumeId) !== id) setId(Number(resumeId));
  }, [resumeId, id]);

  useEffect(() => {
    anchor.current = performance.now();
    flagged.current = false;
    setAhead(null);
    setLook(null);
    setHint(null);
  }, [game?.id, game?.moveCount, game?.status]);

  useEffect(() => {
    if (!game || game.status !== "playing" || game.initialMs == null) return;
    const timer = window.setInterval(() => setNow(performance.now()), 200);
    return () => window.clearInterval(timer);
  }, [game?.id, game?.status, game?.initialMs]);

  useEffect(() => {
    if (!game || game.mode === "online" || game.status !== "playing" || game.initialMs == null)
      return;
    const shown = clocksOf(game, now, anchor.current);
    const turn = turnOf(game.fen);
    const remain = turn === "w" ? shown.w : shown.b;
    if (remain != null && remain <= 0 && !flagged.current) {
      flagged.current = true;
      void endGame({
        data: { gameId: game.id, kind: "timeout", loser: turn, ...localStamp() },
      }).then((res) => {
        if (res.ok) {
          qc.setQueryData(["live", game.id], res.data);
          void qc.invalidateQueries({ queryKey: ["me"] });
          void qc.invalidateQueries({ queryKey: ["games"] });
        }
      });
    }
  }, [game, now, qc]);

  useEffect(() => {
    if (!room || joined.current || !me.data) return;
    joined.current = true;
    void joinRoom({ data: { code: room } }).then((res) => {
      if (!res.ok) setError(res.error);
      else {
        setId(res.data.id);
        qc.setQueryData(["live", res.data.id], res.data);
        setOrientation(res.data.whiteUserId === me.data?.userId ? "white" : "black");
      }
    });
  }, [room, me.data, qc]);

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
    if (!game || game.mode !== "engine" || game.status !== "playing" || !me.data) {
      setThinking(false);
      return;
    }
    const turn = turnOf(game.fen);
    const mine =
      (turn === "w" && game.whiteUserId === me.data.userId) ||
      (turn === "b" && game.blackUserId === me.data.userId);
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
        const shown = clocksOf(game, performance.now(), anchor.current);
        const res = await pushMove({
          data: {
            gameId: game.id,
            uci,
            expected: game.moveCount,
            whiteMs: shown.w,
            blackMs: shown.b,
            ...localStamp(),
          },
        });
        if (cancel) return;
        if (!res.ok) setError(res.error);
        else {
          qc.setQueryData(["live", game.id], res.data);
          if (prefs.sound)
            playWood(uci.length > 4 || res.data.moves.at(-1)?.san.includes("x") === true);
          if (res.data.status === "finished") {
            void qc.invalidateQueries({ queryKey: ["me"] });
            void qc.invalidateQueries({ queryKey: ["games"] });
            void qc.invalidateQueries({ queryKey: ["growth"] });
          }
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
  }, [game?.id, game?.fen, game?.status, game?.moveCount, me.data?.userId, prefs.sound, qc]);

  const start = useMutation({
    mutationFn: async () => {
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
        },
      });
    },
    onSuccess: (res) => {
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setId(res.data.id);
      qc.setQueryData(["live", res.data.id], res.data);
      const mine =
        res.data.whiteUserId === me.data?.userId
          ? "white"
          : res.data.blackUserId === me.data?.userId
            ? "black"
            : color === "black"
              ? "black"
              : "white";
      setOrientation(mine);
      setLiveCp(null);
    },
  });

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
      const shown = clocksOf(game, performance.now(), anchor.current);
      return pushMove({
        data: {
          gameId: game.id,
          uci,
          expected: game.moveCount,
          whiteMs: shown.w,
          blackMs: shown.b,
          ...localStamp(),
        },
      });
    },
    onSuccess: (res) => {
      if (!game) return;
      if (!res.ok) {
        setAhead(null);
        setError(res.error);
      } else {
        setError(null);
        qc.setQueryData(["live", game.id], res.data);
        if (res.data.status === "finished") {
          void qc.invalidateQueries({ queryKey: ["me"] });
          void qc.invalidateQueries({ queryKey: ["games"] });
          void qc.invalidateQueries({ queryKey: ["growth"] });
        }
      }
    },
  });

  async function finish(kind: "resign" | "draw", loser?: "w" | "b") {
    if (!game) return;
    const res = await endGame({ data: { gameId: game.id, kind, loser, ...localStamp() } });
    if (!res.ok) setError(res.error);
    else {
      setError(null);
      setConfirm(false);
      qc.setQueryData(["live", game.id], res.data);
      if (res.data.status === "finished") {
        void qc.invalidateQueries({ queryKey: ["me"] });
        void qc.invalidateQueries({ queryKey: ["games"] });
        void qc.invalidateQueries({ queryKey: ["growth"] });
      }
    }
  }

  const shown = game ? clocksOf(game, now, anchor.current) : { w: null, b: null };
  const top = orientation === "white" ? "b" : "w";
  const bottom = orientation === "white" ? "w" : "b";
  const turn = game ? turnOf(game.fen) : "w";
  const myTurn = Boolean(
    game &&
    me.data &&
    game.status === "playing" &&
    ((game.mode === "local" && game.ownerId === me.data.userId) ||
      (turn === "w" && game.whiteUserId === me.data.userId) ||
      (turn === "b" && game.blackUserId === me.data.userId)),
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

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="mx-auto w-full max-w-[44rem]">
        {game ? (
          <ClockRow
            name={top === "w" ? game.whiteName : game.blackName}
            taken={taken[top]}
            pieceSet={prefs.pieces}
            ms={top === "w" ? shown.w : shown.b}
            active={game.status === "playing" && turn === top}
            you={
              top === "w"
                ? game.whiteUserId === me.data?.userId
                : game.blackUserId === me.data?.userId
            }
          />
        ) : null}
        <Board
          fen={shownFen}
          orientation={game ? orientation : color === "black" ? "black" : "white"}
          themeId={prefs.board}
          pieceSet={prefs.pieces}
          coords={prefs.coords}
          dots={prefs.dots && movable}
          lastMove={shownLast}
          arrows={hint && past == null ? [hint] : []}
          movable={movable}
          onMove={(from, to, promotion) => move.mutate(from + to + (promotion ?? ""))}
        />
        {game ? (
          <ClockRow
            name={bottom === "w" ? game.whiteName : game.blackName}
            taken={taken[bottom]}
            pieceSet={prefs.pieces}
            ms={bottom === "w" ? shown.w : shown.b}
            active={game.status === "playing" && turn === bottom}
            you={
              bottom === "w"
                ? game.whiteUserId === me.data?.userId
                : game.blackUserId === me.data?.userId
            }
          />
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
            error={error}
            confirm={confirm}
            setConfirm={setConfirm}
            thinking={thinking}
            onResign={() => void finish("resign", game.mode === "local" ? turn : undefined)}
            onDraw={() => void finish("draw")}
            onUndo={() =>
              void undoMove({ data: { gameId: game.id } }).then((res) => {
                if (!res.ok) setError(res.error);
                else {
                  engine.stop();
                  qc.setQueryData(["live", game.id], res.data);
                }
              })
            }
            look={past}
            onLook={(n) => setLook(n === game.moves.length ? null : n)}
            onHint={
              game.mode === "engine" && !game.rated && movable ? () => void askHint() : undefined
            }
            hinting={hinting}
            onFlip={() => setOrientation((o) => (o === "white" ? "black" : "white"))}
            onNew={() => {
              engine.stop();
              setId(null);
              setError(null);
              setLiveCp(null);
            }}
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
          />
        ) : (
          <Setup
            mode={mode}
            setMode={setMode}
            color={color}
            setColor={setColor}
            preset={preset}
            setPreset={(id) => {
              setPreset(id);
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
            onStart={() => start.mutate()}
            onJoin={() => {
              void joinRoom({ data: { code } }).then((res) => {
                if (!res.ok) setError(res.error);
                else {
                  setError(null);
                  setId(res.data.id);
                  qc.setQueryData(["live", res.data.id], res.data);
                  setOrientation(res.data.whiteUserId === me.data?.userId ? "white" : "black");
                }
              });
            }}
            onSettings={() => setSettings(true)}
          />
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
}: {
  name: string;
  taken: { codes: string[]; lead: number };
  pieceSet: PieceSetId;
  ms: number | null;
  active: boolean;
  you: boolean;
}) {
  const low = ms != null && ms < 20_000;
  return (
    <div
      className={`my-2 flex items-center justify-between rounded-xl border px-3 py-2 ${active ? "border-primary bg-raised" : "border-line bg-surface"}`}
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

function GamePanel({
  game,
  error,
  confirm,
  setConfirm,
  thinking,
  onResign,
  onDraw,
  onUndo,
  onFlip,
  onNew,
  onCopy,
  copied,
  look,
  onLook,
  onHint,
  hinting,
}: {
  game: GameDTO;
  error: string | null;
  confirm: boolean;
  setConfirm: (v: boolean) => void;
  thinking: boolean;
  onResign: () => void;
  onDraw: () => void;
  onUndo: () => void;
  onFlip: () => void;
  onNew: () => void;
  onCopy: () => void;
  copied: boolean;
  look: number | null;
  onLook: (ply: number) => void;
  onHint?: () => void;
  hinting: boolean;
}) {
  const here = look ?? game.moves.length;
  const offset = turnOf(game.initialFen) === "b" ? 1 : 0;
  const delta =
    game.whiteDelta != null || game.blackDelta != null
      ? [
          game.whiteDelta != null
            ? `Bianco ${game.whiteDelta > 0 ? "+" : ""}${game.whiteDelta}`
            : null,
          game.blackDelta != null
            ? `Nero ${game.blackDelta > 0 ? "+" : ""}${game.blackDelta}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : null;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl">
          {game.status === "waiting"
            ? "Stanza aperta"
            : game.status === "finished"
              ? "Conclusa"
              : "In corso"}
        </h2>
        <span className="text-xs text-muted">{clockLabel(game.initialMs, game.incrementMs)}</span>
      </div>
      {game.opening ? <p className="text-sm text-muted">{game.opening}</p> : null}
      {game.status === "waiting" && game.roomCode ? (
        <div className="rounded-xl border border-line bg-raised p-3">
          <p className="text-xs text-muted">Codice per l'altro giocatore</p>
          <p className="font-display text-3xl tracking-[0.2em]">{game.roomCode}</p>
          <Btn kind="ghost" className="mt-2" onClick={onCopy}>
            {copied ? "Copiato" : "Copia codice"}
          </Btn>
        </div>
      ) : null}
      {game.status === "finished" ? (
        <div className="space-y-1">
          <p className="text-sm">{resultLabel(game.result, game.resultReason)}</p>
          {delta ? <p className="text-sm tabular-nums text-primary">{delta}</p> : null}
          {game.rated ? <p className="text-xs text-muted">Valutata</p> : null}
        </div>
      ) : null}
      {game.drawOffer && game.status === "playing" ? (
        <p className="text-sm text-primary">Patta proposta.</p>
      ) : null}
      <MoveList
        sans={game.moves.map((m) => m.san)}
        offset={offset}
        here={here}
        onPick={onLook}
        className="max-h-56"
      />
      {game.moves.length ? (
        <StepButtons index={here} total={game.moves.length} onStep={onLook} />
      ) : null}
      {look != null && game.status === "playing" ? (
        <p className="text-xs text-primary">
          Stai riguardando una posizione passata: vai in fondo per continuare.
        </p>
      ) : null}
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        {game.status === "playing" && game.mode !== "online" ? (
          <Btn kind="ghost" onClick={onUndo} disabled={!game.moves.length || thinking}>
            Ritira
          </Btn>
        ) : null}
        {onHint ? (
          <Btn kind="ghost" onClick={onHint} disabled={hinting}>
            {hinting ? "Ci penso…" : "Suggerimento"}
          </Btn>
        ) : null}
        {game.status === "playing" ? (
          confirm ? (
            <Btn kind="danger" onClick={onResign}>
              Conferma
            </Btn>
          ) : (
            <Btn kind="ghost" onClick={() => setConfirm(true)}>
              Abbandona
            </Btn>
          )
        ) : null}
        {game.status === "playing" ? (
          <Btn kind="ghost" onClick={onDraw}>
            Proponi patta
          </Btn>
        ) : null}
        <Btn kind="ghost" onClick={onFlip}>
          Gira
        </Btn>
        {game.status === "finished" ? (
          <Link
            to="/partita/$id"
            params={{ id: String(game.id) }}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-ink"
          >
            Analizza
          </Link>
        ) : null}
        <Btn kind="primary" onClick={onNew}>
          Nuova
        </Btn>
      </div>
      {game.rated && game.status === "playing" && game.mode === "engine" ? (
        <p className="text-xs text-muted">
          Partita valutata: se ritiri una mossa smette di contare per il punteggio.
        </p>
      ) : null}
    </div>
  );
}

function Setup(props: {
  mode: "engine" | "local" | "online";
  setMode: (m: "engine" | "local" | "online") => void;
  color: "white" | "black" | "random";
  setColor: (c: "white" | "black" | "random") => void;
  preset: string;
  setPreset: (id: string) => void;
  useCustom: boolean;
  setUseCustom: (v: boolean) => void;
  customMin: number;
  setCustomMin: (n: number) => void;
  customInc: number;
  setCustomInc: (n: number) => void;
  level: number;
  setLevel: (n: number) => void;
  rated: boolean;
  setRated: (v: boolean) => void;
  guest: string;
  setGuest: (v: string) => void;
  fen: string;
  setFen: (v: string) => void;
  code: string;
  setCode: (v: string) => void;
  busy: boolean;
  error: string | null;
  onStart: () => void;
  onJoin: () => void;
  onSettings: () => void;
}) {
  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl">Nuova partita</h2>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["engine", "Motore"],
            ["local", "In due"],
            ["online", "Stanza"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => props.setMode(id)}
            aria-pressed={props.mode === id}
            className={`h-11 rounded-xl border text-sm ${props.mode === id ? "border-primary bg-primary text-primary-ink" : "border-line bg-raised text-fg"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <FieldGroup label="Colore">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["white", "Bianco"],
              ["black", "Nero"],
              ["random", "Caso"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => props.setColor(id)}
              aria-pressed={props.color === id}
              className={`h-11 rounded-xl border text-sm ${props.color === id ? "border-primary text-primary" : "border-line text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </FieldGroup>
      <FieldGroup label="Tempo">
        <div className="flex flex-wrap gap-2">
          {TIME_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => props.setPreset(p.id)}
              className={`h-10 rounded-full border px-3 text-sm ${!props.useCustom && props.preset === p.id ? "border-primary text-primary" : "border-line text-muted"}`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => props.setUseCustom(true)}
            className={`h-10 rounded-full border px-3 text-sm ${props.useCustom ? "border-primary text-primary" : "border-line text-muted"}`}
          >
            Altro
          </button>
        </div>
        {props.useCustom ? (
          <div className="grid grid-cols-2 gap-2">
            <TextInput
              type="number"
              min={1}
              max={180}
              value={props.customMin}
              onChange={(e) => props.setCustomMin(Number(e.target.value))}
              aria-label="Minuti"
            />
            <TextInput
              type="number"
              min={0}
              max={180}
              value={props.customInc}
              onChange={(e) => props.setCustomInc(Number(e.target.value))}
              aria-label="Incremento in secondi"
            />
          </div>
        ) : (
          <p className="text-xs text-muted">
            {(() => {
              const p = TIME_PRESETS.find((t) => t.id === props.preset) ?? TIME_PRESETS[0];
              return bucketLabel(bucketOf(p.initialMs, p.incrementMs));
            })()}
          </p>
        )}
      </FieldGroup>
      {props.mode === "engine" ? (
        <div className="space-y-2">
          <span className="text-xs tracking-wide text-muted uppercase">Avversario</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Forza del motore">
            {LEVELS.map((l) => (
              <button
                key={l.level}
                type="button"
                aria-pressed={props.level === l.level}
                onClick={() => props.setLevel(l.level)}
                className={`flex h-10 items-center justify-between gap-1 rounded-xl border px-2.5 text-[13px] transition ${
                  props.level === l.level
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-line text-muted hover:border-muted hover:text-fg"
                }`}
              >
                <span className="truncate">{l.name}</span>
                <span className="text-xs tabular-nums">{l.rating}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">{levelById(props.level).blurb}</p>
        </div>
      ) : null}
      {props.mode === "local" ? (
        <Field label="Nome dell'ospite">
          <TextInput value={props.guest} onChange={(e) => props.setGuest(e.target.value)} />
        </Field>
      ) : null}
      {props.mode !== "local" ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            disabled={Boolean(props.fen.trim())}
            checked={props.rated && !props.fen.trim()}
            onChange={(e) => props.setRated(e.target.checked)}
          />
          {props.fen.trim() ? "Da una posizione scelta: non valutata" : "Partita valutata"}
        </label>
      ) : (
        <p className="text-xs text-muted">In due allo stesso schermo non muove il punteggio.</p>
      )}
      <details open={Boolean(props.fen.trim())}>
        <summary className="cursor-pointer text-sm text-muted hover:text-fg">
          Parti da un'altra posizione
        </summary>
        <div className="mt-2">
          <Field label="Posizione in formato FEN">
            <TextInput
              value={props.fen}
              placeholder="Vuoto: posizione di partenza"
              onChange={(e) => props.setFen(e.target.value)}
            />
          </Field>
        </div>
      </details>
      {props.error ? <p className="text-sm text-bad">{props.error}</p> : null}
      <Btn kind="primary" className="w-full" disabled={props.busy} onClick={props.onStart}>
        {props.mode === "online" ? "Apri stanza" : "Inizia"}
      </Btn>
      <div className="border-t border-line pt-3">
        <Field label="Entra in una stanza">
          <div className="flex gap-2">
            <TextInput
              value={props.code}
              onChange={(e) => props.setCode(e.target.value.toUpperCase())}
              placeholder="Codice"
            />
            <Btn kind="ghost" onClick={props.onJoin}>
              Entra
            </Btn>
          </div>
        </Field>
      </div>
      <button
        type="button"
        className="text-sm text-muted underline-offset-4 hover:underline"
        onClick={props.onSettings}
      >
        Aspetto del tavolo
      </button>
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

export const LEVEL_NAMES = LEVELS.map((l) => l.name);
