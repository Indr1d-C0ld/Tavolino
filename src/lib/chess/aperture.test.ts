import assert from "node:assert/strict";
import { test } from "node:test";
import { Chess } from "chess.js";
import { OPENING_LINES, bookMoves } from "./openings.ts";

test("repertorio: tutte le linee sono legali, complete e senza doppioni", () => {
  const ids = new Set<string>();
  const seqs = new Set<string>();
  const wrong: string[] = [];
  for (const l of OPENING_LINES) {
    if (ids.has(l.id)) wrong.push(`id doppio ${l.id}`);
    ids.add(l.id);
    const seq = l.moves.join(" ");
    if (seqs.has(seq)) wrong.push(`linea doppia ${l.id}`);
    seqs.add(seq);
    if (!/^[A-E]\d\d$/.test(l.eco) || !["w", "b"].includes(l.side) || ![1, 2, 3].includes(l.level))
      wrong.push(`campi ${l.id}`);
    if (!l.idea || l.idea.includes("|")) wrong.push(`idea ${l.id}`);
    const chess = new Chess();
    for (const [i, san] of l.moves.entries()) {
      try {
        const m = chess.move(san);
        if (m.san !== san) wrong.push(`${l.id}: ${san} si scrive ${m.san}`);
      } catch {
        wrong.push(`${l.id}: mossa ${i + 1} ${san} illegale`);
        break;
      }
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(OPENING_LINES.length >= 150, `solo ${OPENING_LINES.length} linee`);
});

test("libro: dalla posizione iniziale ci sono e4 e d4", () => {
  const m = bookMoves([]);
  assert.ok(m.has("e4") && m.has("d4"));
  assert.ok(bookMoves(["e4", "e5", "Nf3", "Nc6"]).has("Bb5"));
  assert.equal(bookMoves(["a3"]).size, 0);
});
