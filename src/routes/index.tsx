import { createFileRoute } from "@tanstack/react-router";
import { PlayScreen } from "@/components/chess/play-screen";
import { Shell } from "@/components/shell";

type Search = { partita?: string; stanza?: string; fen?: string };

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    partita: typeof search.partita === "string" ? search.partita : undefined,
    stanza: typeof search.stanza === "string" ? search.stanza : undefined,
    fen: typeof search.fen === "string" ? search.fen : undefined,
  }),
  component: Home,
});

function Home() {
  const { partita, stanza, fen } = Route.useSearch();
  return (
    <Shell>
      <PlayScreen resumeId={partita} room={stanza} startFen={fen} />
    </Shell>
  );
}
