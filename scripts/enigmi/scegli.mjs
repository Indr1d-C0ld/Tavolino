// Dai grezzi di `genera.mjs` alla raccolta del sito: toglie i doppioni, ricontrolla ogni
// soluzione, riconosce i temi, stima la difficoltà.
// Uso: node --experimental-strip-types scripts/enigmi/scegli.mjs grezzi.jsonl
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { checkSolution } from "../../src/lib/chess/puzzles.ts";

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const MAX = { matto1: 160, matto2: 420, matto3: 320, matto4: 160, vince: 700, salva: 260 };

const material = (chess, side) =>
  chess
    .board()
    .flat()
    .reduce((a, p) => a + (p && p.type !== "k" ? (p.color === side ? 1 : -1) * VAL[p.type] : 0), 0);

function describe(raw) {
  const chess = new Chess(raw.fen);
  const me = chess.turn();
  const foe = me === "w" ? "b" : "w";
  const start = material(chess, me);
  const themes = new Set(raw.kind === "matto" ? [`matto${raw.n}`] : [raw.kind]);
  const men = chess.board().flat().filter(Boolean);
  const pieces = men.filter((p) => p.type !== "p" && p.type !== "k");
  if (pieces.length <= 4 && men.length <= 14) themes.add("finale");
  let rating =
    raw.kind === "matto" ? [0, 700, 1150, 1550, 1900][raw.n] : raw.kind === "salva" ? 1450 : 1150;
  let low = start;
  raw.line.forEach((uci, i) => {
    const mine = i % 2 === 0;
    const legal = mine ? chess.moves().length : 0;
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (!mine) {
      low = Math.min(low, material(chess, me));
      return;
    }
    if (m.promotion) themes.add("promozione");
    const quiet = !m.captured && !m.promotion && !chess.isCheck();
    if (quiet && i < raw.line.length - 1) themes.add("quieta");
    if (i === 0) {
      if (quiet) rating += 180;
      if (legal > 38) rating += 60;
      if (legal < 8) rating -= 120;
      if (m.captured && VAL[m.captured] > VAL[m.piece] && raw.kind === "vince") rating -= 150;
      if (raw.last?.slice(2, 4) === m.to) rating -= 100;
      if (m.piece === "p" || m.piece === "k") rating += 40;
    }
    if (chess.isCheck()) {
      const king = chess
        .board()
        .flat()
        .find((p) => p?.type === "k" && p.color === foe).square;
      const by = chess.attackers(king, me);
      if (by.length && !by.includes(m.to) && !m.isKingsideCastle() && !m.isQueensideCastle())
        themes.add("scoperta");
    }
    const hits = chess
      .board()
      .flat()
      .filter((p) => p && p.color === foe && chess.attackers(p.square, me).includes(m.to));
    const worth = hits.filter(
      (p) =>
        p.type === "k" ||
        VAL[p.type] > VAL[m.piece] ||
        (p.type !== "p" && !chess.isAttacked(p.square, foe)),
    );
    if (
      worth.length >= 2 &&
      !chess.isCheckmate() &&
      raw.kind === "vince" &&
      !chess.isAttacked(m.to, foe)
    )
      themes.add("forchetta");
    if (chess.isCheckmate()) {
      const king = chess
        .board()
        .flat()
        .find((p) => p?.type === "k" && p.color === foe).square;
      const back = king[1] === (foe === "w" ? "1" : "8");
      if (back && (m.piece === "r" || m.piece === "q" || m.promotion) && m.to[1] === king[1])
        themes.add("traversa");
      if (m.piece === "n") {
        const around = [];
        for (const df of [-1, 0, 1])
          for (const dr of [-1, 0, 1]) {
            const f = king.charCodeAt(0) + df,
              r = Number(king[1]) + dr;
            if ((df || dr) && f >= 97 && f <= 104 && r >= 1 && r <= 8)
              around.push(String.fromCharCode(f) + r);
          }
        if (around.every((s) => chess.get(s)?.color === foe)) themes.add("affogato");
      }
    }
  });
  // Sacrificio: a metà soluzione si sta sotto di almeno due punti rispetto alla partenza.
  if (start - low >= 2 && raw.kind !== "salva") {
    themes.add("sacrificio");
    rating += 90;
  }
  if (raw.kind === "vince") rating += 170 * ((raw.line.length - 1) / 2);
  return {
    themes: [...themes],
    rating: Math.max(500, Math.min(2300, Math.round(rating / 10) * 10)),
  };
}

const seen = new Set();
const pool = { matto1: [], matto2: [], matto3: [], matto4: [], vince: [], salva: [] };
let bad = 0;
for (const row of readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean)) {
  const raw = JSON.parse(row);
  const key = raw.fen.split(" ").slice(0, 2).join(" ");
  if (seen.has(key)) continue;
  seen.add(key);
  const p = {
    id: createHash("sha1").update(key).digest("hex").slice(0, 8),
    fen: raw.fen,
    line: raw.line,
    kind: raw.kind,
    n: raw.n ?? null,
  };
  const mine = raw.line.filter((_, i) => i % 2 === 0);
  const end = new Chess(raw.fen);
  try {
    for (const u of raw.line) end.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (!checkSolution({ ...p, themes: [], rating: 0 }, mine)) throw new Error("soluzione");
    if (raw.kind === "matto" && (!end.isCheckmate() || mine.length !== raw.n))
      throw new Error("matto");
  } catch {
    bad += 1;
    continue;
  }
  // Una sola presa ovvia del pezzo appena mosso non è un enigma.
  const first = new Chess(raw.fen).move({
    from: raw.line[0].slice(0, 2),
    to: raw.line[0].slice(2, 4),
    promotion: raw.line[0][4],
  });
  if (
    raw.kind === "vince" &&
    raw.line.length === 1 &&
    first.captured &&
    raw.last?.slice(2, 4) === first.to
  )
    continue;
  pool[raw.kind === "matto" ? `matto${raw.n}` : raw.kind].push({ ...p, ...describe(raw) });
}
const out = [];
for (const [k, list] of Object.entries(pool)) {
  console.log(k.padEnd(8), list.length, "→", Math.min(list.length, MAX[k]));
  out.push(...list.slice(0, MAX[k]));
}
out.sort((a, b) => a.rating - b.rating);
const count = {};
for (const p of out) for (const t of p.themes) count[t] = (count[t] ?? 0) + 1;
console.log(count, `scartati ${bad}, totale ${out.length}`);
writeFileSync(
  new URL("../../src/lib/server/enigmi.json", import.meta.url),
  `[\n${out.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`,
);
