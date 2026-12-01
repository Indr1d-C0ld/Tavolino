import { Chess } from "chess.js";
import type { Level } from "./domain";

export type SearchInfo = {
  cp: number | null;
  mate: number | null;
  depth: number;
  pv: string;
};

type Kind = "stockfish" | "fallback";

const VAL: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function sideMaterial(chess: Chess): number {
  const turn = chess.turn();
  let s = 0;
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p) continue;
      const v = VAL[p.type] ?? 0;
      s += p.color === turn ? v : -v;
    }
  }
  return s;
}

function negamax(chess: Chess, depth: number, alpha: number, beta: number): number {
  if (chess.isCheckmate()) return -100_000 - depth;
  if (chess.isDraw()) return 0;
  if (depth === 0) return sideMaterial(chess);
  const moves = chess.moves({ verbose: true });
  moves.sort((a, b) => Number(b.isCapture()) - Number(a.isCapture()));
  let best = -200_000;
  for (const m of moves) {
    chess.move(m.lan);
    const score = -negamax(chess, depth - 1, -beta, -alpha);
    chess.undo();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

function fallbackMove(fen: string, depth: number): { uci: string; info: SearchInfo } {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return { uci: "0000", info: { cp: 0, mate: null, depth: 0, pv: "" } };
  let bestUci = moves[0].lan;
  let best = -200_000;
  const d = Math.max(1, Math.min(depth, 2));
  for (const m of moves) {
    chess.move(m.lan);
    const score = -negamax(chess, d - 1, -200_000, 200_000);
    chess.undo();
    if (score > best) {
      best = score;
      bestUci = m.lan;
    }
  }
  const turn = fen.split(" ")[1] === "b" ? -1 : 1;
  return { uci: bestUci, info: { cp: best * turn, mate: null, depth: d, pv: bestUci } };
}

function parseInfo(line: string): SearchInfo | null {
  if (!line.startsWith("info ") || !line.includes(" score ")) return null;
  if (line.includes(" lowerbound") || line.includes(" upperbound")) return null;
  const depth = Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0);
  const mate = line.match(/\bscore mate (-?\d+)/);
  const cp = line.match(/\bscore cp (-?\d+)/);
  const pv = line.match(/\bpv (.+)$/)?.[1] ?? "";
  return {
    depth,
    mate: mate ? Number(mate[1]) : null,
    cp: cp ? Number(cp[1]) : null,
    pv,
  };
}

class StockfishClient {
  private worker: Worker | null = null;
  private kind: Kind | null = null;
  private boot: Promise<Kind> | null = null;
  private phase: "idle" | "waitready" | "search" = "idle";
  private pending: { resolve: (v: { uci: string; info: SearchInfo }) => void; reject: (e: Error) => void } | null = null;
  private info: SearchInfo = { cp: null, mate: null, depth: 0, pv: "" };
  private job: { fen: string; depth: number; movetime: number } | null = null;

  ready(): Promise<Kind> {
    if (this.kind) return Promise.resolve(this.kind);
    this.boot ??= this.start();
    return this.boot;
  }

  private start(): Promise<Kind> {
    return new Promise((resolve) => {
      let done = false;
      const finish = (k: Kind) => {
        if (done) return;
        done = true;
        this.kind = k;
        resolve(k);
      };
      try {
        const worker = new Worker(`${import.meta.env.BASE_URL}engines/stockfish-19-lite-single.js`);
        this.worker = worker;
        const timer = window.setTimeout(() => {
          worker.terminate();
          this.worker = null;
          finish("fallback");
        }, 10000);
        worker.onerror = () => {
          window.clearTimeout(timer);
          worker.terminate();
          this.worker = null;
          finish("fallback");
        };
        worker.onmessage = (ev: MessageEvent<unknown>) => {
          const line = typeof ev.data === "string" ? ev.data : "";
          if (!done && (line === "uciok" || line.startsWith("uciok"))) {
            window.clearTimeout(timer);
            finish("stockfish");
          }
          this.onLine(line);
        };
        worker.postMessage("uci");
      } catch {
        finish("fallback");
      }
    });
  }

  private onLine(line: string) {
    if (this.phase === "search") {
      const parsed = parseInfo(line);
      if (parsed && (parsed.cp != null || parsed.mate != null)) this.info = parsed;
    }
    if (line === "readyok" && this.phase === "waitready" && this.job && this.worker) {
      this.phase = "search";
      this.worker.postMessage(`position fen ${this.job.fen}`);
      this.worker.postMessage(`go depth ${this.job.depth} movetime ${this.job.movetime}`);
      return;
    }
    if (line.startsWith("bestmove ")) {
      if (this.skipBest > 0) {
        this.skipBest -= 1;
        return;
      }
      if (this.phase !== "search") return;
      const uci = line.split(/\s+/)[1] ?? "0000";
      this.phase = "idle";
      const pending = this.pending;
      this.pending = null;
      pending?.resolve({ uci, info: this.info });
    }
  }

  private gen = 0;
  private skipBest = 0;

  stop() {
    this.gen += 1;
    if (this.phase !== "idle") {
      if (this.phase === "search") this.skipBest += 1;
      this.phase = "idle";
      this.worker?.postMessage("stop");
      this.pending?.reject(new Error("annullata"));
      this.pending = null;
    }
  }

  async bestMove(fen: string, level: Level): Promise<{ uci: string; info: SearchInfo; kind: Kind }> {
    const kind = await this.ready();
    const my = ++this.gen;
    if (this.pending || this.phase === "search") {
      if (this.phase === "search") this.skipBest += 1;
      this.phase = "idle";
      this.worker?.postMessage("stop");
      this.pending?.reject(new Error("annullata"));
      this.pending = null;
    }
    if (kind === "fallback" || !this.worker) {
      await new Promise((r) => setTimeout(r, 40));
      if (my !== this.gen) throw new Error("annullata");
      return { ...fallbackMove(fen, Math.min(level.depth, 2)), kind: "fallback" };
    }
    this.info = { cp: null, mate: null, depth: 0, pv: "" };
    this.job = { fen, depth: level.depth, movetime: level.movetime };
    const result = await new Promise<{ uci: string; info: SearchInfo }>((resolve, reject) => {
      if (my !== this.gen) {
        reject(new Error("annullata"));
        return;
      }
      this.pending = { resolve, reject };
      this.phase = "waitready";
      this.worker?.postMessage(`setoption name Skill Level value ${level.skill}`);
      this.worker?.postMessage("setoption name UCI_LimitStrength value false");
      this.worker?.postMessage("isready");
    });
    if (my !== this.gen) throw new Error("annullata");
    return { ...result, kind: "stockfish" };
  }
}

export const engine = new StockfishClient();

export function whiteEval(fen: string, info: SearchInfo): { cp: number | null; mate: number | null } {
  const white = fen.split(" ")[1] !== "b";
  return {
    cp: info.cp == null ? null : white ? info.cp : -info.cp,
    mate: info.mate == null ? null : white ? info.mate : -info.mate,
  };
}

export function cpLoss(before: { cp: number | null; mate: number | null }, after: { cp: number | null; mate: number | null }, whiteMoved: boolean): number {
  const b = toCp(before);
  const a = toCp(after);
  if (b == null || a == null) return 0;
  return Math.max(0, whiteMoved ? b - a : a - b);
}

function toCp(v: { cp: number | null; mate: number | null }): number | null {
  if (v.mate != null) {
    if (v.mate === 0) return 0;
    const sign = v.mate > 0 ? 1 : -1;
    return sign * (10000 - Math.min(99, Math.abs(v.mate)) * 10);
  }
  return v.cp;
}
