import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Board } from "@/components/chess/board";
import { Shell } from "@/components/shell";
import { Btn, Panel } from "@/components/ui";
import { analyzeLine } from "@/lib/chess/analyze";
import { engine } from "@/lib/chess/engine";
import { getGame, getMe, saveAnalysis } from "@/lib/server/chess";
import { START_FEN, tagGlyph, tagOf, turnOf, whiteWinPercent } from "@/lib/chess/domain";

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
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await getMe();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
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
  const index = ply ?? game?.moves.length ?? 0;
  const fen = !game
    ? START_FEN
    : index === 0
      ? game.initialFen
      : game.moves[index - 1]?.fen || game.fen;
  const prefs = me.data?.prefs;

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
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="mx-auto w-full max-w-[44rem]">
        <Board
          fen={fen}
          orientation="white"
          themeId={prefs?.board ?? "noce"}
          pieceSet={prefs?.pieces ?? "legno"}
          coords={prefs?.coords !== false}
          dots={false}
          lastMove={index > 0 ? game.moves[index - 1] : null}
          movable={false}
          onMove={() => undefined}
        />
        <div className="mt-3 flex gap-2">
          <Btn kind="ghost" onClick={() => setPly(0)}>
            Inizio
          </Btn>
          <Btn kind="ghost" onClick={() => setPly(Math.max(0, index - 1))}>
            Indietro
          </Btn>
          <Btn kind="ghost" onClick={() => setPly(Math.min(game.moves.length, index + 1))}>
            Avanti
          </Btn>
          <Btn kind="ghost" onClick={() => setPly(game.moves.length)}>
            Fine
          </Btn>
        </div>
      </div>
      <div className="space-y-3">
        <Panel className="space-y-3 p-4">
          <h1 className="font-display text-2xl">
            {game.whiteName} — {game.blackName}
          </h1>
          <p className="text-sm text-muted">{game.opening ?? "Apertura non classificata"}</p>
          <p className="text-sm">
            {game.accuracyWhite != null ? `Bianco ${game.accuracyWhite}%` : "Bianco —"}
            {" · "}
            {game.accuracyBlack != null ? `Nero ${game.accuracyBlack}%` : "Nero —"}
          </p>
          {game.status === "playing" || game.status === "waiting" ? (
            <Link to="/" search={{ partita: String(game.id) }} className="text-sm text-primary">
              Torna a giocare
            </Link>
          ) : (
            <Btn
              kind="primary"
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
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <ol className="max-h-80 space-y-1 overflow-auto text-sm">
            {pairNotes(game).map((row) => (
              <li key={row.n} className="grid grid-cols-[2rem_1fr_1fr] gap-2">
                <span className="text-muted tabular-nums">{row.n}.</span>
                {row.white ? (
                  <MoveCell
                    san={row.white}
                    ply={row.whitePly}
                    active={index}
                    onPick={setPly}
                    tag={row.whiteTag}
                  />
                ) : (
                  <span className="text-muted">…</span>
                )}
                <MoveCell
                  san={row.black}
                  ply={row.blackPly}
                  active={index}
                  onPick={setPly}
                  tag={row.blackTag}
                />
              </li>
            ))}
          </ol>
        </Panel>
        {chart.length ? (
          <Panel className="h-52 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chart}
                onClick={(state) => {
                  const next = state?.activeTooltipIndex;
                  if (typeof next === "number") setPly(next + 1);
                }}
              >
                <CartesianGrid stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="ply" hide />
                <YAxis hide domain={[0, 100]} />
                <ReferenceLine y={50} stroke="var(--color-line)" />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-surface)",
                    border: "1px solid var(--color-line)",
                    borderRadius: 12,
                  }}
                  labelStyle={{ color: "var(--color-muted)" }}
                />
                <Line
                  type="monotone"
                  dataKey="bianco"
                  name="Bianco %"
                  stroke="var(--color-primary)"
                  dot={false}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}

function pairNotes(game: {
  initialFen: string;
  moves: { san: string }[];
  analysis: { loss: number; best: boolean; drop?: number }[] | null;
}) {
  const rows: {
    n: number;
    white?: string;
    black?: string;
    whitePly?: number;
    blackPly?: number;
    whiteTag?: string;
    blackTag?: string;
  }[] = [];
  // Se la partita parte col Nero al tratto, la prima riga ha il Bianco vuoto.
  const offset = turnOf(game.initialFen) === "b" ? 1 : 0;
  const firstNumber = Number(game.initialFen.split(" ")[5]) || 1;
  game.moves.forEach((move, i) => {
    const slot = i + offset;
    const n = Math.floor(slot / 2);
    if (!rows[n]) rows[n] = { n: firstNumber + n };
    const note = game.analysis?.[i];
    const tag = note ? tagGlyph(tagOf(note.loss, note.best, note.drop)) : "";
    if (slot % 2 === 0) {
      rows[n].white = move.san;
      rows[n].whitePly = i + 1;
      rows[n].whiteTag = tag;
    } else {
      rows[n].black = move.san;
      rows[n].blackPly = i + 1;
      rows[n].blackTag = tag;
    }
  });
  return rows;
}

function MoveCell({
  san,
  ply,
  active,
  onPick,
  tag,
}: {
  san?: string;
  ply?: number;
  active: number;
  onPick: (n: number) => void;
  tag?: string;
}) {
  if (!san || ply == null) return <span />;
  const hot =
    tag === "??"
      ? "text-bad"
      : tag === "?"
        ? "text-bad"
        : tag === "?!"
          ? "text-primary"
          : "text-fg";
  return (
    <button
      type="button"
      onClick={() => onPick(ply)}
      className={`text-left tabular-nums ${active === ply ? "text-primary" : hot}`}
    >
      {san}
      {tag ? <span className="ml-1 text-xs">{tag}</span> : null}
    </button>
  );
}
