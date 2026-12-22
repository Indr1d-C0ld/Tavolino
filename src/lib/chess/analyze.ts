import { engine, whiteEval } from "./engine";
import {
  plyNote,
  terminalEval,
  turnOf,
  type PlyNote,
  type StoredMove,
  type WhiteEval,
} from "./domain";

/**
 * Stockfish a piena forza, fino a profondità 16 o 1,2 secondi per posizione
 * (quello che arriva prima). Con meno, le valutazioni di due posizioni vicine
 * ballano abbastanza da far sembrare errori mosse buone.
 */
const ANALYSIS = { depth: 16, movetime: 1200 };

function same(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export async function analyzeLine(
  initialFen: string,
  moves: StoredMove[],
  onProgress: (done: number, total: number) => void,
): Promise<PlyNote[]> {
  const fens = [initialFen, ...moves.map((m) => m.fen)];
  const marks: { best: string; eval: WhiteEval | null }[] = [];
  for (let i = 0; i < fens.length; i += 1) {
    // Matto o stallo: lo dice la scacchiera, non serve il motore (che risponderebbe
    // «matto in 0», un punteggio senza segno).
    const end = terminalEval(fens[i]);
    if (end) {
      marks.push({ best: "", eval: end });
    } else {
      const found = await engine.bestMove(fens[i], ANALYSIS);
      const e = whiteEval(fens[i], found.info);
      marks.push({ best: found.uci, eval: e.cp == null && e.mate == null ? null : e });
    }
    onProgress(i + 1, fens.length);
  }
  return moves.map((m, i) => ({
    ...plyNote(
      m.san,
      turnOf(fens[i]),
      marks[i].eval,
      marks[i + 1]?.eval ?? null,
      same(m.uci, marks[i].best),
    ),
    ...(marks[i].best ? { bestUci: marks[i].best } : {}),
  }));
}
