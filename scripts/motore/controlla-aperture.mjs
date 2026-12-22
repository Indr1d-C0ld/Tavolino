// Fa valutare a Stockfish ogni posizione del repertorio e segnala le mosse che perdono
// più di 90 centipedoni e le linee che finiscono oltre ±130. I gambetti escono per forza:
// vanno letti a mano. Uso: node --experimental-strip-types scripts/motore/controlla-aperture.mjs
import { Chess } from "chess.js";
import { OPENING_LINES } from "../../src/lib/chess/openings.ts";
import { Uci } from "./uci.mjs";

const fens = new Map();
for (const l of OPENING_LINES) {
  const c = new Chess();
  fens.set(c.fen(), null);
  for (const m of l.moves) fens.set(c.move(m).after, null);
}
const todo = [...fens.keys()];
async function worker() {
  const e = new Uci();
  await e.init({ Hash: 16 });
  for (let f = todo.pop(); f; f = todo.pop()) {
    const r = await e.go(f, "nodes 90000");
    const l = r.lines[0];
    const s = l.mate != null ? Math.sign(l.mate) * 1000 : l.cp;
    fens.set(f, { cp: f.split(" ")[1] === "w" ? s : -s, best: l.uci });
  }
  e.quit();
}
await Promise.all(Array.from({ length: Number(process.env.PROCESSI ?? 8) }, worker));
for (const l of OPENING_LINES) {
  const c = new Chess();
  let prev = fens.get(c.fen());
  const notes = [];
  l.moves.forEach((san, i) => {
    const m = c.move(san);
    const now = fens.get(m.after);
    const loss = (m.color === "w" ? 1 : -1) * (prev.cp - now.cp);
    if (loss > 90)
      notes.push(
        `${Math.floor(i / 2) + 1}${m.color === "w" ? "." : "…"}${san} −${loss} (meglio ${prev.best})`,
      );
    prev = now;
  });
  if (notes.length || Math.abs(prev.cp) > 130)
    console.log(
      `${l.id} [${l.side}] finale ${prev.cp > 0 ? "+" : ""}${prev.cp}  ${notes.join("; ")}`,
    );
}
console.log(`${OPENING_LINES.length} linee, ${fens.size} posizioni`);
process.exit(0);
