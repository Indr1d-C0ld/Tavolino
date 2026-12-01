import { cpLoss, engine, whiteEval } from "./engine";
import { levelById, type PlyNote, type StoredMove } from "./domain";

const ANALYSIS = { ...levelById(6), slip: 0, depth: 8, movetime: 180, skill: 20 };

function same(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export async function analyzeLine(
  initialFen: string,
  moves: StoredMove[],
  onProgress: (done: number, total: number) => void,
): Promise<PlyNote[]> {
  const fens = [initialFen, ...moves.map((m) => m.fen)];
  const marks: { best: string; cp: number | null; mate: number | null }[] = [];
  for (let i = 0; i < fens.length; i += 1) {
    const found = await engine.bestMove(fens[i], ANALYSIS);
    const evalWhite = whiteEval(fens[i], found.info);
    marks.push({ best: found.uci, cp: evalWhite.cp, mate: evalWhite.mate });
    onProgress(i, fens.length);
  }
  onProgress(fens.length, fens.length);
  return moves.map((m, i) => {
    const before = marks[i];
    const after = marks[i + 1];
    const whiteMoved = fens[i].split(" ")[1] !== "b";
    const loss = cpLoss(before, after, whiteMoved);
    return {
      san: m.san,
      loss,
      best: same(m.uci, before.best),
      cp: after?.cp ?? null,
    };
  });
}
