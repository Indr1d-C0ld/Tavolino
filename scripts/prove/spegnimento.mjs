/**
 * Prova dello spegnimento, con dati finti in una cartella temporanea:
 *
 *   npm run build && node scripts/prove/spegnimento.mjs
 *
 * Accende l'app compilata, la uccide con SIGKILL mentre il database è aperto, la riaccende e
 * controlla che al SIGTERM esca da sola, con codice 0 e in fretta, senza perdere una riga.
 * È il caso che bloccava il servizio: dopo un recupero dal WAL, Postgres lascia armato un
 * timer che teneva vivo Node finché systemd non lo uccideva. Non tocca né `.data/` né il server.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { connect, createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const radice = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const server = join(radice, ".output/server/index.mjs");
if (!existsSync(server)) {
  console.error("Manca .output: prima `npm run build`.");
  process.exit(1);
}

/** Quanto può durare uno spegnimento normale, in millisecondi. */
const IN_FRETTA = 4_000;
/** Con un visitatore che non molla la connessione: srvx lo aspetta 5 secondi, poi chiude. */
const CON_CALMA = 9_000;
/** Come TimeoutStopSec in deploy/tavolino.service: oltre, systemd uccide il processo. */
const SYSTEMD = 20_000;

const casa = await mkdtemp(join(tmpdir(), "tavolino-spegnimento-"));
const dati = join(casa, "pglite");
const porta = await new Promise((ok) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});
const sito = `http://127.0.0.1:${porta}/tavolino/`;
const password = { anna: randomBytes(9).toString("hex"), luca: randomBytes(9).toString("hex") };
await writeFile(
  join(casa, "account.json"),
  JSON.stringify([
    { utente: "Anna", password: password.anna, ruolo: "admin" },
    { utente: "Luca", password: password.luca },
  ]),
);
const ambiente = {
  PATH: process.env.PATH,
  HOME: casa,
  NODE_ENV: "production",
  HOST: "127.0.0.1",
  PORT: String(porta),
  BETTER_AUTH_URL: new URL(sito).origin,
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  PGLITE_DIR: dati,
  TAVOLINO_ACCOUNT_FILE: join(casa, "account.json"),
};

const attesa = (ms) => new Promise((r) => setTimeout(r, ms));
let app;
let registro = "";

/** Accende l'app e aspetta che ascolti; il database si apre alla prima richiesta. */
async function accendi() {
  registro = "";
  const figlio = spawn(process.execPath, [server], { cwd: casa, env: ambiente });
  figlio.uscita = new Promise((ok) => figlio.once("exit", (code, signal) => ok({ code, signal })));
  for (const flusso of [figlio.stdout, figlio.stderr])
    flusso.setEncoding("utf8").on("data", (t) => (registro += t));
  app = figlio;
  for (let i = 0; i < 300 && !registro.includes("Listening"); i += 1) {
    assert.equal(figlio.exitCode, null, "l'app si accende");
    await attesa(50);
  }
}

const stato = async () => {
  const r = await fetch(`${sito}api/stato`);
  assert.equal(r.status, 200, "il tavolo risponde");
  return r.json();
};

/** Spegne come systemd: SIGTERM, e SIGKILL se dopo 20 secondi il processo è ancora lì. */
async function spegni(limite, segnali = 1) {
  const inizio = Date.now();
  const boia = setTimeout(() => app.kill("SIGKILL"), SYSTEMD);
  for (let i = 0; i < segnali; i += 1) {
    app.kill("SIGTERM");
    await attesa(20);
  }
  const uscita = await app.uscita;
  clearTimeout(boia);
  const ms = Date.now() - inizio;
  assert.deepEqual(uscita, { code: 0, signal: null }, `esce da solo con codice 0 (dopo ${ms} ms)`);
  assert.ok(ms < limite, `esce in meno di ${limite} ms, non in ${ms}`);
  console.log(`   uscito da solo in ${ms} ms`);
}

/** Lo stato scritto in pg_control: 1 = chiuso bene, 6 = era aperto quando il processo è morto. */
const chiusoBene = async () =>
  (await readFile(join(dati, "global/pg_control"))).readUInt32LE(16) === 1;

/** Impronta di ogni tabella, letta da una copia: aprire l'originale lo rimetterebbe a posto. */
async function impronta() {
  const copia = join(casa, "copia");
  await cp(dati, copia, { recursive: true });
  const pg = new PGlite(copia);
  const { rows } = await pg.query(
    `select table_name as t, format('select count(*)::int as n,
       md5(string_agg(md5(x::text), $$,$$ order by md5(x::text))) as h from public.%I x', table_name) as q
     from information_schema.tables where table_schema = 'public' order by 1`,
  );
  const tutto = {};
  for (const { t, q } of rows) tutto[t] = (await pg.query(q)).rows[0];
  await pg.close();
  await rm(copia, { recursive: true });
  return tutto;
}

