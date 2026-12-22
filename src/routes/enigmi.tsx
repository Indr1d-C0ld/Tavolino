import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Flame,
  Lightbulb,
  RotateCcw,
  Shuffle,
  X,
} from "lucide-react";
import { Board, type Arrow, type Tone } from "@/components/chess/board";
import { Shell } from "@/components/shell";
import { Btn, Meter, PageHead, Panel } from "@/components/ui";
import { itSan, localStamp, whiteWinPercent } from "@/lib/chess/domain";
import { engine, whiteEval } from "@/lib/chess/engine";
import { THEMES, puzzleTask, solves, themeName, uciParts, type Puzzle } from "@/lib/chess/puzzles";
import { playResult, playWood } from "@/lib/chess/sound";
import {
  nextPuzzle,
  ownMistakes,
  puzzleHome,
  submitPuzzle,
  type OwnMistake,
  type PuzzleProfile,
} from "@/lib/server/training";
import { useMe } from "@/lib/use-me";

type Search = { modo?: string };

export const Route = createFileRoute("/enigmi")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    modo: typeof s.modo === "string" ? s.modo : undefined,
  }),
  component: PuzzlesPage,
});

function PuzzlesPage() {
  const { modo } = Route.useSearch();
  return (
    <Shell>
      {!modo ? <Home /> : modo === "errori" ? <Mistakes /> : <Solver key={modo} mode={modo} />}
    </Shell>
  );
}

// ── Ingresso ─────────────────────────────────────────────────────────────

