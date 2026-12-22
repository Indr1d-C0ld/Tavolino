import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Shell } from "@/components/shell";
import { Panel } from "@/components/ui";
import { getGrowth } from "@/lib/server/chess";

export const Route = createFileRoute("/crescita")({ component: GrowthPage });

function GrowthPage() {
  return (
    <Shell>
      <Growth />
    </Shell>
  );
}

function Growth() {
  const query = useQuery({
    queryKey: ["growth"],
    queryFn: async () => {
      const res = await getGrowth();
      if (!res.ok) throw new Error("Dati non disponibili");
      return res.data;
    },
  });
  if (query.isLoading) return <p className="text-sm text-muted">Metto in fila i numeri…</p>;
  if (!query.data) return <p className="text-sm text-bad">Non riesco a leggere la crescita.</p>;
  const { me, snap, history, openings, achievements } = query.data;
  const rated = snap.wins + snap.losses + snap.draws;
  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-display text-3xl">Crescita</h1>
        <p className="text-sm text-muted">Solo le tue partite. La classifica generale sta a parte.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Punteggio" value={String(me.rating)} hint={`±${me.rd} · picco ${me.peak}`} />
        <Stat label="Serie" value={String(me.streak)} hint={`Migliore ${me.bestStreak}`} />
        <Stat label="Giorni al tavolo" value={String(me.playDays)} hint={`${snap.games} partite giocate`} />
      </div>
      <Panel className="h-64 p-3">
        {history.length > 1 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history.map((p, i) => ({ i, rating: p.rating, delta: p.delta }))}>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis dataKey="i" hide />
              <YAxis domain={["dataMin - 40", "dataMax + 40"]} hide />
              <Tooltip
                contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-line)", borderRadius: 12 }}
                formatter={(value) => [String(value), "Punteggio"]}
              />
              <Line type="monotone" dataKey="rating" stroke="var(--color-primary)" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p className="grid h-full place-items-center text-sm text-muted">Gioca una partita valutata per vedere la curva.</p>
        )}
      </Panel>
      <div className="grid gap-3 sm:grid-cols-2">
        <Panel className="space-y-2 p-4">
          <h2 className="font-display text-xl">Valutate</h2>
          <p className="text-sm tabular-nums">
            {snap.wins} vittorie · {snap.draws} patte · {snap.losses} sconfitte
          </p>
          <p className="text-xs text-muted">{rated ? `${Math.round((snap.wins / rated) * 100)}% di vittorie` : "Ancora nessuna valutata."}</p>
          <p className="text-sm">
            Bianco {snap.winsWhite}/{snap.gamesWhite || 0} · Nero {snap.winsBlack}/{snap.gamesBlack || 0}
          </p>
          <p className="text-sm text-muted">
            Motore {snap.engineWins} vittorie · livello massimo battuto {snap.maxEngineBeaten || "—"}
          </p>
        </Panel>
        <Panel className="space-y-2 p-4">
          <h2 className="font-display text-xl">Studio</h2>
          <p className="text-sm">Accuratezza migliore {snap.bestAccuracy ? `${snap.bestAccuracy}%` : "—"}</p>
          <p className="text-sm text-muted">
            {snap.analyzed} analisi · {snap.cleanGames} partite senza sviste · {snap.imports} importate
          </p>
          <p className="text-sm text-muted">
            Casa {snap.localGames} · online {snap.onlineGames}
          </p>
          <p className="text-sm text-muted">
            Enigmi {snap.puzzlesSolved} risolti
            {snap.puzzlesSolved ? ` · picco ${snap.puzzlePeak}` : ""} · Aperture{" "}
            {snap.openingsLearned} imparate
          </p>
          <p className="text-sm text-muted">
            Bullet {snap.bullet} · Blitz {snap.blitz} · Rapid {snap.rapid} · Classica {snap.classical}
          </p>
        </Panel>
      </div>
      <Panel className="space-y-2 p-4">
        <h2 className="font-display text-xl">Aperture</h2>
        {openings.length ? (
          <ul className="space-y-1 text-sm">
            {openings.map((o) => (
              <li key={o.name} className="flex justify-between gap-3">
                <span>{o.name}</span>
                <span className="tabular-nums text-muted">{o.n}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Le aperture compaiono dopo le prime partite.</p>
        )}
      </Panel>
      <section className="space-y-2">
        <h2 className="font-display text-xl">Traguardi</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {achievements.map((item) => {
            const done = Boolean(item.unlockedAt);
            const ratio = item.target > 0 ? Math.min(1, item.progress / item.target) : 0;
            return (
              <li key={item.code} className={`rounded-2xl border p-3 ${done ? "border-primary bg-surface" : "border-line bg-surface"}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-medium">{item.title}</p>
                  <span className="text-xs text-muted">{done ? "fatto" : `${item.progress}/${item.target}`}</span>
                </div>
                <p className="mt-1 text-sm text-muted">{item.detail}</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                  <div className="h-full bg-primary" style={{ width: `${ratio * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Panel className="p-4">
      <p className="text-xs tracking-wide text-muted uppercase">{label}</p>
      <p className="font-display text-4xl tabular-nums">{value}</p>
      <p className="text-xs text-muted">{hint}</p>
    </Panel>
  );
}
