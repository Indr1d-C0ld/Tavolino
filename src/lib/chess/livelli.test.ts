import assert from "node:assert/strict";
import { test } from "node:test";
import { LEVELS, detectOpening, itSan } from "./domain.ts";
import { chooseMove, type Candidate } from "./strength.ts";

const c = (uci: string, cp: number | null, mate: number | null = null): Candidate => ({
  uci,
  cp,
  mate,
});

test("nessun livello supera mai la sua perdita massima", () => {
  const lines = [c("a", 40), c("b", 10), c("d", -90), c("e", -200), c("f", -450), c("g", -900)];
  for (const l of LEVELS)
    for (let i = 0; i < 2000; i += 1) {
      const m = chooseMove(lines, l)!;
      assert.ok(40 - m.cp! <= l.maxLoss, `${l.name} ha giocato ${m.uci}`);
    }
});

test("dal Circolo in su un cavallo non si regala", () => {
  for (const l of LEVELS.filter((x) => x.level >= 3)) assert.ok(l.maxLoss < 300);
});

test("il matto in una si gioca sempre, e se si può non lo si concede", () => {
  for (const l of LEVELS) {
    for (let i = 0; i < 300; i += 1) {
      assert.equal(chooseMove([c("x", 900), c("m", null, 1)], l)!.uci, "m");
      assert.equal(chooseMove([c("ok", -300), c("no", null, -1)], l)!.uci, "ok");
    }
  }
});

test("i livelli sono in ordine di forza", () => {
  for (let i = 1; i < LEVELS.length; i += 1) {
    assert.ok(LEVELS[i].rating > LEVELS[i - 1].rating);
    assert.ok(LEVELS[i].temp < LEVELS[i - 1].temp);
    assert.ok(LEVELS[i].maxLoss < LEVELS[i - 1].maxLoss);
  }
});

test("aperture: si riconoscono anche con un altro ordine di mosse", () => {
  assert.equal(detectOpening("e4 e5 Nf3 Nc6 Bb5".split(" ")), "Spagnola");
  const direct = detectOpening("d4 d5 c4 e6 Nc3 Nf6".split(" "));
  assert.equal(detectOpening("c4 e6 Nc3 d5 d4 Nf6".split(" ")), direct);
  assert.match(detectOpening("d4 d5 Bf4 Nf6 e3 c5 c3 Nc6".split(" "))!, /Londra/);
  assert.equal(detectOpening(["a3"]), null);
});

test("notazione italiana, arrocco e promozioni comprese", () => {
  assert.deepEqual(["Nf3", "Bxc6+", "R1e2", "Qh5#", "Kd2", "O-O-O", "exd8=Q+", "e4"].map(itSan), [
    "Cf3",
    "Axc6+",
    "T1e2",
    "Dh5#",
    "Rd2",
    "O-O-O",
    "exd8=D+",
    "e4",
  ]);
});
