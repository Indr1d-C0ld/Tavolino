import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { banco } from "./banco.mjs";

const oggi = { playedOn: "2026-12-29", hour: 21 };
const base = {
  mode: "table",
  color: "white",
  rated: true,
  initialMs: null,
  incrementMs: 0,
  level: 3,
  guest: "",
  fen: "",
};
let b;
let anna;
let luca;
let n = 0;
/** Due account nuovi per ogni prova: i punteggi di una non toccano l'altra. */
async function coppia() {
  n += 1;
  const nomi = [`anna${n}`, `luca${n}`];
  return { nomi, anna: await b.account(nomi[0]), luca: await b.account(nomi[1]) };
}
const dati = (r) => {
  assert.equal(r.ok, true, r.error);
  return r.data;
};
const muovi = (chi, g, uci) =>
  b.games.pushMove(
    b.sql,
    chi,
    { gameId: g.id, uci, expected: g.moveCount, whiteMs: null, blackMs: null },
    oggi,
  );
async function gioca(chi, g, mosse) {
  let now = g;
  for (const uci of mosse.split(" ")) now = dati(await muovi(chi, now, uci));
  return now;
}

before(async () => {
  b = await banco();
  anna = await b.account("anna");
  luca = await b.account("luca");
});
after(() => b.chiudi());

test("senza la password dell'altro non si apre una partita fra due account", async () => {
  const no = await b.games.createGame(b.sql, anna, { ...base, rivalId: luca.userId });
  assert.equal(no.ok, false);
  assert.equal((await b.siedi(anna, "luca", "sbagliata")).ok, false);
  assert.equal((await b.siedi(anna, "nessuno", "boh")).error, "Credenziali non corrette.");
  assert.match((await b.siedi(anna, "anna")).error, /già seduto/);
  assert.equal(
    (await b.games.createGame(b.sql, anna, { ...base, rivalId: luca.userId })).ok,
    false,
  );
});

test("matto del barbiere sullo stesso dispositivo: punti e traguardi a tutti e due", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  const g = dati(
    await b.games.createGame(b.sql, c.anna, { ...base, color: "black", rivalId: c.luca.userId }),
  );
  assert.equal(g.whiteUserId, c.luca.userId);
  assert.equal(g.rated, true);
  const fine = await gioca(c.anna, g, "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7");
  assert.equal(fine.status, "finished");
  assert.equal(fine.result, "1-0");
  assert.deepEqual([fine.whiteDelta, fine.blackDelta], [20, -20]);
  assert.deepEqual([await b.punti(c.nomi[0]), await b.punti(c.nomi[1])], [1180, 1220]);
  for (const nome of c.nomi) {
    const t = await b.sql`select code from achievements where user_id = ${`id-${nome}`}`;
    assert.ok(
      t.some((r) => r.code === "casa"),
      `${nome} ha «Tavolo di casa»`,
    );
  }
});

test("il posto vale solo per la sessione in cui ci si è seduti, e chi si alza ferma la partita", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  let g = dati(await b.games.createGame(b.sql, c.anna, { ...base, rivalId: c.luca.userId }));
  const altrove = await b.sessione(c.nomi[0], "telefono");
  assert.match((await muovi(altrove, g, "e2e4")).error, /Manca/);
  assert.match((await muovi(c.luca, g, "e2e4")).error, /si gioca sul dispositivo/);
  g = dati(await muovi(c.anna, g, "e2e4"));
  await b.seats.standUp(b.sql, c.anna, c.luca.userId);
  assert.match((await muovi(c.anna, g, "e7e5")).error, /serve la sua password/);
  const resa = { gameId: g.id, kind: "resign", loser: "b" };
  assert.equal((await b.games.endGame(b.sql, c.anna, resa, oggi)).ok, false);
  // Chi non ha il dispositivo può sempre abbandonare, ma solo per sé.
  const altrui = await b.games.endGame(b.sql, c.luca, { ...resa, loser: "w" }, oggi);
  assert.equal(altrui.ok, false);
  const fine = dati(await b.games.endGame(b.sql, c.luca, resa, oggi));
  assert.equal(fine.result, "1-0");
});

test("chi esce libera il posto; escluso od ospite non si siede", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  assert.equal((await b.seats.listSeats(b.sql, c.anna)).length, 1);
  await b.sql`delete from session where id = ${c.anna.sessionId}`;
  assert.equal((await b.sql`select 1 from table_seats where user_id = ${c.luca.userId}`).length, 0);
  await b.account("bandito", { escluso: true });
  assert.match((await b.siedi(anna, "bandito")).error, /escluso/);
  const ospite = await b.account("ospite", { anonimo: true });
  assert.equal((await b.siedi(ospite, "luca")).ok, false);
});

test("dopo cinque password sbagliate ci si ferma, anche se arrivano insieme", async () => {
  const c = await coppia();
  const prove = await Promise.all(
    Array.from({ length: 9 }, (_, i) => b.siedi(c.anna, c.nomi[1], `prova-${i}`)),
  );
  assert.equal(prove.filter((r) => r.error === "Credenziali non corrette.").length, 5);
  assert.match((await b.siedi(c.anna, c.nomi[1])).error, /Troppi tentativi/);
});

test("in valutata non si ritira; in amichevole sì, e non muove il punteggio", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  const nuova = (rated) =>
    b.games.createGame(b.sql, c.anna, { ...base, rated, rivalId: c.luca.userId });
  const seria = await gioca(c.anna, dati(await nuova(true)), "e2e4");
  assert.equal((await b.games.undoMove(b.sql, c.anna, seria.id)).ok, false);
  const amica = await gioca(c.anna, dati(await nuova(false)), "e2e4 e7e5");
  assert.equal(dati(await b.games.undoMove(b.sql, c.anna, amica.id)).moveCount, 1);
  const patta = { gameId: amica.id, kind: "draw" };
  assert.equal(dati(await b.games.endGame(b.sql, c.anna, patta, oggi)).result, "1/2-1/2");
  assert.equal(await b.punti(c.nomi[0]), 1200);
});

