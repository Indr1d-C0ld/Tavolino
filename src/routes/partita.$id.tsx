import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Chess } from "chess.js";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Board } from "@/components/chess/board";
import { MoveList, StepButtons } from "@/components/chess/move-list";
import { Shell } from "@/components/shell";
import { Btn, Panel } from "@/components/ui";
import { analyzeLine } from "@/lib/chess/analyze";
import { engine } from "@/lib/chess/engine";
import { useMe } from "@/lib/use-me";
import { getGame, saveAnalysis } from "@/lib/server/chess";
import {
  START_FEN,
  itSan,
  playUci,
  resultLabel,
  tagGlyph,
  tagOf,
  turnOf,
  whiteWinPercent,
} from "@/lib/chess/domain";

export const Route = createFileRoute("/partita/$id")({ component: ReviewPage });

function ReviewPage() {
  const { id } = Route.useParams();
  return (
    <Shell>
      <Review id={Number(id)} />
    </Shell>
  );
}

function Review({ id }: { id: number }) {
  const qc = useQueryClient();
  const { me, prefs } = useMe();
  const gameQuery = useQuery({
    queryKey: ["game", id],
    queryFn: async () => {
      const res = await getGame({ data: { id } });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  const game = gameQuery.data;
  const [ply, setPly] = useState<number | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [copied, setCopied] = useState(false);
  const index = ply ?? game?.moves.length ?? 0;
  const fenAt = (n: number) =>
    !game ? START_FEN : n === 0 ? game.initialFen : game.moves[n - 1]?.fen || game.fen;
  const fen = fenAt(index);
  // L'admin apre dal pannello anche le partite altrui: le guarda, non le analizza né le gioca.
  const mine = Boolean(
    game && me && [game.ownerId, game.whiteUserId, game.blackUserId].includes(me.userId),
  );
  const black = Boolean(game && me && game.blackUserId === me.userId);
  const orientation = black !== flipped ? "black" : "white";

  async function run() {
    if (!game) return;
    setError(null);
    setProgress("0%");
    try {
      const plies = await analyzeLine(game.initialFen, game.moves, (done, total) => {
        setProgress(`${Math.round((done / Math.max(1, total)) * 100)}%`);
      });
      const res = await saveAnalysis({ data: { gameId: game.id, plies } });
      if (!res.ok) setError(res.error);
      else {
        qc.setQueryData(["game", id], res.data);
        void qc.invalidateQueries({ queryKey: ["growth"] });
        void qc.invalidateQueries({ queryKey: ["me"] });
        void qc.invalidateQueries({ queryKey: ["mistakes"] });
      }
    } catch (err) {
      if (!(err instanceof Error && err.message === "annullata")) setError("Analisi interrotta.");
    } finally {
      setProgress(null);
      engine.stop();
    }
  }

  if (gameQuery.isLoading) return <p className="text-sm text-muted">Apro la partita…</p>;
  if (!game)
    return (
      <p className="text-sm text-bad">
        {gameQuery.error instanceof Error ? gameQuery.error.message : "Partita non trovata."}
      </p>
    );
  // Probabilità di vittoria del Bianco dopo ogni mossa (0–100): la stessa misura
  // che decide etichette e precisione.
  const chart = (game.analysis ?? []).map((p, i) => ({
    ply: i + 1,
    bianco: Math.round(whiteWinPercent({ cp: p.cp ?? 0, mate: null }) ?? 50),
  }));
  const note = index > 0 ? game.analysis?.[index - 1] : undefined;
  const tag = note ? tagOf(note.loss, note.best, note.drop) : null;
  // Con una mossa imprecisa si mostra che cosa si doveva giocare, nella posizione di prima.
  const better = note?.bestUci && tag && tag !== "best" ? note.bestUci : null;
  let betterSan: string | null = null;
  if (better) {
    const m = playUci(new Chess(fenAt(index - 1)), better);
    betterSan = m?.san ?? null;
  }
  const win = game.analysis
    ? (whiteWinPercent({ cp: index > 0 ? (note?.cp ?? null) : 20, mate: null }) ?? null)
    : null;
  const marks = game.moves.map((_, i) => {
    const n = game.analysis?.[i];
    if (!n) return null;
    const t = tagOf(n.loss, n.best, n.drop);
    return {
      glyph: tagGlyph(t),
      tone: t === "blunder" || t === "mistake" ? "text-bad" : "text-primary",
    };
  });
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="mx-auto w-full max-w-[44rem]">
        <div className="flex items-stretch gap-2">
          {win != null ? <WinBar white={win} flipped={orientation === "black"} /> : null}
          <div className="min-w-0 flex-1">
            <Board
              fen={fen}
              orientation={orientation}
              themeId={prefs.board}
              pieceSet={prefs.pieces}
              coords={prefs.coords}
              dots={false}
              lastMove={index > 0 ? game.moves[index - 1] : null}
              movable={false}
              onMove={() => undefined}
              arrows={
                better ? [{ from: better.slice(0, 2), to: better.slice(2, 4), tone: "good" }] : []
              }
            />
          </div>
        </div>
        <div className="mt-3">
          <StepButtons index={index} total={game.moves.length} onStep={setPly} />
        </div>
        <p aria-live="polite" className="mt-2 min-h-6 text-sm text-muted">
          {note && tag ? (
            <>
              <span className="text-fg">{itSan(note.san)}</span>: {TAG_TEXT[tag]}
              {betterSan ? (
                <>
                  . Meglio <span className="text-good">{itSan(betterSan)}</span>
                </>
              ) : null}
              .
            </>
          ) : (
            "Le frecce della tastiera scorrono la partita."
          )}
        </p>
      </div>
      <div className="space-y-3">
        <Panel className="space-y-3 p-4">
          <div>
            <h1 className="font-display text-2xl">
              {game.whiteName} — {game.blackName}
            </h1>
            <p className="text-sm text-muted">
              {resultLabel(game.result, game.resultReason)} ·{" "}
              {game.opening ?? "apertura non classificata"}
            </p>
          </div>
          {game.accuracyWhite != null || game.accuracyBlack != null ? (
            <dl className="grid grid-cols-2 gap-2 text-center">
              {(
                [
                  ["Bianco", game.accuracyWhite, game.blundersWhite, game.mistakesWhite],
                  ["Nero", game.accuracyBlack, game.blundersBlack, game.mistakesBlack],
                ] as const
              ).map(([who, acc, blunders, mistakes]) => (
                <div key={who} className="rounded-xl bg-raised p-2">
                  <dt className="text-xs text-muted">Precisione {who}</dt>
                  <dd className="font-display text-2xl tabular-nums">
                    {acc != null ? `${acc}%` : "—"}
                  </dd>
                  <dd className="text-xs text-muted">
                    {blunders ?? 0} sviste · {mistakes ?? 0} errori
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {!mine ? null : game.status === "playing" || game.status === "waiting" ? (
            <Link to="/" search={{ partita: game.id }} className="text-sm text-primary">
              Torna a giocare
            </Link>
          ) : (
            <Btn
              kind={game.analysis ? "ghost" : "primary"}
              className="w-full"
              disabled={progress != null || !game.moves.length}
              onClick={() => void run()}
            >
              {progress
                ? `Analisi ${progress}`
                : game.analysis
                  ? "Ricalcola con Stockfish"
                  : "Analizza con Stockfish"}
            </Btn>
          )}
          {game.analysis && !game.analysis.some((p) => p.bestUci) ? (
            <p className="text-xs text-muted">
              Analisi salvata prima delle frecce: ricalcolala per vedere le mosse migliori.
            </p>
          ) : null}
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <MoveList
            sans={game.moves.map((m) => m.san)}
            offset={turnOf(game.initialFen) === "b" ? 1 : 0}
            firstNumber={Number(game.initialFen.split(" ")[5]) || 1}
            here={index}
            onPick={setPly}
            marks={marks}
            className="max-h-72"
          />
          <div className="grid grid-cols-2 gap-2">
            <Btn onClick={() => setFlipped((f) => !f)}>Gira</Btn>
            <Btn
              onClick={() => {
                void navigator.clipboard?.writeText(game.pgn).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1400);
                });
              }}
            >
              {copied ? "Copiato" : "Copia PGN"}
            </Btn>
            <Link
              to="/"
              search={{ fen }}
              className="col-span-2 inline-flex h-11 items-center justify-center rounded-xl border border-line bg-raised text-sm font-medium hover:bg-surface"
            >
              Gioca da questa posizione
            </Link>
          </div>
        </Panel>
        {chart.length ? (
          <Panel className="p-3">
            <p className="px-1 pb-1 text-xs text-muted">Probabilità di vittoria del Bianco</p>
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chart}
                  margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
                  onClick={(state) => {
                    const next = state?.activeTooltipIndex;
                    if (typeof next === "number") setPly(next + 1);
                  }}
                >
                  <XAxis dataKey="ply" hide />
                  <YAxis hide domain={[0, 100]} />
                  <ReferenceLine y={50} stroke="var(--color-line)" />
                  <ReferenceLine x={index} stroke="var(--color-muted)" />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-surface)",
                      border: "1px solid var(--color-line)",
                      borderRadius: 12,
                    }}
                    labelFormatter={(n) => itSan(game.moves[Number(n) - 1]?.san ?? "")}
                    formatter={(v) => [`${String(v)}%`, "Bianco"]}
                    labelStyle={{ color: "var(--color-muted)" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="bianco"
                    stroke="var(--color-primary)"
                    fill="var(--color-primary)"
                    fillOpacity={0.16}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}

const TAG_TEXT = {
  best: "la mossa giusta",
  good: "buona",
  inaccuracy: "imprecisa",
  mistake: "un errore",
  blunder: "una svista",
} as const;

/** Colonna della probabilità di vittoria: la parte chiara è il Bianco. */
function WinBar({ white, flipped }: { white: number; flipped: boolean }) {
  return (
    <div
      className="relative w-3 overflow-hidden rounded-full border border-line bg-[#0d0b09]"
      role="img"
      aria-label={`Probabilità di vittoria del Bianco: ${Math.round(white)}%`}
    >
      <div
        className="absolute inset-x-0 bg-fg transition-[height] duration-300"
        style={{ height: `${white}%`, [flipped ? "top" : "bottom"]: 0 }}
      />
    </div>
  );
}
