import { createFileRoute } from "@tanstack/react-router";
import { PlayScreen } from "@/components/chess/play-screen";
import { Shell } from "@/components/shell";

type Search = { partita?: number; stanza?: string; fen?: string };

export const Route = createFileRoute("/")({
  // Il router legge `?partita=36` come numero e `?partita="36"` come testo: valgono tutti e due,
  // e lo stesso per un codice di stanza fatto di sole cifre.
  validateSearch: (search: Record<string, unknown>): Search => {
    const partita = Number(search.partita);
    return {
      partita: Number.isInteger(partita) && partita > 0 ? partita : undefined,
      stanza: ["string", "number"].includes(typeof search.stanza)
        ? String(search.stanza)
        : undefined,
      fen: typeof search.fen === "string" ? search.fen : undefined,
    };
  },
  component: Home,
});

function Home() {
  const { partita, stanza, fen } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Shell>
      <PlayScreen
        gameId={partita ?? null}
        room={stanza}
        startFen={fen}
        onGame={(id) => void navigate({ search: id == null ? {} : { partita: id }, replace: true })}
      />
    </Shell>
  );
}