test("orologio: parte con la prima mossa, lo tiene il server, e contro il solo re è patta", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  const conTempo = { ...base, initialMs: 60_000, incrementMs: 2_000, rivalId: c.luca.userId };
  let g = dati(await b.games.createGame(b.sql, c.anna, conTempo));
  assert.equal(g.clockAt, null);
  g = dati(await muovi(c.anna, g, "e2e4"));
  assert.equal(g.whiteMs, 60_000);
  assert.ok(g.clockAt > 0);
  const scaduto = { gameId: g.id, kind: "timeout", loser: "b" };
  assert.equal(dati(await b.games.endGame(b.sql, c.anna, scaduto, oggi)).status, "playing");
  await b.sql`update games set clock_at_ms = clock_at_ms - 10000 where id = ${g.id}`;
  g = dati(await muovi(c.anna, g, "e7e5"));
  assert.ok(g.blackMs <= 52_000 && g.blackMs > 51_000, String(g.blackMs));
  await b.sql`update games set clock_at_ms = clock_at_ms - 70000 where id = ${g.id}`;
  g = dati(await b.games.readGame(b.sql, c.luca, g.id, oggi));
  assert.deepEqual([g.status, g.result, g.resultReason], ["finished", "0-1", "tempo"]);

  const fen = "4k3/8/8/8/8/8/PPPP4/QK6 w - - 0 1";
  let f = dati(await b.games.createGame(b.sql, c.anna, { ...conTempo, fen }));
  assert.equal(f.rated, false);
  f = await gioca(c.anna, f, "d2d4 e8e7");
  await b.sql`update games set clock_at_ms = clock_at_ms - 70000 where id = ${f.id}`;
  assert.equal(dati(await b.games.readGame(b.sql, c.anna, f.id, oggi)).result, "1/2-1/2");
});

test("contro il motore il tempo scaduto si dichiara solo se è scaduto davvero", async () => {
  const contro = { ...base, mode: "engine", level: 8 };
  const senza = dati(await b.games.createGame(b.sql, anna, contro));
  const vinta = { kind: "timeout", loser: "b" };
  const prova = (g, loser) => b.games.endGame(b.sql, anna, { ...vinta, gameId: g.id, loser }, oggi);
  assert.match((await prova(senza, "b")).error, /senza orologio/);
  const con = dati(await b.games.createGame(b.sql, anna, { ...contro, initialMs: 60_000 }));
  assert.match((await prova(con, "w")).error, /non è ancora scaduto/);
  assert.match((await prova(con, "b")).error, /non è ancora scaduto/);
  await b.sql`update games set clock_at_ms = clock_at_ms - 61000 where id = ${con.id}`;
  assert.equal(dati(await prova(con, "w")).result, "0-1");
});

test("chiusure ripetute: i punti si assegnano una volta sola", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  const g = dati(await b.games.createGame(b.sql, c.anna, { ...base, rivalId: c.luca.userId }));
  const resa = { gameId: g.id, kind: "resign", loser: "b" };
  await Promise.all(
    [c.anna, c.luca, c.anna, c.luca].map((chi) => b.games.endGame(b.sql, chi, resa, oggi)),
  );
  const righe = await b.sql`select 1 from rating_points where game_id = ${g.id}`;
  assert.equal(righe.length, 2);
  assert.equal(await b.punti(c.nomi[0]), 1220);
});

test("eliminare una partita fra due account la toglie solo dal proprio archivio", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  const g = dati(await b.games.createGame(b.sql, c.anna, { ...base, rivalId: c.luca.userId }));
  assert.equal((await b.games.deleteGame(b.sql, c.anna, g.id)).ok, false, "in corso no");
  await b.games.endGame(b.sql, c.anna, { gameId: g.id, kind: "resign", loser: "w" }, oggi);
  dati(await b.games.deleteGame(b.sql, c.anna, g.id));
  assert.equal((await b.sql`select 1 from games where id = ${g.id}`).length, 1);
  const nascosta = await b.sql`select user_id from hidden_games where game_id = ${g.id}`;
  assert.deepEqual(
    nascosta.map((r) => r.user_id),
    [c.anna.userId],
  );
});

test("un account eliminato non rinasce in classifica quando la partita finisce", async () => {
  const c = await coppia();
  dati(await b.siedi(c.anna, c.nomi[1]));
  const g = dati(await b.games.createGame(b.sql, c.anna, { ...base, rivalId: c.luca.userId }));
  await b.sql`delete from "user" where id = ${c.luca.userId}`;
  await b.sql`delete from profiles where user_id = ${c.luca.userId}`;
  dati(await b.games.endGame(b.sql, c.anna, { gameId: g.id, kind: "resign", loser: "w" }, oggi));
  assert.equal(await b.punti(c.nomi[1]), undefined);
});

test("ingressi storti: rifiutati con un messaggio, non con un errore del database", async () => {
  const nuova = (o) => b.games.createGame(b.sql, anna, { ...base, mode: "local", ...o });
  assert.equal((await nuova({ initialMs: NaN })).error, "Tempo non valido.");
  assert.equal(
    (await nuova({ initialMs: 60_000, incrementMs: NaN })).error,
    "Incremento non valido.",
  );
  assert.equal((await b.games.readGame(b.sql, anna, NaN, oggi)).ok, false);
  assert.deepEqual(b.games.stampOf({ localDate: "2026-99-99", hour: 30 }), {
    playedOn: null,
    hour: null,
  });
});
