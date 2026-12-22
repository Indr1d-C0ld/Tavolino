import { Chess } from "chess.js";
import type { Level } from "./domain";
import { bookMoves } from "./openings.ts";
import { chooseMove, type Candidate } from "./strength.ts";

export type SearchInfo = {
  cp: number | null;
  mate: number | null;
  depth: number;
  pv: string;
};

type Kind = "stockfish" | "fallback";

/** Limiti di una ricerca: si ferma al primo che scatta. */
export type Search = { depth: number; movetime: number; multipv?: number };

type Found = { uci: string; info: SearchInfo; lines: (SearchInfo & Candidate)[] };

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

export type EngineState = "idle" | "loading" | "ready" | "failed";

/**
 * Quanto aspetta una mossa prima di arrendersi al motore interno. Da casa Stockfish
 * (1,8 MB) può metterci quasi un minuto ad arrivare al primo caricamento: meglio
 * aspettare che giocare con un motore che conta solo il materiale.
 */
const MOVE_WAIT_MS = 120_000;

class StockfishClient {
  private worker: Worker | null = null;
  private kind: Kind | null = null;
  private boot: Promise<Kind> | null = null;
  private phase: "idle" | "waitready" | "search" = "idle";
  private pending: {
    resolve: (v: Found) => void;
    reject: (e: Error) => void;
  } | null = null;
  private info: SearchInfo = { cp: null, mate: null, depth: 0, pv: "" };
  private lines: (SearchInfo & Candidate)[] = [];
  private job: ({ fen: string } & Search) | null = null;
  private listeners = new Set<(s: EngineState) => void>();
  state: EngineState = "idle";

  private setState(s: EngineState) {
    this.state = s;
    for (const l of this.listeners) l(s);
  }

  /** Per l'interfaccia: «sto caricando Stockfish», «pronto», «non è partito». */
  subscribe(listener: (s: EngineState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Comincia a scaricare Stockfish senza aspettarlo (all'apertura del tavolo). */
  preload() {
    if (typeof Worker === "undefined") return;
    void this.ready();
  }

  ready(): Promise<Kind> {
    if (this.kind) return Promise.resolve(this.kind);
    this.boot ??= this.start();
    return this.boot;
  }

  /**
   * Avvia il worker e aspetta «uciok» senza limite di tempo: un caricamento lento
   * non è un guasto. Solo un errore vero (file mancante, WebAssembly non
   * supportato) fa ripiegare sul motore interno, e il tentativo successivo riprova.
   */
  private start(): Promise<Kind> {
    this.setState("loading");
    return new Promise((resolve) => {
      let done = false;
      const fail = () => {
        if (done) return;
        done = true;
        this.worker?.terminate();
        this.worker = null;
        this.boot = null;
        this.setState("failed");
        resolve("fallback");
      };
      try {
        const worker = new Worker(`${import.meta.env.BASE_URL}engines/stockfish-19-lite-single.js`);
        this.worker = worker;
        worker.onerror = fail;
        worker.onmessage = (ev: MessageEvent<unknown>) => {
          const line = typeof ev.data === "string" ? ev.data : "";
          if (!done && line.startsWith("uciok")) {
            done = true;
            this.kind = "stockfish";
            this.setState("ready");
            resolve("stockfish");
          }
          this.onLine(line);
        };
        worker.postMessage("uci");
      } catch {
        fail();
      }
    });
  }

  private onLine(line: string) {
    if (this.phase === "search") {
      const parsed = parseInfo(line);
      if (parsed && (parsed.cp != null || parsed.mate != null)) {
        const i = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1) - 1;
        if (i === 0) this.info = parsed;
        const uci = parsed.pv.split(" ")[0];
        if (uci) this.lines[i] = { ...parsed, uci };
      }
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
      pending?.resolve({ uci, info: this.info, lines: this.lines.filter(Boolean) });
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

  /**
   * La mossa di un livello: prima il repertorio di aperture, poi le candidate di
   * Stockfish fra cui `chooseMove` sceglie secondo la forza del livello.
   */
  async playLevel(
    fen: string,
    level: Level,
    /** Mosse giocate dalla posizione iniziale; null se la partita parte da un'altra. */
    sans: string[] | null,
  ): Promise<{ uci: string; info: SearchInfo | null; kind: Kind; book: boolean }> {
    if (sans && sans.length < level.book) {
      // Ai livelli alti niente linee isolate (di solito gambetti dubbi).
      const options = [...bookMoves(sans)].filter(([, n]) => level.level < 5 || n >= 3);
      let pick = Math.random() * options.reduce((a, [, n]) => a + n, 0);
      for (const [san, n] of options) {
        pick -= n;
        if (pick > 0) continue;
        const uci = new Chess(fen).move(san).lan;
        return { uci, info: null, kind: "stockfish", book: true };
      }
    }
    const found = await this.bestMove(fen, level);
    const chosen = chooseMove(found.lines, level);
    return {
      uci: chosen?.uci ?? found.uci,
      info: found.info,
      kind: found.kind,
      book: false,
    };
  }

  /** La mossa migliore a piena forza, nei limiti dati (analisi, suggerimenti, livelli). */
  async bestMove(fen: string, search: Search): Promise<Found & { kind: Kind }> {
    const my = ++this.gen;
    const kind = await Promise.race([
      this.ready(),
      new Promise<Kind>((r) => setTimeout(() => r("fallback"), MOVE_WAIT_MS)),
    ]);
    if (my !== this.gen) throw new Error("annullata");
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
      return { ...fallbackMove(fen, Math.min(search.depth, 2)), lines: [], kind: "fallback" };
    }
    this.info = { cp: null, mate: null, depth: 0, pv: "" };
    this.lines = [];
    this.job = { fen, depth: search.depth, movetime: search.movetime };
    const result = await new Promise<Found>((resolve, reject) => {
      if (my !== this.gen) {
        reject(new Error("annullata"));
        return;
      }
      this.pending = { resolve, reject };
      this.phase = "waitready";
      this.worker?.postMessage(`setoption name MultiPV value ${search.multipv ?? 1}`);
      this.worker?.postMessage("isready");
    });
    if (my !== this.gen) throw new Error("annullata");
    return { ...result, kind: "stockfish" };
  }
}

export const engine = new StockfishClient();

export function whiteEval(
  fen: string,
  info: SearchInfo,
): { cp: number | null; mate: number | null } {
  const white = fen.split(" ")[1] !== "b";
  return {
    cp: info.cp == null ? null : white ? info.cp : -info.cp,
    mate: info.mate == null ? null : white ? info.mate : -info.mate,
  };
}