async function entra(chi) {
  const r = await fetch(`${sito}api/auth/sign-in/username`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: new URL(sito).origin },
    body: JSON.stringify({ username: chi, password: password[chi] }),
  });
  assert.equal(r.status, 200, `${chi} entra con la sua password`);
  return r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !c.includes("session_data"))
    .join("; ");
}

async function prova() {
  console.log("1. Un tavolo nuovo, spento prima e dopo aver aperto il database");
  await accendi();
  await spegni(IN_FRETTA);
  await accendi();
  for (let i = 0; i < 100 && (await stato()).giocatori.account < 2; i += 1) await attesa(200);
  await spegni(IN_FRETTA);
  assert.ok(await chiusoBene(), "il database è stato chiuso");

  console.log("2. Dati finti, poi SIGKILL a database aperto");
  const pg = new PGlite(dati);
  await pg.exec(`
    insert into profiles (user_id, display_name) select id, name from "user" on conflict do nothing;
    insert into games (owner_id, white_user_id, white_name, black_name, mode, status, result, initial_fen, fen, moves, pgn, finished_at)
      select u.id, u.id, u.name, 'Stockfish', 'engine', 'finished', '1-0', 'inizio', 'fine',
        to_jsonb(array(select md5((i * m)::text) from generate_series(1, 40) m)), md5(i::text), now()
      from "user" u, generate_series(1, 200) i;
  `);
  await pg.close();
  await accendi();
  // Scritture dell'ultimo momento, che sul disco stanno solo nel WAL.
  const biscotti = [await entra("anna"), await entra("luca")];
  app.kill("SIGKILL");
  await app.uscita;
  assert.equal(await chiusoBene(), false, "il database è rimasto sporco");
  const prima = await impronta();
  assert.equal(prima.games.n, 400);
  assert.equal(prima.session.n, 2, "i due accessi sono nel WAL");

  console.log("3. Si riaccende, recupera, e al SIGTERM finisce la richiesta in corso ed esce");
  await accendi();
  await stato();
  const copia = fetch(`${sito}api/copia`, { method: "POST" });
  await attesa(150);
  const [risposta] = await Promise.all([copia, spegni(IN_FRETTA)]);
  assert.equal(risposta.status, 200, "la copia chiesta prima del SIGTERM arriva in fondo");
  assert.ok(await chiusoBene(), "il database è stato chiuso");
  assert.deepEqual(await impronta(), prima, "ogni riga di ogni tabella è al suo posto");

  console.log("4. Al riavvio seguente i dati ci sono, e un secondo SIGTERM non fa danni");
  await accendi();
  for (const [i, chi] of ["anna", "luca"].entries()) {
    const r = await fetch(`${sito}api/auth/get-session`, { headers: { cookie: biscotti[i] } });
    assert.equal((await r.json())?.user?.username, chi, "chi era dentro resta dentro");
  }
  await spegni(IN_FRETTA, 3);
  assert.ok(await chiusoBene());

  console.log("5. Database sporco e un visitatore che non molla la connessione");
  await accendi();
  await stato();
  app.kill("SIGKILL");
  await app.uscita;
  await accendi();
  await stato();
  const appeso = connect(porta, "127.0.0.1").on("error", () => {});
  appeso.write(
    "POST /tavolino/api/auth/sign-in/username HTTP/1.1\r\nHost: x\r\nContent-Length: 99\r\n\r\n{",
  );
  await attesa(200);
  await spegni(CON_CALMA);
  appeso.destroy();
  assert.ok(await chiusoBene());

  console.log("6. SIGTERM mentre il database si sta ancora aprendo");
  await accendi();
  await stato();
  app.kill("SIGKILL");
  await app.uscita;
  await accendi();
  const presto = fetch(`${sito}api/stato`).catch(() => null);
  await attesa(100);
  await Promise.all([presto, spegni(IN_FRETTA)]);
  assert.ok(await chiusoBene());
  assert.equal((await impronta()).games.n, 400);
}

try {
  await prova();
  console.log("\nLo spegnimento funziona.");
} catch (err) {
  console.error("\n!! Prova fallita:", err);
  console.error(registro);
  process.exitCode = 1;
} finally {
  if (app?.exitCode === null && app.signalCode === null) app.kill("SIGKILL");
  await app?.uscita;
  await rm(casa, { recursive: true, force: true });
}
