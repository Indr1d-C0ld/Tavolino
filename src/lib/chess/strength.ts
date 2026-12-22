/**
 * Come gioca un livello.
 *
 * Stockfish calcola le mosse candidate con il loro valore (MultiPV) e il livello ne
 * sceglie una: più è debole, più è disposto ad accontentarsi. La scelta è pesata sul
 * valore e ha un tetto: oltre `maxLoss` centipedoni di perdita una mossa non si gioca
 * mai. Così anche i livelli bassi sbagliano come una persona (mosse passive, piani
 * storti, tattiche lunghe non viste) e non regalando pezzi a caso.
 *
 * Modulo senza dipendenze: lo usano il sito, i test e `scripts/motore/torneo.mjs`,
 * che misura la forza vera dei livelli facendoli giocare.
 */

export type Candidate = { uci: string; cp: number | null; mate: number | null };

export type Style = {
  /** Quante mosse candidate chiedere a Stockfish. */
  multipv: number;
  /** Perdita tipica accettata, in centipedoni: 0 = sempre la migliore. */
  temp: number;
  /** Perdita massima di una mossa, in centipedoni. */
  maxLoss: number;
};

/** Valore di una mossa per chi muove; i matti valgono più di qualunque materiale. */
export function candidateScore(c: Candidate): number {
  if (c.mate != null) return c.mate > 0 ? 10_000 - c.mate * 10 : -10_000 - c.mate * 10;
  return Math.max(-3000, Math.min(3000, c.cp ?? 0));
}

/**
 * Sceglie la mossa fra le candidate. `random` è fra 0 e 1 (Math.random).
 *
 * - Un matto in una mossa si gioca sempre.
 * - Una mossa che permette il matto non si gioca se ce n'è una che lo evita.
 * - Per il resto il peso scende con la perdita rispetto alla migliore.
 */
export function chooseMove(
  candidates: Candidate[],
  style: Style,
  random: () => number = Math.random,
): Candidate | null {
  if (!candidates.length) return null;
  const sorted = [...candidates].sort((a, b) => candidateScore(b) - candidateScore(a));
  const best = sorted[0];
  if (style.temp <= 0 || sorted.length === 1) return best;
  if (best.mate === 1) return best;
  const top = candidateScore(best);
  // Con un vantaggio enorme (o un matto trovato) le differenze si misurano da lì in giù.
  const ref = Math.min(top, 1500);
  const pool = sorted
    .map((c) => ({ c, loss: Math.max(0, ref - Math.min(candidateScore(c), 1500)) }))
    .filter((x) => x.loss <= style.maxLoss);
  const weights = pool.map((x) => Math.exp(-x.loss / style.temp));
  let pick = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i += 1) {
    pick -= weights[i];
    if (pick <= 0) return pool[i].c;
  }
  return pool[0].c;
}