function Home() {
  const home = useQuery({
    queryKey: ["puzzles"],
    queryFn: async () => {
      const res = await puzzleHome({ data: { localDate: localStamp().localDate } });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  const mistakes = useMistakes();
  if (home.isLoading) return <p className="text-sm text-muted">Dispongo i pezzi…</p>;
  if (!home.data) return <p className="text-sm text-bad">Non riesco a leggere gli enigmi.</p>;
  const { me, themes, daily, toReview, total, recent } = home.data;
  return (
    <div className="space-y-6">
      <PageHead title="Enigmi">
        {total} posizioni nate da partite fra motori. I matti sono dimostrati: se c'è scritto «in
        due mosse», in due mosse è, contro qualunque difesa.
      </PageHead>

      <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
        <Panel className="flex flex-col justify-between gap-4 p-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted">Il tuo punteggio negli enigmi</p>
              <p className="font-display text-5xl tabular-nums">{me.rating}</p>
              <p className="text-xs text-muted">
                {me.solved} risolti · {me.failed} mancati
              </p>
            </div>
            <p className="flex items-center gap-1.5 text-primary" title="Risolti di seguito">
              <Flame className="size-5" />
              <span className="font-display text-2xl tabular-nums">{me.streak}</span>
              <span className="text-xs text-muted">record {me.bestStreak}</span>
            </p>
          </div>
          {recent.length ? (
            <div className="flex flex-wrap gap-1.5" aria-label="Ultimi enigmi">
              {recent.map((r) => (
                <span
                  key={r.id}
                  className={`grid size-7 place-items-center rounded-lg ${r.ok ? "bg-good/20 text-good" : "bg-bad/20 text-bad"}`}
                  title={r.ok ? "Risolto" : "Sbagliato"}
                >
                  {r.ok ? <Check className="size-4" /> : <X className="size-4" />}
                </span>
              ))}
            </div>
          ) : null}
          <GoTo modo="misti" primary>
            <Shuffle className="size-4" /> Allenati alla tua altezza
          </GoTo>
        </Panel>
        <div className="grid gap-3">
          {daily ? (
            <Panel className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="flex items-center gap-2 font-display text-xl">
                  <CalendarDays className="size-5 text-primary" /> Enigma del giorno
                </p>
                <p className="text-sm text-muted">
                  {daily.done == null
                    ? "Uguale per tutti, cambia a mezzanotte."
                    : daily.done
                      ? "Risolto. A domani."
                      : "Oggi ti è sfuggito: puoi riprovarci."}
                </p>
              </div>
              <GoTo modo="giorno">{daily.done ? "Rivedi" : "Apri"}</GoTo>
            </Panel>
          ) : null}
          <Panel className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-display text-xl">I tuoi errori</p>
              <p className="text-sm text-muted">
                {mistakes.data?.length
                  ? `${mistakes.data.length} posizioni dalle tue partite analizzate.`
                  : "Analizza una tua partita: le sviste diventano enigmi."}
              </p>
            </div>
            {mistakes.data?.length ? <GoTo modo="errori">Apri</GoTo> : null}
          </Panel>
          {toReview ? (
            <Panel className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="font-display text-xl">Ripasso</p>
                <p className="text-sm text-muted">
                  {toReview} {toReview === 1 ? "enigma sbagliato" : "enigmi sbagliati"} da
                  risolvere.
                </p>
              </div>
              <GoTo modo="ripasso">Apri</GoTo>
            </Panel>
          ) : null}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Per tema</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {themes.map((t) => (
            <li key={t.id}>
              <Link
                to="/enigmi"
                search={{ modo: t.id }}
                className="panel block h-full space-y-2 rounded-2xl border border-line bg-surface p-4 transition hover:border-primary"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-lg">{themeName(t.id)}</span>
                  <span className="text-xs text-muted tabular-nums">
                    {t.solved}/{t.total}
                  </span>
                </span>
                <span className="block text-sm text-muted">
                  {THEMES.find((x) => x.id === t.id)?.detail}
                </span>
                <Meter value={t.solved} max={t.total} label={`${themeName(t.id)}: risolti`} />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function GoTo({
  modo,
  primary,
  children,
}: {
  modo: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to="/enigmi"
      search={{ modo }}
      className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition ${
        primary
          ? "bg-primary text-primary-ink hover:brightness-105"
          : "border border-line bg-raised hover:border-primary"
      }`}
    >
      {children}
    </Link>
  );
}

function BackLink() {
  return (
    <Link
      to="/enigmi"
      className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"
    >
      <ArrowLeft className="size-4" /> Tutti gli enigmi
    </Link>
  );
}

// ── Soluzione ────────────────────────────────────────────────────────────

type Phase = "gioca" | "attesa" | "risolto" | "mostrata";

function Solver({ mode }: { mode: string }) {
  const qc = useQueryClient();
  const { prefs } = useMe();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [seen, setSeen] = useState(false);
  const [me, setMe] = useState<PuzzleProfile | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Quante mosse della soluzione sono già sulla scacchiera. */
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<Phase>("gioca");
  const [hint, setHint] = useState(false);
  const [wrong, setWrong] = useState<{ fen: string; from: string; to: string } | null>(null);
  const [note, setNote] = useState<{ tone: "good" | "bad" | "info"; text: string } | null>(null);
  const [reply, setReply] = useState<Arrow | null>(null);
  const [mateFen, setMateFen] = useState<string | null>(null);
  const mine = useRef<string[]>([]);
  const sent = useRef(false);
  /** L'aiuto vale per tutto l'enigma, anche se si spegne alla mossa dopo. */
  const usedHint = useRef(false);
  const round = useRef(0);

  const load = useCallback(
    async (skip?: string) => {
      const turn = ++round.current;
      setError(null);
      const res = await nextPuzzle({
        data: { mode, skip, localDate: localStamp().localDate },
      }).catch(() => ({ ok: false as const, error: "Enigma non caricato: riprova." }));
      if (turn !== round.current) return;
      if (!res.ok) {
        setPuzzle(null);
        setError(res.error);
        return;
      }
      mine.current = [];
      sent.current = false;
      usedHint.current = false;
      setPuzzle(res.data.puzzle);
      setSeen(res.data.seen);
      setMe(res.data.me);
      setDelta(null);
      setStep(0);
      setPhase("gioca");
      setHint(false);
      setWrong(null);
      setNote(null);
      setReply(null);
      setMateFen(null);
    },
    [mode],
  );
  useEffect(() => {
    void load();
    return () => {
      round.current += 1;
      engine.stop();
    };
  }, [load]);

  /** Il primo esito è quello che conta: si manda una volta sola. */
  const send = useCallback(
    (p: Puzzle, clean: boolean, usedHint: boolean) => {
      if (sent.current) return;
      sent.current = true;
      const turn = round.current;
      void submitPuzzle({ data: { id: p.id, moves: mine.current, clean, hint: usedHint } })
        .then((res) => {
          if (res.ok && turn === round.current) {
            setMe(res.data.me);
            setDelta(res.data.delta);
          }
          void qc.invalidateQueries({ queryKey: ["puzzles"] });
          void qc.invalidateQueries({ queryKey: ["growth"] });
        })
        .catch(() => {
          if (turn === round.current)
            setNote({ tone: "bad", text: "Risultato non salvato: controlla la connessione." });
        });
    },
    [qc],
  );

  // Risposte dell'avversario, e tutte le mosse quando si guarda la soluzione.
  useEffect(() => {
    if (!puzzle || step >= puzzle.line.length) return;
    if (phase !== "attesa" && phase !== "mostrata") return;
    const t = window.setTimeout(
      () => {
        setStep(step + 1);
        if (prefs.sound) playWood(false);
        if (phase === "attesa") setPhase("gioca");
      },
      phase === "mostrata" ? 900 : 480,
    );
    return () => window.clearTimeout(t);
  }, [puzzle, step, phase, prefs.sound]);

  if (error)
    return (
      <div className="space-y-4">
        <BackLink />
        <p className="text-muted">{error}</p>
        <Btn onClick={() => void load()}>Riprova</Btn>
      </div>
    );
  if (!puzzle || !me) return <p className="text-sm text-muted">Dispongo i pezzi…</p>;

  const chess = new Chess(puzzle.fen);
  let last: { from: string; to: string } | null = null;
  for (const u of puzzle.line.slice(0, step)) last = chess.move(uciParts(u));
  const fen = wrong?.fen ?? mateFen ?? chess.fen();
  const white = puzzle.fen.split(" ")[1] !== "b";
  const expected = puzzle.line[step];
  const over = phase === "risolto" || (phase === "mostrata" && step >= puzzle.line.length);

  async function refute(after: string, san: string) {
    const turn = round.current;
    try {
      const found = await engine.bestMove(after, { depth: 13, movetime: 700 });
      if (turn !== round.current) return;
      const a = uciParts(found.uci);
      const reply = itSan(new Chess(after).move(a).san);
      setReply({ from: a.from, to: a.to, tone: "bad" });
      setNote({ tone: "bad", text: `${san} non basta: la risposta è ${reply}.` });
    } catch {
      /* si è già passati oltre */
    }
  }

  function tryMove(from: string, to: string, promotion?: string) {
    if (!puzzle || phase !== "gioca" || !expected) return;
    const now = chess.fen();
    const m = new Chess(now).move({ from, to, promotion });
    const uci = m.lan;
    const final = step === puzzle.line.length - 1;
    if (solves(now, uci, expected, final && puzzle.kind === "matto")) {
      if (prefs.sound) playWood(m.isCapture());
      mine.current.push(uci);
      setReply(null);
      setHint(false);
      if (final) {
        // Un matto diverso da quello previsto va mostrato com'è stato dato.
        if (uci !== expected) setMateFen(m.after);
        setStep(step + 1);
        setPhase("risolto");
        setNote({
          tone: "good",
          text: puzzle.kind === "matto" ? "Scacco matto." : "Esatto, era l'unica.",
        });
        if (prefs.sound) playResult(true);
        send(puzzle, true, usedHint.current);
      } else {
        setStep(step + 1);
        setPhase("attesa");
        setNote({ tone: "good", text: "Giusto. Continua." });
      }
      return;
    }
    // Sbagliata: la si vede sulla scacchiera, con la risposta che la smentisce.
    send(puzzle, false, false);
    if (prefs.sound) playResult(false);
    setWrong({ fen: m.after, from: m.from, to: m.to });
    setNote({ tone: "bad", text: `${itSan(m.san)} non basta.` });
    if (!new Chess(m.after).isGameOver()) void refute(m.after, itSan(m.san));
  }

  const marks: Record<string, Tone> = {};
  if (hint && expected && phase === "gioca" && !wrong) marks[expected.slice(0, 2)] = "hint";
  if (wrong) marks[wrong.to] = "bad";

  return (
    <div className="space-y-3">
      <BackLink />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="mx-auto w-full max-w-[44rem]">
          <Board
            fen={fen}
            orientation={white ? "white" : "black"}
            themeId={prefs.board}
            pieceSet={prefs.pieces}
            coords={prefs.coords}
            dots={prefs.dots}
            lastMove={wrong ?? (mateFen ? null : last)}
            movable={phase === "gioca" && !wrong}
            onMove={tryMove}
            arrows={reply ? [reply] : []}
            marks={marks}
          />
        </div>
        <Panel className="space-y-4 p-4">
          <div>
            <p className="flex items-center gap-2 text-xs text-muted">
              <span
                aria-hidden="true"
                className={`size-3 rounded-full border ${white ? "border-fg bg-fg" : "border-muted bg-bg"}`}
              />
              Difficoltà {puzzle.rating}
              {seen ? " · già visto, senza punti" : ""}
            </p>
            <h1 className="mt-1 font-display text-2xl leading-tight">{puzzleTask(puzzle)}</h1>
          </div>
          <p
            aria-live="polite"
            className={`min-h-10 text-sm ${
              note?.tone === "good" ? "text-good" : note?.tone === "bad" ? "text-bad" : "text-muted"
            }`}
          >
            {note?.text ?? "Prenditi il tempo che serve: qui non c'è orologio."}
          </p>

          {over ? (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <p className="font-display text-3xl tabular-nums">
                  {me.rating}
                  {delta ? (
                    <span className={`ml-2 text-base ${delta > 0 ? "text-good" : "text-bad"}`}>
                      {delta > 0 ? "+" : ""}
                      {delta}
                    </span>
                  ) : null}
                </p>
                <p className="flex items-center gap-1 text-primary">
                  <Flame className="size-4" /> {me.streak}
                </p>
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {puzzle.themes.map((t) => (
                  <li key={t} className="rounded-full bg-raised px-2.5 py-1 text-xs text-muted">
                    {themeName(t)}
                  </li>
                ))}
              </ul>
              {mode === "giorno" ? (
                <GoTo modo="misti" primary>
                  Continua con altri
                </GoTo>
              ) : (
                <Btn
                  kind="primary"
                  className="w-full"
                  autoFocus
                  onClick={() => void load(puzzle.id)}
                >
                  Prossimo
                </Btn>
              )}
              <Link
                to="/"
                search={{ fen: puzzle.fen }}
                className="block text-center text-sm text-muted underline-offset-4 hover:underline"
              >
                Gioca questa posizione contro il motore
              </Link>
            </div>
          ) : wrong ? (
            <div className="grid grid-cols-2 gap-2">
              <Btn
                kind="primary"
                onClick={() => {
                  engine.stop();
                  setWrong(null);
                  setReply(null);
                  setNote({ tone: "info", text: "Riprova con calma." });
                }}
              >
                <RotateCcw className="size-4" /> Riprova
              </Btn>
              <Btn onClick={show}>Soluzione</Btn>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Btn
                disabled={hint || phase !== "gioca"}
                onClick={() => {
                  usedHint.current = true;
                  setHint(true);
                  setNote({ tone: "info", text: "Muove il pezzo evidenziato." });
                }}
              >
                <Lightbulb className="size-4" /> Aiuto
              </Btn>
              <Btn disabled={phase === "mostrata"} onClick={show}>
                Soluzione
              </Btn>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );

  function show() {
    if (!puzzle) return;
    engine.stop();
    send(puzzle, false, false);
    setWrong(null);
    setReply(null);
    setHint(false);
    setNote({ tone: "info", text: "Ecco la soluzione, mossa per mossa." });
    setPhase("mostrata");
  }
}

// ── I tuoi errori ────────────────────────────────────────────────────────

function useMistakes() {
  return useQuery({
    queryKey: ["mistakes"],
    queryFn: async () => {
      const res = await ownMistakes();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}

/** Probabilità di vittoria (0–100) per chi ha il tratto in `fen`. */
async function chancesOf(fen: string): Promise<number | null> {
  const found = await engine.bestMove(fen, { depth: 14, movetime: 900 });
  const w = whiteWinPercent(whiteEval(fen, found.info));
  return w == null ? null : fen.split(" ")[1] === "b" ? 100 - w : w;
}

function Mistakes() {
  const query = useMistakes();
  const [index, setIndex] = useState(0);
  const list = query.data ?? [];
  if (query.isLoading) return <p className="text-sm text-muted">Rileggo le tue partite…</p>;
  if (!list.length)
    return (
      <div className="space-y-4">
        <BackLink />
        <p className="max-w-prose text-muted">
          Nessun errore da rivedere. Apri una partita conclusa dall'archivio e analizzala con
          Stockfish: le sviste compariranno qui.
        </p>
      </div>
    );
  const item = list[index % list.length];
  return (
    <MistakeCard
      key={`${item.gameId}-${item.ply}`}
      item={item}
      position={`${(index % list.length) + 1} di ${list.length}`}
      onNext={() => setIndex(index + 1)}
    />
  );
}

function MistakeCard({
  item,
  position,
  onNext,
}: {
  item: OwnMistake;
  position: string;
  onNext: () => void;
}) {
  const { prefs } = useMe();
  const [state, setState] = useState<"gioca" | "penso" | "bene" | "male" | "vista">("gioca");
  const [move, setMove] = useState<{ fen: string; san: string; from: string; to: string } | null>(
    null,
  );
  useEffect(
    () => () => {
      engine.stop();
    },
    [],
  );
  const best = new Chess(item.fen).move(uciParts(item.best));
  const white = item.fen.split(" ")[1] !== "b";

  async function tryMove(from: string, to: string, promotion?: string) {
    const m = new Chess(item.fen).move({ from, to, promotion });
    setMove({ fen: m.after, san: m.san, from: m.from, to: m.to });
    if (prefs.sound) playWood(m.isCapture());
    if (m.lan === item.best || new Chess(m.after).isCheckmate()) {
      setState("bene");
      if (prefs.sound) playResult(true);
      return;
    }
    // Un'altra mossa può valere quanto la prima scelta: lo si chiede a Stockfish.
    setState("penso");
    try {
      const top = await chancesOf(best.after);
      const got = await chancesOf(m.after);
      const good = top != null && got != null && got - top < 4;
      setState(good ? "bene" : "male");
      if (prefs.sound) playResult(good);
    } catch {
      /* pagina lasciata nel frattempo */
    }
  }

  const shown = state === "vista" ? best.after : (move?.fen ?? item.fen);
  return (
    <div className="space-y-3">
      <BackLink />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="mx-auto w-full max-w-[44rem]">
          <Board
            fen={shown}
            orientation={white ? "white" : "black"}
            themeId={prefs.board}
            pieceSet={prefs.pieces}
            coords={prefs.coords}
            dots={prefs.dots}
            lastMove={state === "vista" ? best : move}
            movable={state === "gioca"}
            onMove={(f, t, p) => void tryMove(f, t, p)}
          />
        </div>
        <Panel className="space-y-4 p-4">
          <div>
            <p className="text-xs text-muted">
              {position} · {item.title}
            </p>
            <h1 className="mt-1 font-display text-2xl leading-tight">
              Qui hai giocato {itSan(item.played)}. C'era di meglio.
            </h1>
            <p className="mt-1 text-sm text-muted">
              È costata {item.drop} punti di probabilità di vittoria.
            </p>
          </div>
          <p
            aria-live="polite"
            className={`min-h-10 text-sm ${state === "bene" ? "text-good" : state === "male" ? "text-bad" : "text-muted"}`}
          >
            {state === "gioca"
              ? `Muovi tu, col ${white ? "Bianco" : "Nero"}.`
              : state === "penso"
                ? `Valuto ${itSan(move?.san ?? "")}…`
                : state === "bene"
                  ? move?.san === best.san
                    ? `${itSan(best.san)}: la mossa giusta.`
                    : `${itSan(move?.san ?? "")} va bene quanto ${itSan(best.san)}.`
                  : state === "male"
                    ? `${itSan(move?.san ?? "")} non risolve.`
                    : `La mossa era ${itSan(best.san)}.`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {state === "male" ? (
              <Btn
                onClick={() => {
                  setMove(null);
                  setState("gioca");
                }}
              >
                <RotateCcw className="size-4" /> Riprova
              </Btn>
            ) : null}
            {state === "gioca" || state === "male" ? (
              <Btn onClick={() => setState("vista")}>Soluzione</Btn>
            ) : null}
            <Btn
              kind={state === "bene" || state === "vista" ? "primary" : "ghost"}
              onClick={onNext}
            >
              Prossimo
            </Btn>
          </div>
          <Link
            to="/partita/$id"
            params={{ id: String(item.gameId) }}
            className="block text-sm text-muted underline-offset-4 hover:underline"
          >
            Apri la partita
          </Link>
        </Panel>
      </div>
    </div>
  );
}
