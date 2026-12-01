import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accuracyFromDrops,
  moveAccuracy,
  plyNote,
  summarizeAnalysis,
  tagOf,
  terminalEval,
  whiteWinPercent,
  type PlyNote,
} from "./domain.ts";

// La «partita dell'Opera», Morphy 1858: posizione dopo 17. Rd8#.
const OPERA_FINALE = "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17";

const cp = (v: number) => ({ cp: v, mate: null });
const mate = (n: number) => ({ cp: null, mate: n });

test("probabilità di vittoria: pari, vantaggi e matti", () => {
  assert.equal(whiteWinPercent(cp(0)), 50);
  assert.ok(whiteWinPercent(cp(300))! > 70 && whiteWinPercent(cp(300))! < 80);
  assert.ok(whiteWinPercent(cp(-300))! < 30);
  assert.equal(whiteWinPercent(mate(3)), 100);
  assert.equal(whiteWinPercent(mate(-2)), 0);
  assert.equal(whiteWinPercent(null), null);
  // oltre ±1000 la curva non sale più: un pezzo in più a +15 non conta
  assert.equal(whiteWinPercent(cp(1500)), whiteWinPercent(cp(1000)));
});

test("posizioni finali senza motore: matto, stallo, partita aperta", () => {
  assert.deepEqual(terminalEval(OPERA_FINALE), { cp: null, mate: 1 }); // ha mattato il Bianco
  assert.deepEqual(terminalEval("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), { cp: 0, mate: null }); // stallo
  assert.equal(terminalEval("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), null);
});

test("la mossa che dà matto è la migliore, non una svista", () => {
  // Prima: il Bianco matta in uno. Dopo: matto sulla scacchiera.
  const n = plyNote("Rd8#", "w", mate(1), terminalEval(OPERA_FINALE), false);
  assert.equal(n.drop, 0);
  assert.equal(tagOf(n.loss, n.best, n.drop), "best");
});

test("un sacrificio che porta al matto non viene punito", () => {
  // 15. Bxd7+: da +6 a matto in tre per il Bianco
  const n = plyNote("Bxd7+", "w", cp(600), mate(3), false);
  assert.equal(n.drop, 0);
  assert.equal(tagOf(n.loss, n.best, n.drop), "best");
});

test("la mossa consigliata dal motore non perde niente, anche se la valutazione balla", () => {
  // 15. Bxd7+ era la mossa del motore; la posizione dopo è stata valutata meno a fondo
  const n = plyNote("Bxd7+", "w", cp(1192), cp(377), true);
  assert.equal(n.drop, 0);
  assert.equal(n.loss, 0);
  assert.equal(n.cp, 1000);
  // e se la valutazione dopo è migliore, resta quella
  const meglio = plyNote("Qb8+", "w", cp(900), mate(1), true);
  assert.equal(meglio.cp, 1000);
});

test("in una posizione vinta, cedere qualcosa non è un errore; in una pari sì", () => {
  const vinta = plyNote("Qb3", "w", cp(1200), cp(800), false); // da +12 a +8: vinta resta
  assert.ok(
    ["best", "good"].includes(tagOf(vinta.loss, vinta.best, vinta.drop)),
    `vinta: ${vinta.drop}`,
  );
  const pari = plyNote("Nc3", "w", cp(30), cp(-270), false);
  assert.ok(
    ["mistake", "blunder"].includes(tagOf(pari.loss, pari.best, pari.drop)),
    `pari: ${pari.drop}`,
  );
});

test("il Nero che peggiora la sua posizione perde punti, non il Bianco", () => {
  const n = plyNote("b5", "b", cp(20), cp(250), false);
  assert.ok(n.drop! > 15, `drop ${n.drop}`);
  const bene = plyNote("dxe5", "b", cp(250), cp(40), false);
  assert.equal(bene.drop, 0);
});

test("precisione: partita pulita alta, una svista non azzera tutto", () => {
  assert.ok(moveAccuracy(0) >= 99.9);
  assert.ok(moveAccuracy(30) < 30);
  assert.equal(accuracyFromDrops([]), null);
  assert.ok(accuracyFromDrops(Array(30).fill(0))! >= 99);
  const unaSvista = accuracyFromDrops([...Array(29).fill(1), 60])!;
  assert.ok(unaSvista > 70 && unaSvista < 99, `una svista: ${unaSvista}`);
  const disastro = accuracyFromDrops(Array(20).fill(25))!;
  assert.ok(disastro < 40, `disastro: ${disastro}`);
});

test("riepilogo: lati giusti anche quando muove per primo il Nero", () => {
  const plies: PlyNote[] = [
    { san: "e5", loss: 400, best: false, cp: 0, drop: 40 }, // Nero: svista
    { san: "Nf3", loss: 0, best: true, cp: 0, drop: 0 }, // Bianco
  ];
  const daNero = summarizeAnalysis(plies, "b");
  assert.equal(daNero.blundersBlack, 1);
  assert.equal(daNero.blundersWhite, 0);
  const daBianco = summarizeAnalysis(plies, "w");
  assert.equal(daBianco.blundersWhite, 1);
});

test("analisi vecchie senza calo: etichette in centipedoni, precisione assente", () => {
  const vecchie: PlyNote[] = [
    { san: "e4", loss: 5, best: false, cp: 20 },
    { san: "e5", loss: 250, best: false, cp: 300 },
  ];
  const s = summarizeAnalysis(vecchie);
  assert.equal(s.accuracyWhite, null);
  assert.equal(s.blundersBlack, 1);
  assert.equal(tagOf(250, false), "blunder");
});
