import { Chess } from "chess.js";

export type PuzzleTheme =
  | "matto1"
  | "matto2"
  | "matto3"
  | "matto4"
  | "vince"
  | "salva"
  | "forchetta"
  | "sacrificio"
  | "scoperta"
  | "promozione"
  | "traversa"
  | "affogato"
  | "quieta"
  | "finale";

export type Puzzle = {
  id: string;
  fen: string;
  /** Mosse UCI alternate: chi risolve, risposta, chi risolve, ... */
  line: string[];
  kind: "matto" | "vince" | "salva";
  /** Solo per i matti: in quante mosse, dimostrato dal risolutore. */
  n: number | null;
  themes: PuzzleTheme[];
  rating: number;
};

export const THEMES: { id: PuzzleTheme; name: string; detail: string }[] = [
  { id: "matto1", name: "Matto in una", detail: "Una mossa e la partita è finita." },
  { id: "matto2", name: "Matto in due", detail: "Qualunque sia la difesa, alla seconda è matto." },
  { id: "matto3", name: "Matto in tre", detail: "Serve vedere l'intera sequenza." },
  { id: "matto4", name: "Matto in quattro", detail: "Per chi calcola lontano." },
  { id: "vince", name: "Mossa vincente", detail: "Una sola mossa porta un vantaggio decisivo." },
  { id: "salva", name: "Difesa unica", detail: "Una sola mossa tiene in piedi la partita." },
  { id: "forchetta", name: "Forchetta", detail: "Un pezzo ne attacca due insieme." },
  { id: "sacrificio", name: "Sacrificio", detail: "Si dà materiale per avere di più." },
  { id: "scoperta", name: "Scacco di scoperta", detail: "Un pezzo si sposta, un altro dà scacco." },
  { id: "traversa", name: "Ultima traversa", detail: "Il re chiuso dietro ai suoi pedoni." },
  { id: "affogato", name: "Matto affogato", detail: "Il cavallo e un re senza aria." },
  { id: "promozione", name: "Promozione", detail: "Il pedone arriva in fondo." },
  { id: "quieta", name: "Mossa quieta", detail: "Né scacco né presa: la più difficile da vedere." },
  { id: "finale", name: "Finali", detail: "Pochi pezzi, precisione assoluta." },
];

export function themeName(id: PuzzleTheme): string {
  return THEMES.find((t) => t.id === id)?.name ?? id;
}

const NUMBERS = ["", "una mossa", "due mosse", "tre mosse", "quattro mosse"];

/** La consegna, come la leggerebbe un istruttore. */
export function puzzleTask(p: Pick<Puzzle, "fen" | "kind" | "n">): string {
  const white = p.fen.split(" ")[1] !== "b";
  const who = white ? "Il Bianco" : "Il Nero";
  if (p.kind === "matto") return `${who} muove e dà matto in ${NUMBERS[p.n ?? 1]}.`;
  if (p.kind === "salva") return `${who} muove: una sola mossa salva la partita.`;
  return `${who} muove e vince: trova la mossa decisiva.`;
}

export function uciParts(uci: string) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] };
}

/**
 * La mossa risolve questo passo? Vale quella della soluzione; all'ultima mossa di un
 * matto vale qualunque matto.
 */
export function solves(fen: string, uci: string, expected: string, mate: boolean): boolean {
  if (uci === expected) return true;
  if (!mate) return false;
  const chess = new Chess(fen);
  try {
    chess.move(uciParts(uci));
  } catch {
    return false;
  }
  return chess.isCheckmate();
}

/** Controlla per intero le mosse di chi risolve (lo rifà il server prima di dare punti). */
export function checkSolution(p: Puzzle, moves: string[]): boolean {
  const mine = p.line.filter((_, i) => i % 2 === 0);
  if (moves.length !== mine.length) return false;
  const chess = new Chess(p.fen);
  for (let i = 0; i < p.line.length; i += 1) {
    if (i % 2 === 0) {
      const last = i === p.line.length - 1;
      const uci = moves[i / 2];
      if (!solves(chess.fen(), uci, p.line[i], last && p.kind === "matto")) return false;
      if (last) return true;
    }
    chess.move(uciParts(p.line[i]));
  }
  return true;
}
