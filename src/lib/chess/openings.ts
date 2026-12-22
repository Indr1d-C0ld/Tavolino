import { OPENINGS_RAW } from "./openings-data.ts";

export type OpeningLine = {
  /** Identificativo stabile (finisce nel database): famiglia-variante. */
  id: string;
  eco: string;
  /** Chi sceglie questa apertura: è il colore proposto per allenarsi. */
  side: "w" | "b";
  level: 1 | 2 | 3;
  family: string;
  name: string;
  moves: string[];
  idea: string;
};

function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const OPENING_LINES: OpeningLine[] = OPENINGS_RAW.trim()
  .split("\n")
  .map((row) => {
    const [eco, side, level, family, name, moves, idea] = row.split("|");
    return {
      id: `${slug(family)}-${slug(name)}`,
      eco,
      side: side as "w" | "b",
      level: Number(level) as 1 | 2 | 3,
      family,
      name,
      moves: moves.split(" "),
      idea,
    };
  });

export const LEVEL_LABEL = { 1: "Base", 2: "Intermedia", 3: "Avanzata" } as const;

const BY_ID = new Map(OPENING_LINES.map((l) => [l.id, l]));
export function openingById(id: string): OpeningLine | null {
  return BY_ID.get(id) ?? null;
}

/** La posizione senza i contatori: due ordini di mosse diversi arrivano alla stessa chiave. */
export function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

/**
 * Le continuazioni del repertorio dopo queste mosse (SAN → numero di linee). Confronta solo
 * il testo delle mosse: non rigioca niente, quindi non costa nulla nemmeno su un telefono.
 */
export function bookMoves(sans: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of OPENING_LINES) {
    if (l.moves.length <= sans.length || !sans.every((s, i) => l.moves[i] === s)) continue;
    const next = l.moves[sans.length];
    out.set(next, (out.get(next) ?? 0) + 1);
  }
  return out;
}

/** Le linee che cominciano così: per dire «buona mossa, ma è un'altra apertura». */
export function linesFrom(sans: string[]): OpeningLine[] {
  return OPENING_LINES.filter(
    (l) => l.moves.length >= sans.length && sans.every((s, i) => l.moves[i] === s),
  );
}
