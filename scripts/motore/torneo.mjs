// Misura la forza dei livelli facendoli giocare fra loro e contro Stockfish limitato
// (UCI_Elo). Uso: node --experimental-strip-types scripts/motore/torneo.mjs [secondi] [stili.json] [somma.json]
// Senza stili usa i livelli di domain.ts. Si ferma da solo allo scadere del tempo; con
// il terzo argomento i risultati si sommano a quelli dei giri precedenti.
// Le ricerche hanno limiti di profondità e nodi, non di tempo: il carico del computer
// non cambia il risultato. PROCESSI=n sceglie quante partite giocare insieme.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { LEVELS } from "../../src/lib/chess/domain.ts";
import { chooseMove } from "../../src/lib/chess/strength.ts";
import { Uci } from "./uci.mjs";

const deadline = Date.now() + Number(process.argv[2] ?? 55) * 1000;
const SUM = process.argv[4];
const levels = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], "utf8")) : LEVELS;
const ANCHORS = [1320, 1500, 1700, 1900, 2100, 2400, 2700].map((elo) => ({
  name: `SF${elo}`,
  elo,
}));
const players = [...levels, ...ANCHORS];

// Ogni livello contro i vicini e contro le due o tre ancore più vicine al suo valore dichiarato.
const pairs = [];
levels.forEach((l, i) => {
  if (levels[i + 1]) pairs.push([l, levels[i + 1]]);
  const near = [...ANCHORS].sort((a, b) => Math.abs(a.elo - l.rating) - Math.abs(b.elo - l.rating));
  for (const a of near.slice(0, 2)) if (Math.abs(a.elo - l.rating) < 550) pairs.push([l, a]);
});

const STARTS = [
  "e4 e5",
  "e4 c5",
  "e4 e6",
  "e4 c6",
  "d4 d5",
  "d4 Nf6",
  "c4 e5",
  "Nf3 d5",
  "e4 d5",
  "d4 f5",
  "e4 e5 Nf3 Nc6",
  "d4 d5 c4 e6",
  "e4 c5 Nf3 d6",
  "d4 Nf6 c4 g6",
  "e4 g6 d4 Bg7",
  "e4 Nf6",
];

async function think(eng, player, fen) {
  if (player.elo) {
    await eng.options({ MultiPV: 1, UCI_LimitStrength: true, UCI_Elo: player.elo });
    return (await eng.go(fen, "nodes 6000")).best;
  }
  await eng.options({ MultiPV: player.multipv, UCI_LimitStrength: false });
  const r = await eng.go(fen, `depth ${player.depth} nodes 60000`);
  return chooseMove(r.lines, player)?.uci ?? r.best;
}

async function play(e1, e2, white, black, start) {
  const chess = new Chess();
  for (const s of start.split(" ")) chess.move(s);
  await e1.newGame();
  await e2.newGame();
  let plies = 0;
  while (!chess.isGameOver() && plies < 200) {
    if (Date.now() > deadline) return null;
    plies += 1;
    const w = chess.turn() === "w";
    const uci = await think(w ? e1 : e2, w ? white : black, chess.fen());
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  if (chess.isCheckmate()) return chess.turn() === "w" ? 0 : 1;
  if (chess.isDraw()) return 0.5;
  const r = await e1
    .options({ UCI_LimitStrength: false, MultiPV: 1 })
    .then(() => e1.go(chess.fen(), "depth 12"));
  const s =
    (r.lines[0]?.mate ? Math.sign(r.lines[0].mate) * 1000 : (r.lines[0]?.cp ?? 0)) *
    (chess.turn() === "w" ? 1 : -1);
  return s > 250 ? 1 : s < -250 ? 0 : 0.5;
}

const score = new Map(SUM && existsSync(SUM) ? JSON.parse(readFileSync(SUM, "utf8")) : []);
let turn = Math.floor(Math.random() * pairs.length * STARTS.length);
function nextJob() {
  turn += 1;
  const [a, b] = pairs[turn % pairs.length];
  const start = STARTS[Math.floor(Math.random() * STARTS.length)];
  return { a, b, aWhite: Math.floor(turn / pairs.length) % 2 === 0, start };
}
async function worker() {
  const e1 = new Uci();
  const e2 = new Uci();
  await e1.init({ Hash: 16 });
  await e2.init({ Hash: 16 });
  while (Date.now() < deadline) {
    const j = nextJob();
    const w = j.aWhite
      ? await play(e1, e2, j.a, j.b, j.start)
      : await play(e1, e2, j.b, j.a, j.start);
    if (w == null) break;
    const r = j.aWhite ? w : 1 - w;
    const k = `${j.a.name}|${j.b.name}`;
    const s = score.get(k) ?? { s: 0, n: 0 };
    s.s += r;
    s.n += 1;
    score.set(k, s);
  }
  e1.quit();
  e2.quit();
}
await Promise.all(Array.from({ length: Number(process.env.PROCESSI ?? 8) }, worker));

if (SUM) writeFileSync(SUM, JSON.stringify([...score]));

// Elo per massima verosimiglianza, con le ancore ferme al loro valore.
const elo = new Map(players.map((p) => [p.name, p.elo ?? p.rating]));
for (let it = 0; it < 4000; it += 1) {
  for (const l of levels) {
    let g = 0;
    for (const [k, v] of score) {
      const [a, b] = k.split("|");
      if (a !== l.name && b !== l.name) continue;
      const other = elo.get(a === l.name ? b : a);
      const got = a === l.name ? v.s : v.n - v.s;
      // mezzo punto a testa «virtuale»: evita l'infinito quando un incontro finisce a zero
      g += got + 0.5 - (v.n + 1) / (1 + 10 ** ((other - elo.get(l.name)) / 400));
    }
    elo.set(l.name, elo.get(l.name) + g * 2);
  }
}
for (const [k, v] of score) console.log(k.padEnd(34), `${v.s}/${v.n}`);
console.log("");
for (const l of levels)
  console.log(l.name.padEnd(16), "dichiarato", l.rating, " misurato", Math.round(elo.get(l.name)));
process.exit(0);
