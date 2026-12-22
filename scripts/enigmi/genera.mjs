// Genera gli enigmi di Tavolino, senza raccolte esterne.
//
// 1. Due Stockfish volutamente imprecisi giocano partite da aperture diverse.
// 2. Quando un errore apre un'occasione, la posizione diventa candidata.
// 3. Matti: li dimostra `matto.cpp`, che prova tutte le difese (lunghezza minima esatta e
//    mossa chiave unica). Combinazioni e difese: Stockfish a fondo, e si tengono solo se la
//    mossa giusta è una e la seconda scelta vale molto meno.
//
// Uso: node --experimental-strip-types scripts/enigmi/genera.mjs SECONDI grezzi.jsonl ./matto
// Aggiunge righe al file; poi `scegli.mjs` ne fa la raccolta del sito.
import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Chess } from "chess.js";
import { OPENING_LINES } from "../../src/lib/chess/openings.ts";
import { chooseMove } from "../../src/lib/chess/strength.ts";
import { Uci } from "../motore/uci.mjs";

const deadline = Date.now() + Number(process.argv[2]) * 1000;
const OUT = process.argv[3];
const SOLVER = process.argv[4];

class Solver {
  constructor() {
    this.p = spawn(SOLVER, [], { stdio: ["pipe", "pipe", "ignore"] });
    this.q = [];
    createInterface({ input: this.p.stdout }).on("line", (l) => this.q.shift()?.(l));
  }
  async solve(n, fen) {
    const l = await new Promise((r) => {
      this.q.push(r);
      this.p.stdin.write(`${n} ${fen}\n`);
    });
    const [yes, k, u, ...line] = l.split(" ");
    return yes === "si"
      ? { n: Number(k), unique: Number(u) === 1 || (k === "1" && u !== "0"), line }
      : null;
  }
}

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** Una parte ha già stravinto: da qui in poi solo matti banali contro un re solo. */
function decided(chess) {
  let w = 0;
  let b = 0;
  for (const p of chess.board().flat())
    if (p?.color === "w") w += VAL[p.type];
    else if (p) b += VAL[p.type];
  return Math.abs(w - b) >= 13 || Math.min(w, b) < 5;
}

const val = (l) => (l.mate != null ? Math.sign(l.mate) * 2000 : l.cp);

/** Combinazione vincente o mossa che salva: null se la soluzione non è unica. */
async function tactic(e, fen, kind) {
  const chess = new Chess(fen);
  const line = [];
  for (let step = 0; step < 4; step += 1) {
    if (chess.isGameOver()) break;
    await e.options({ MultiPV: 2 });
    const r = await e.go(chess.fen(), "nodes 160000");
    const [a, b] = r.lines;
    if (!a || !b) {
      if (!a || step === 0) return null;
      break; // unica mossa legale: la soluzione è finita prima
    }
    const good =
      kind === "vince" ? val(a) >= 220 && val(b) <= 90 : Math.abs(val(a)) <= 70 && val(b) <= -260;
    if (!good) {
      if (step === 0) return null;
      break;
    }
    chess.move({ from: a.uci.slice(0, 2), to: a.uci.slice(2, 4), promotion: a.uci[4] });
    line.push(a.uci);
    if (kind === "salva" || chess.isGameOver()) break;
    await e.options({ MultiPV: 1 });
    const reply = (await e.go(chess.fen(), "nodes 60000")).lines[0];
    if (!reply) break;
    line.push(reply.uci);
    chess.move({ from: reply.uci.slice(0, 2), to: reply.uci.slice(2, 4), promotion: reply.uci[4] });
  }
  if (line.length % 2 === 0) line.pop(); // si finisce sempre con la mossa di chi risolve
  return line.length ? line : null;
}

let found = 0;
let games = 0;
function save(o) {
  found += 1;
  appendFileSync(OUT, `${JSON.stringify(o)}\n`);
}

async function worker() {
  const e = new Uci();
  await e.init({ Hash: 32 });
  const solver = new Solver();
  while (Date.now() < deadline) {
    games += 1;
    const chess = new Chess();
    const line = OPENING_LINES[Math.floor(Math.random() * OPENING_LINES.length)];
    const len = 4 + Math.floor(Math.random() * (line.moves.length - 3));
    for (const m of line.moves.slice(0, len)) chess.move(m);
    const style = { multipv: 6, temp: 60 + Math.random() * 90, maxLoss: 350 + Math.random() * 350 };
    const depth = 2 + Math.floor(Math.random() * 3);
    let before = 0; // valore della posizione precedente, per chi muove adesso
    let quietUntil = 0;
    let last = "";
    for (
      let ply = 0;
      ply < 160 && !chess.isGameOver() && !decided(chess) && Date.now() < deadline;
      ply += 1
    ) {
      const fen = chess.fen();
      await e.options({ MultiPV: style.multipv });
      const r = await e.go(fen, `depth ${depth} nodes 15000`);
      if (!r.lines.length) break;
      const now = val(r.lines[0]);
      if (ply >= quietUntil) {
        const m = r.lines[0].mate;
        if (now >= 550 || (m && m > 0)) {
          const s = await solver.solve(m > 0 || now >= 900 ? 4 : 3, fen);
          if (s?.unique) {
            save({ kind: "matto", n: s.n, fen, line: s.line, last });
            quietUntil = ply + (s.n === 1 ? 2 : 6);
          }
        }
        if (ply >= quietUntil && now >= 180 && now < 1500 && before < 110) {
          const t = await tactic(e, fen, "vince");
          if (t) {
            save({ kind: "vince", fen, line: t, last });
            quietUntil = ply + 8;
          }
        } else if (
          ply >= quietUntil &&
          Math.abs(now) <= 80 &&
          r.lines[1] &&
          val(r.lines[1]) <= -180 &&
          chess.moves().length >= 6
        ) {
          const t = await tactic(e, fen, "salva");
          if (t && t[0].slice(2, 4) !== last.slice(2, 4)) {
            save({ kind: "salva", fen, line: t, last });
            quietUntil = ply + 8;
          }
        }
      }
      const c = chooseMove(r.lines, style);
      before = -val(c);
      last = c.uci;
      chess.move({ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), promotion: c.uci[4] });
    }
  }
  e.quit();
  solver.p.kill();
}
await Promise.all(Array.from({ length: Number(process.env.PROCESSI ?? 8) }, worker));
console.log(`${games} partite, ${found} enigmi grezzi`);
process.exit(0);
