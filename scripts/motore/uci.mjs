// Stockfish 19 «lite» (lo stesso del sito) come processo UCI, per gli script di misura.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const BIN = fileURLToPath(
  new URL("../../node_modules/stockfish/bin/stockfish-19-lite-single.js", import.meta.url),
);

export class Uci {
  constructor() {
    this.p = spawn(process.execPath, [BIN], { stdio: ["pipe", "pipe", "ignore"] });
    this.waiters = [];
    createInterface({ input: this.p.stdout }).on("line", (l) => {
      const w = this.waiters[0];
      if (!w) return;
      w.lines.push(l);
      if (w.end(l)) {
        this.waiters.shift();
        w.resolve(w.lines);
      }
    });
  }
  send(s) {
    this.p.stdin.write(`${s}\n`);
  }
  until(end) {
    return new Promise((resolve) => this.waiters.push({ lines: [], end, resolve }));
  }
  async init(options = {}) {
    const w = this.until((l) => l === "uciok");
    this.send("uci");
    await w;
    await this.options(options);
  }
  async options(o) {
    for (const [k, v] of Object.entries(o)) this.send(`setoption name ${k} value ${v}`);
    const w = this.until((l) => l === "readyok");
    this.send("isready");
    await w;
  }
  async newGame() {
    this.send("ucinewgame");
    await this.options({});
  }
  /** Ritorna { best, lines: [{uci, cp, mate, depth, pv}] } con le candidate in ordine. */
  async go(fen, limits) {
    const w = this.until((l) => l.startsWith("bestmove"));
    this.send(`position fen ${fen}`);
    this.send(`go ${limits}`);
    const out = await w;
    const lines = [];
    for (const l of out) {
      if (!l.startsWith("info ") || !l.includes(" pv ") || /bound/.test(l)) continue;
      const mate = l.match(/score mate (-?\d+)/);
      const cp = l.match(/score cp (-?\d+)/);
      const pv = l.match(/ pv (.+)$/)[1].split(" ");
      const i = Number(l.match(/multipv (\d+)/)?.[1] ?? 1) - 1;
      lines[i] = {
        uci: pv[0],
        cp: cp ? Number(cp[1]) : null,
        mate: mate ? Number(mate[1]) : null,
        depth: Number(l.match(/ depth (\d+)/)?.[1] ?? 0),
        pv,
      };
    }
    return { best: out.at(-1).split(/\s+/)[1], lines: lines.filter(Boolean) };
  }
  quit() {
    this.p.kill();
  }
}
