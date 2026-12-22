import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Chess } from "chess.js";
import { ArrowLeft, Check, Repeat2, Search, Shuffle, Star } from "lucide-react";
import { Board, type Arrow, type Tone } from "@/components/chess/board";
import { MoveList, StepButtons } from "@/components/chess/move-list";
import { Shell } from "@/components/shell";
import { Btn, Chips, Meter, PageHead, Panel, TextInput } from "@/components/ui";
import {
  LEVEL_LABEL,
  OPENING_LINES,
  linesFrom,
  openingById,
  type OpeningLine,
} from "@/lib/chess/openings";
import { itSan } from "@/lib/chess/domain";
import { playResult, playWood } from "@/lib/chess/sound";
import { listOpeningProgress, saveOpeningRun, type OpeningProgress } from "@/lib/server/training";
import { useMe } from "@/lib/use-me";

type Search = { linea?: string };

export const Route = createFileRoute("/aperture")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    linea: typeof s.linea === "string" ? s.linea : undefined,
  }),
  component: OpeningsPage,
});

function useProgress() {
  return useQuery({
    queryKey: ["openings"],
    queryFn: async () => {
      const res = await listOpeningProgress();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}

function OpeningsPage() {
  const { linea } = Route.useSearch();
  const line = linea ? openingById(linea) : null;
  return <Shell>{line ? <Trainer key={line.id} line={line} /> : <Catalogue />}</Shell>;
}

const isDue = (p: OpeningProgress) => p.dueAt != null && new Date(p.dueAt).getTime() <= Date.now();
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** «1.e4 e5 2.Cf3…»: le prime mosse in chiaro. */
function preview(moves: string[], n = 6): string {
  return moves
    .slice(0, n)
    .map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}.${itSan(m)}` : itSan(m)))
    .join(" ");
}

/** «e4 e5 Cf3» o «1.e4 e5 2.Nf3»: la ricerca per mosse accetta le due notazioni. */
function startsLike(moves: string[], query: string): boolean {
  const q = query.replace(/\d+\.+\s*/g, "").trim();
  if (!q) return false;
  return (
    moves.join(" ").toLowerCase().startsWith(q) ||
    moves.map(itSan).join(" ").toLowerCase().startsWith(q)
  );
}

// ── Elenco ───────────────────────────────────────────────────────────────

function Catalogue() {
  const navigate = useNavigate();
  const progress = useProgress();
  const [text, setText] = useState("");
  const [side, setSide] = useState<"tutte" | "w" | "b">("tutte");
  const [level, setLevel] = useState<"0" | "1" | "2" | "3">("0");
  const byLine = useMemo(() => {
    const map = new Map<string, OpeningProgress>();
    for (const p of progress.data ?? []) {
      const old = map.get(p.lineId);
      if (!old || p.clean > old.clean) map.set(p.lineId, p);
    }
    return map;
  }, [progress.data]);
  const due = (progress.data ?? []).filter(isDue);
  const learned = [...byLine.values()].filter((p) => p.bestErrors === 0).length;

  const query = plain(text.trim());
  const shown = OPENING_LINES.filter(
    (l) =>
      (side === "tutte" || l.side === side) &&
      (level === "0" || String(l.level) === level) &&
      (!query ||
        plain(`${l.family} ${l.name} ${l.eco}`).includes(query) ||
        startsLike(l.moves, query)),
  );
  const families = new Map<string, OpeningLine[]>();
  for (const l of shown) families.set(l.family, [...(families.get(l.family) ?? []), l]);
  const filtered = Boolean(query) || side !== "tutte" || level !== "0";
  const open = (id: string) => void navigate({ to: "/aperture", search: { linea: id } });

  return (
    <div className="space-y-5">
      <PageHead
        title="Aperture"
        aside={
          <div className="flex gap-2">
            {due.length ? (
              <Btn kind="primary" onClick={() => open(due[0].lineId)}>
                <Repeat2 className="size-4" /> Ripassa ({due.length})
              </Btn>
            ) : null}
            <Btn
              onClick={() => {
                const pool = shown.filter((l) => !byLine.has(l.id));
                const list = pool.length ? pool : shown.length ? shown : OPENING_LINES;
                open(list[Math.floor(Math.random() * list.length)].id);
              }}
            >
              <Shuffle className="size-4" /> Una a caso
            </Btn>
          </div>
        }
      >
        {OPENING_LINES.length} linee da guardare, provare e imparare a memoria. Quelle imparate
        tornano da ripassare a distanza di giorni.
      </PageHead>

      <div className="space-y-2">
        <Meter value={learned} max={OPENING_LINES.length} label="Linee imparate" />
        <p className="text-xs text-muted">
          {learned} imparate su {OPENING_LINES.length}
        </p>
      </div>

      <div className="space-y-3">
        <label className="relative block">
          <span className="sr-only">Cerca un'apertura</span>
          <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted" />
          <TextInput
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Cerca: siciliana, B90, e4 e5 Cf3…"
            className="pl-9"
          />
        </label>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Chips
            label="Colore"
            value={side}
            onChange={setSide}
            options={[
              ["tutte", "Tutte"],
              ["w", "Col Bianco"],
              ["b", "Col Nero"],
            ]}
          />
          <Chips
            label="Difficoltà"
            value={level}
            onChange={setLevel}
            options={[
              ["0", "Ogni livello"],
              ["1", "Base"],
              ["2", "Intermedie"],
              ["3", "Avanzate"],
            ]}
          />
        </div>
      </div>

      {!shown.length ? (
        <p className="text-sm text-muted">Nessuna apertura con questi filtri.</p>
      ) : null}
      <div className="grid items-start gap-3 md:grid-cols-2">
        {[...families].map(([family, lines]) => {
          const known = lines.filter((l) => byLine.get(l.id)?.bestErrors === 0).length;
          return (
            <Panel key={family}>
              {/* `key` riapre o richiude il gruppo quando cambiano i filtri */}
              <details key={String(filtered)} open={filtered} className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-4 hover:bg-raised/50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-xl">{family}</span>
                    <span className="block truncate text-xs text-muted">
                      {preview(commonStart(lines))}
                    </span>
                  </span>
                  <span className="text-sm text-muted tabular-nums">
                    {known ? `${known}/` : ""}
                    {lines.length}
                  </span>
                </summary>
                <ul className="border-t border-line p-2">
                  {lines.map((l) => (
                    <li key={l.id}>
                      <Link
                        to="/aperture"
                        search={{ linea: l.id }}
                        className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-raised"
                      >
                        <span
                          aria-hidden="true"
                          className={`size-3 shrink-0 rounded-full border ${
                            l.side === "w" ? "border-fg bg-fg" : "border-muted bg-bg"
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm">
                            {l.name}
                            <span className="sr-only">
                              {l.side === "w" ? ", col Bianco" : ", col Nero"}
                            </span>
                          </span>
                          <span className="text-xs text-muted">
                            {l.eco} · {LEVEL_LABEL[l.level]}
                          </span>
                        </span>
                        <Status p={byLine.get(l.id)} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

/** Le mosse che tutte le linee di una famiglia hanno in comune. */
function commonStart(lines: OpeningLine[]): string[] {
  const first = lines[0].moves;
  let n = first.length;
  for (const l of lines) {
    let i = 0;
    while (i < n && l.moves[i] === first[i]) i += 1;
    n = i;
  }
  return first.slice(0, Math.max(1, n));
}

function Status({ p }: { p?: OpeningProgress }) {
  if (!p) return null;
  if (isDue(p)) return <span className="text-xs text-primary">da ripassare</span>;
  if (p.bestErrors !== 0) return <span className="text-xs text-muted">iniziata</span>;
  return (
    <span className="flex text-primary" title={`${p.clean} ripassi puliti di seguito`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} className={`size-3.5 ${p.clean >= n ? "fill-current" : "opacity-30"}`} />
      ))}
      <span className="sr-only">imparata</span>
    </span>
  );
}

// ── Allenamento ──────────────────────────────────────────────────────────

type Mode = "guarda" | "impara" | "prova";

function Trainer({ line }: { line: OpeningLine }) {
  const qc = useQueryClient();
  const { prefs } = useMe();
  const progress = useProgress();
  const [mode, setMode] = useState<Mode>("guarda");
  const [side, setSide] = useState<"w" | "b">(line.side);
  const [ply, setPly] = useState(0);
  const [errors, setErrors] = useState(0);
  /** Tentativi sbagliati sulla mossa corrente: il primo indica il pezzo, il secondo la mossa. */
  const [misses, setMisses] = useState(0);
  const [note, setNote] = useState<{ tone: Tone; text: string } | null>(null);
  const [saved, setSaved] = useState<OpeningProgress | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const sent = useRef(false);

  const steps = useMemo(() => {
    const chess = new Chess();
    return line.moves.map((san) => chess.move(san));
  }, [line]);
  const total = steps.length;
  const fen = ply === 0 ? steps[0].before : steps[ply - 1].after;
  const next = ply < total ? steps[ply] : null;
  const drill = mode !== "guarda";
  const myTurn = drill && next?.color === side;
  const done = drill && ply >= total;

  function restart(m: Mode, s: "w" | "b" = side) {
    sent.current = false;
    setMode(m);
    setSide(s);
    setPly(0);
    setErrors(0);
    setMisses(0);
    setNote(null);
    setSaved(null);
    setFailed(null);
  }

  // L'avversario risponde da solo.
  useEffect(() => {
    if (!drill || !next || next.color === side) return;
    const t = window.setTimeout(
      () => {
        setPly((p) => p + 1);
        if (prefs.sound) playWood(next.isCapture());
      },
      ply === 0 ? 700 : 480,
    );
    return () => window.clearTimeout(t);
  }, [drill, next, side, ply, prefs.sound]);

  useEffect(() => {
    if (!done || mode !== "prova" || sent.current) return;
    sent.current = true;
    if (prefs.sound) playResult(errors === 0);
    saveOpeningRun({ data: { lineId: line.id, side, errors } })
      .then((res) => {
        if (!res.ok) return setFailed(res.error);
        setSaved(res.data);
        void qc.invalidateQueries({ queryKey: ["openings"] });
        void qc.invalidateQueries({ queryKey: ["growth"] });
      })
      .catch(() => setFailed("Risultato non salvato: controlla la connessione."));
  }, [done, mode, errors, line.id, side, prefs.sound, qc]);

  function tryMove(from: string, to: string, promotion?: string) {
    if (!next || !myTurn) return;
    const chess = new Chess(fen);
    const m = chess.move({ from, to, promotion });
    if (m.san === next.san) {
      if (prefs.sound) playWood(m.isCapture());
      setPly(ply + 1);
      setMisses(0);
      setNote(null);
      return;
    }
    const others = linesFrom([...line.moves.slice(0, ply), m.san]);
    if (others.length) {
      const names = [...new Set(others.map((o) => `${o.family} (${o.name})`))];
      setNote({
        tone: "info",
        text: `${itSan(m.san)} è buona, ma porta altrove: ${names[0]}. Qui cerchiamo un'altra mossa.`,
      });
      return;
    }
    if (misses === 0) setErrors(errors + 1);
    setMisses(misses + 1);
    setNote({
      tone: "bad",
      text:
        misses === 0
          ? `${itSan(m.san)} non è di questa linea. Guarda il pezzo evidenziato.`
          : `La mossa è ${itSan(next.san)}.`,
    });
  }

  const arrows: Arrow[] = [];
  const marks: Record<string, Tone> = {};
  if (next) {
    if (mode === "guarda") arrows.push({ from: next.from, to: next.to, tone: "info" });
    else if (myTurn && (mode === "impara" || misses >= 2))
      arrows.push({ from: next.from, to: next.to, tone: "good" });
    else if (myTurn && misses === 1) marks[next.from] = "hint";
  }

  const family = OPENING_LINES.filter((l) => l.family === line.family);
  const due = (progress.data ?? []).filter((p) => isDue(p) && p.lineId !== line.id);
  const nextId =
    due[0]?.lineId ??
    family[(family.findIndex((l) => l.id === line.id) + 1) % family.length]?.id ??
    line.id;

  return (
    <div className="space-y-3">
      <Link
        to="/aperture"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" /> Tutte le aperture
      </Link>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="mx-auto w-full max-w-[44rem]">
          <Board
            fen={fen}
            orientation={side === "w" ? "white" : "black"}
            themeId={prefs.board}
            pieceSet={prefs.pieces}
            coords={prefs.coords}
            dots={prefs.dots}
            lastMove={ply > 0 ? steps[ply - 1] : null}
            movable={Boolean(myTurn)}
            onMove={tryMove}
            arrows={arrows}
            marks={marks}
          />
          {mode === "guarda" ? (
            <div className="mt-3">
              <StepButtons index={ply} total={total} onStep={setPly} />
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              <Meter value={ply} max={total} label="Avanzamento della linea" />
            </div>
          )}
          <p
            aria-live="polite"
            className={`mt-2 min-h-6 text-sm ${
              note?.tone === "bad" ? "text-bad" : note ? "text-[#8fbfe8]" : "text-muted"
            }`}
          >
            {note?.text ??
              (mode === "guarda"
                ? "Scorri le mosse con le frecce, poi passa a impararle."
                : done
                  ? ""
                  : myTurn
                    ? mode === "impara"
                      ? "Tocca a te: segui la freccia."
                      : "Tocca a te: che cosa si gioca qui?"
                    : "L'avversario risponde…")}
          </p>
        </div>

        <div className="space-y-3">
          <Panel className="space-y-3 p-4">
            <div>
              <p className="text-xs text-muted">
                {line.eco} · {LEVEL_LABEL[line.level]}
              </p>
              <h1 className="font-display text-2xl">{line.family}</h1>
              <p className="text-primary">{line.name}</p>
            </div>
            <p className="text-sm leading-relaxed">{line.idea}</p>
            <Chips
              label="Colore con cui allenarsi"
              value={side}
              onChange={(s) => restart(mode, s)}
              options={[
                ["w", "Gioco il Bianco"],
                ["b", "Gioco il Nero"],
              ]}
            />
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Modo">
              {(
                [
                  ["guarda", "Guarda"],
                  ["impara", "Impara"],
                  ["prova", "Prova"],
                ] as const
              ).map(([id, label]) => (
                <Btn
                  key={id}
                  kind={mode === id ? "primary" : "ghost"}
                  aria-pressed={mode === id}
                  className="px-2"
                  onClick={() => restart(id)}
                >
                  {label}
                </Btn>
              ))}
            </div>
          </Panel>

          {done ? (
            <Panel className="space-y-3 border-primary p-4">
              <h2 className="flex items-center gap-2 font-display text-xl">
                {mode === "impara" ? (
                  "Percorsa tutta"
                ) : errors === 0 ? (
                  <>
                    <Check className="size-5 text-good" /> Perfetta
                  </>
                ) : (
                  `${errors} ${errors === 1 ? "mossa da rivedere" : "mosse da rivedere"}`
                )}
              </h2>
              <p className="text-sm text-muted">
                {mode === "impara"
                  ? "Adesso prova senza frecce."
                  : failed
                    ? failed
                    : saved && errors === 0
                      ? `Ripasso pulito numero ${saved.clean}. Torna ${whenDue(saved.dueAt)}.`
                      : "Rifalla subito: la seconda volta resta in mente."}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {mode === "impara" || errors > 0 ? (
                  <Btn kind="primary" onClick={() => restart("prova")}>
                    Prova a memoria
                  </Btn>
                ) : (
                  <Link
                    to="/aperture"
                    search={{ linea: nextId }}
                    className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-3 text-sm font-medium text-primary-ink"
                  >
                    {due.length ? "Prossimo ripasso" : "Prossima linea"}
                  </Link>
                )}
                <Link
                  to="/"
                  search={{ fen: steps[total - 1].after }}
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-raised px-3 text-sm font-medium hover:bg-surface"
                >
                  Continua la partita
                </Link>
              </div>
            </Panel>
          ) : null}

          <Panel className="p-4">
            <MoveList
              // A memoria le mosse non ancora giocate restano nascoste.
              sans={mode === "guarda" ? line.moves : line.moves.slice(0, ply)}
              here={ply}
              onPick={mode === "guarda" ? setPly : undefined}
              className="max-h-64"
            />
          </Panel>

          {family.length > 1 ? (
            <Panel className="p-4">
              <h2 className="mb-2 text-sm text-muted">Altre linee: {line.family}</h2>
              <ul className="max-h-56 space-y-0.5 overflow-auto text-sm">
                {family
                  .filter((l) => l.id !== line.id)
                  .map((l) => (
                    <li key={l.id}>
                      <Link
                        to="/aperture"
                        search={{ linea: l.id }}
                        className="block rounded-lg px-2 py-1.5 hover:bg-raised"
                      >
                        {l.name}
                      </Link>
                    </li>
                  ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function whenDue(iso: string | null): string {
  if (!iso) return "presto";
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return days <= 0 ? "oggi" : days === 1 ? "domani" : `fra ${days} giorni`;
}
