import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Btn, Chips, PageHead, Panel } from "@/components/ui";
import { serverClock, sharedScreen } from "@/lib/chess/clock";
import { clockLabel, localStamp, resultLabel } from "@/lib/chess/domain";
import { useMe } from "@/lib/use-me";
import { deleteGame, importPgn, listGames } from "@/lib/server/chess";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/archivio")({ component: Archive });

function Archive() {
  return (
    <Shell>
      <ArchiveBody />
    </Shell>
  );
}

function ArchiveBody() {
  const qc = useQueryClient();
  const { me } = useMe();
  const [pgn, setPgn] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [filter, setFilter] = useState<"tutte" | "engine" | "local" | "online" | "import">("tutte");
  /** Partita di cui si è chiesta l'eliminazione: serve un secondo clic. */
  const [asking, setAsking] = useState<number | null>(null);
  const games = useQuery({
    queryKey: ["games"],
    queryFn: async () => {
      const res = await listGames();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  const importer = useMutation({
    mutationFn: () => importPgn({ data: { pgn, ...localStamp() } }),
    onSuccess: (res) => {
      if (!res.ok) setNote(res.error);
      else {
        setNote(
          res.data.count === 1 ? "Una partita importata." : `${res.data.count} partite importate.`,
        );
        setPgn("");
        void qc.invalidateQueries({ queryKey: ["games"] });
        void qc.invalidateQueries({ queryKey: ["growth"] });
      }
    },
  });
  const shown = (games.data ?? []).filter(
    (g) => filter === "tutte" || (filter === "local" ? sharedScreen(g.mode) : g.mode === filter),
  );
  return (
    <div className="space-y-4">
      <PageHead title="Archivio">
        Le tue partite. Aprine una conclusa per analizzarla con Stockfish.
      </PageHead>
      <Panel>
        <details className="p-4">
          <summary className="cursor-pointer font-display text-xl">Importa PGN</summary>
          <div className="mt-3 space-y-3">
            <textarea
              value={pgn}
              onChange={(e) => setPgn(e.target.value)}
              placeholder="Incolla una o più partite"
              className="min-h-28 w-full rounded-xl border border-line bg-raised p-3 text-sm text-fg outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Btn
                kind="primary"
                disabled={importer.isPending || pgn.trim().length < 4}
                onClick={() => importer.mutate()}
              >
                Importa
              </Btn>
              <label className="inline-flex h-11 cursor-pointer items-center rounded-xl border border-line bg-raised px-4 text-sm">
                Da file
                <input
                  type="file"
                  accept=".pgn,text/plain"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void file.text().then(setPgn);
                  }}
                />
              </label>
              {note ? <span className="text-sm text-muted">{note}</span> : null}
            </div>
          </div>
        </details>
      </Panel>
      {games.data?.length ? (
        <Chips
          label="Tipo di partita"
          value={filter}
          onChange={setFilter}
          options={[
            ["tutte", "Tutte"],
            ["engine", "Motore"],
            ["local", "In due"],
            ["online", "Stanza"],
            ["import", "Importate"],
          ]}
        />
      ) : null}
      {games.isLoading ? <p className="text-sm text-muted">Apro l'archivio…</p> : null}
      {games.data && !games.data.length ? (
        <p className="text-sm text-muted">Nessuna partita. Il tavolo è libero.</p>
      ) : null}
      <ul className="space-y-2">
        {shown.map((game) => (
          <li key={game.id}>
            <Panel className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  {game.whiteName} — {game.blackName}
                  {game.result ? (
                    <span className="ml-2 text-muted tabular-nums">
                      {game.result.replace("1/2-1/2", "½–½").replace("-", "–")}
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-muted">
                  {new Date(game.createdAt).toLocaleDateString("it-IT", {
                    day: "numeric",
                    month: "short",
                    year: "2-digit",
                  })}{" "}
                  · {modeLabel(game.mode)} · {clockLabel(game.initialMs, game.incrementMs)}
                  {game.opening ? ` · ${game.opening}` : ""} ·{" "}
                  {game.status === "finished"
                    ? resultLabel(game.result, game.resultReason)
                    : "In corso"}
                </p>
              </div>
              {game.status === "playing" || game.status === "waiting" ? (
                <Link to="/" search={{ partita: game.id }} className="text-sm text-primary">
                  {game.mode === "table" && me && game.ownerId !== me.userId
                    ? "Guarda"
                    : "Riprendi"}
                </Link>
              ) : (
                <Link
                  to="/partita/$id"
                  params={{ id: String(game.id) }}
                  className="text-sm text-primary"
                >
                  Apri
                </Link>
              )}
              {!serverClock(game.mode) || game.status !== "playing" ? (
                <button
                  type="button"
                  className={`text-sm ${asking === game.id ? "text-bad" : "text-muted hover:text-fg"}`}
                  onBlur={() => setAsking(null)}
                  onClick={() => {
                    if (asking !== game.id) {
                      setAsking(game.id);
                      return;
                    }
                    setAsking(null);
                    void deleteGame({ data: { gameId: game.id } }).then((res) => {
                      if (!res.ok) setNote(res.error);
                      void qc.invalidateQueries({ queryKey: ["games"] });
                    });
                  }}
                >
                  {asking === game.id ? "Elimina davvero" : "Elimina"}
                </button>
              ) : null}
            </Panel>
          </li>
        ))}
      </ul>
    </div>
  );
}

function modeLabel(mode: string) {
  if (mode === "engine") return "Motore";
  if (sharedScreen(mode)) return "In due";
  if (mode === "online") return "Stanza";
  return "Importata";
}
