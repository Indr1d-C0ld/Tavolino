import assert from "node:assert/strict";
import { test } from "node:test";
import { flagResult, remaining, type ClockState } from "./clock.ts";
import { validDate } from "./domain.ts";

const WHITE = "4k3/8/8/8/8/8/8/4K2R w K - 0 1";
const g = (o: Partial<ClockState> = {}): ClockState => ({
  mode: "table",
  status: "playing",
  fen: WHITE,
  initialMs: 60_000,
  whiteMs: 40_000,
  blackMs: 50_000,
  clockAt: 1_000_000,
  serverNow: 1_003_000,
  ...o,
});

test("orologio del server: contano la sua ora e il tempo passato qui, non l'ora del dispositivo", () => {
  assert.deepEqual(remaining(g(), 2_000, 99_999), { w: 35_000, b: 50_000 });
});

test("orologio non ancora partito, partita finita, partita senza orologio", () => {
  assert.deepEqual(remaining(g({ clockAt: null }), 5_000, 5_000), { w: 40_000, b: 50_000 });
  assert.deepEqual(remaining(g({ status: "finished" }), 5_000, 5_000), { w: 40_000, b: 50_000 });
  const senza = g({ initialMs: null, whiteMs: null, blackMs: null });
  assert.deepEqual(remaining(senza, 5_000, 5_000), { w: null, b: null });
});

test("motore e ospite: conta il tempo passato sul dispositivo", () => {
  assert.deepEqual(remaining(g({ mode: "engine" }), 99_999, 4_000), { w: 36_000, b: 50_000 });
});

test("tempo scaduto: vince l'altro, ma con il solo re è patta", () => {
  assert.equal(flagResult(WHITE, "b").result, "1-0");
  assert.equal(flagResult(WHITE, "w").result, "1/2-1/2");
  assert.equal(flagResult("4k2r/8/8/8/8/8/8/4K2R w - - 0 1", "w").result, "0-1");
});

test("le date inventate non sono date", () => {
  assert.equal(validDate("2026-12-29"), true);
  for (const no of ["2026-99-99", "2026-02-30", "29/12/2026", ""])
    assert.equal(validDate(no), false);
});
