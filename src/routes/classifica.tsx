import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Panel } from "@/components/ui";
import { getLeaderboard } from "@/lib/server/chess";

export const Route = createFileRoute("/classifica")({ component: BoardPage });

function BoardPage() {
  return (
    <Shell>
      <BoardList />
    </Shell>
  );
}

function BoardList() {
  const query = useQuery({
    queryKey: ["leaderboard"],
    queryFn: async () => {
      const res = await getLeaderboard();
      if (!res.ok) throw new Error("Classifica non disponibile");
      return res.data;
    },
  });
  const you = query.data?.find((row) => row.you);
  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-display text-3xl">Classifica</h1>
        <p className="text-sm text-muted">Tutti i tavoli. Il tuo posto {you ? `è il ${you.rank}.` : "compare appena entri."}</p>
      </header>
      {query.isLoading ? <p className="text-sm text-muted">Leggo i punteggi…</p> : null}
      <Panel className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-3 py-3 font-medium">#</th>
              <th className="px-3 py-3 font-medium">Nome</th>
              <th className="px-3 py-3 font-medium">Punteggio</th>
              <th className="px-3 py-3 font-medium">Partite</th>
              <th className="px-3 py-3 font-medium">Vittorie</th>
              <th className="px-3 py-3 font-medium">Enigmi</th>
            </tr>
          </thead>
          <tbody>
            {query.data?.map((row) => (
              <tr key={row.userId} className={row.you ? "bg-raised text-primary" : "border-t border-line"}>
                <td className="px-3 py-3 tabular-nums">{row.rank}</td>
                <td className="px-3 py-3">{row.name}</td>
                <td className="px-3 py-3 tabular-nums">
                  {row.rating}
                  <span className="ml-2 text-xs text-muted">±{row.rd}</span>
                </td>
                <td className="px-3 py-3 tabular-nums">{row.games}</td>
                <td className="px-3 py-3 tabular-nums">{row.wins}</td>
                <td className="px-3 py-3 tabular-nums">{row.puzzles ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {query.data && !query.data.length ? <p className="p-4 text-sm text-muted">Nessun punteggio, per ora.</p> : null}
      </Panel>
    </div>
  );
}
