/**
 * Prova generale del ripristino, con dati finti in una cartella temporanea:
 *
 *   npm run build && node scripts/prove/ripristino.mjs
 *
 * Accende l'app compilata, fa una copia come di notte, rovina il database e lo ripristina con
 * `deploy/copie.mjs`, cioè con lo stesso comando che si userebbe sul server. Alla fine
 * confronta ogni riga di ogni tabella. Di finto c'è solo `systemctl`: uno script che accende e
 * spegne l'app di prova. Non tocca né `.data/` né il server.
 */
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  open,
  readdir,
  rm,
  stat,
  symlink,
} from "node:fs/promises";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";

const esegui = promisify(execFile);
const radice = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
if (!existsSync(join(radice, ".output/server/index.mjs"))) {
  console.error("Manca .output: prima `npm run build`.");
  process.exit(1);
}

const casa = await mkdtemp(join(tmpdir(), "tavolino-ripristino-"));
const dati = join(casa, "dati/pglite");
const notturne = join(casa, "dati/copie/notturne");
const porta = await new Promise((ok) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});
const sito = `http://127.0.0.1:${porta}/tavolino/`;
const password = { anna: randomBytes(9).toString("hex"), luca: randomBytes(9).toString("hex") };

// La cartella com'è sul server: app/, dati/, tavolino.env, copie.mjs.
await mkdir(join(casa, "dati"), { mode: 0o700 });
await mkdir(join(casa, "bin"));
await symlink(join(radice, ".output"), join(casa, "app"));
await copyFile(join(radice, "deploy/copie.mjs"), join(casa, "copie.mjs"));
writeFileSync(
  join(casa, "dati/account-iniziali.json"),
  JSON.stringify([
    { utente: "Anna", password: password.anna, ruolo: "admin" },
    { utente: "Luca", password: password.luca },
  ]),
);
writeFileSync(
  join(casa, "tavolino.env"),
  `NODE_ENV=production
HOST=127.0.0.1
PORT=${porta}
BETTER_AUTH_URL=http://127.0.0.1:${porta}
BETTER_AUTH_SECRET=${randomBytes(32).toString("hex")}
PGLITE_DIR=${dati}
TAVOLINO_ACCOUNT_FILE=${join(casa, "dati/account-iniziali.json")}
`,
);
writeFileSync(
  join(casa, "bin/systemctl"),
  `#!/bin/bash
# systemctl --user start|stop tavolino, per la sola prova
cd "${casa}"
case "$2" in
  stop) # come systemd: prima con le buone, poi con SIGKILL (là dopo 20 secondi, qui dopo 5)
    [ -f pid ] || exit 0
    kill "$(cat pid)" 2>/dev/null
    for _ in $(seq 50); do kill -0 "$(cat pid)" 2>/dev/null || break; sleep 0.1; done
    kill -9 "$(cat pid)" 2>/dev/null
    rm pid ;;
  start) "${process.execPath}" --env-file=tavolino.env app/server/index.mjs >>servizio.log 2>&1 & echo $! >pid ;;
  *) exit 1 ;;
esac
`,
);
await chmod(join(casa, "bin/systemctl"), 0o755);

const ambiente = { PATH: `${join(casa, "bin")}:${process.env.PATH}`, HOME: casa };
const servizio = (azione) =>
  execFileSync("systemctl", ["--user", azione, "tavolino"], { env: ambiente, stdio: "ignore" });
const copie = async (...args) => {
  const r = await esegui(process.execPath, [join(casa, "copie.mjs"), ...args], { env: ambiente });
  process.stdout.write(r.stdout.replace(/^/gm, "   ").trimEnd() + "\n");
};
const risponde = async (secondi) => {
  for (const fine = Date.now() + secondi * 1000; Date.now() < fine;) {
    const r = await fetch(`${sito}api/stato`).catch(() => null);
    if (r?.ok) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
};
const entra = async (chi) => {
  const r = await fetch(`${sito}api/auth/sign-in/username`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: new URL(sito).origin },
    body: JSON.stringify({ username: chi, password: password[chi] }),
  });
  assert.equal(r.status, 200, `${chi} entra con la sua password`);
  const cookie = r.headers.getSetCookie();
  return cookie
    .map((c) => c.split(";")[0])
    .filter((c) => !c.includes("session_data"))
    .join("; ");
};
/** Impronta di ogni tabella, riga per riga. Il servizio dev'essere fermo. */
const impronta = async () => {
  const pg = new PGlite(dati);
  const { rows } = await pg.query(
    `select table_name as t, format('select count(*)::int as n,
       md5(string_agg(md5(x::text), $$,$$ order by md5(x::text))) as h from public.%I x', table_name) as q
     from information_schema.tables where table_schema = 'public' order by 1`,
  );
  const tutto = {};
  for (const { t, q } of rows) tutto[t] = (await pg.query(q)).rows[0];
  await pg.close();
  return tutto;
};

async function prova() {
  console.log("1. Un tavolo con dati finti");
  servizio("start");
  assert.ok(await risponde(90), "l'app si accende");
  for (let i = 0; i < 100; i += 1) {
    const { giocatori } = await (await fetch(`${sito}api/stato`)).json();
    if (giocatori.account === 2) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  servizio("stop");
  const pg = new PGlite(dati);
  await pg.exec(`
    insert into profiles (user_id, display_name) select id, name from "user" on conflict do nothing;
    insert into games (owner_id, white_user_id, white_name, black_name, mode, status, result, initial_fen, fen, moves, pgn, finished_at)
      select u.id, u.id, u.name, 'Stockfish', 'engine', 'finished', (array['1-0','0-1','1/2-1/2'])[1 + i % 3],
        'inizio', 'fine', to_jsonb(array(select md5((i * m)::text) from generate_series(1, 40 + i % 50) m)), md5(i::text), now()
      from "user" u, generate_series(1, 400) i;
    insert into rating_points (user_id, rating, delta, game_id) select owner_id, 1200 + id, 1, id from games;
    insert into puzzle_attempts (user_id, puzzle_id, ok) select u.id, 'p' || i, i % 4 > 0 from "user" u, generate_series(1, 300) i;
    insert into opening_progress (user_id, line_id, side) select u.id, 'l' || i, 'white' from "user" u, generate_series(1, 60) i;
  `);
  await pg.close();
  servizio("start");
  assert.ok(await risponde(90));
  const biscotto = await entra("anna");

  console.log("2. La copia di ogni notte, a tavolo acceso");
  const daFuori = await fetch(`${sito}api/copia`, {
    method: "POST",
    headers: { "x-forwarded-for": "203.0.113.7" },
  });
  assert.equal(daFuori.status, 404, "da fuori la copia non si può chiedere");
  await copie("crea");
  await copie("elenco");
  const [nome, ...altri] = await readdir(notturne);
  assert.deepEqual(altri, [], "una copia sola, senza resti");
  assert.equal((await stat(join(notturne, nome))).mode & 0o777, 0o600);
  assert.equal((await stat(notturne)).mode & 0o777, 0o700);
  servizio("stop");
  const prima = await impronta();
  assert.equal(prima.games.n, 800);

  console.log("3. Il disastro: file del database sovrascritti a caso");
  const base = join(dati, "base");
  const grossi = readdirSync(base, { recursive: true, withFileTypes: true }).filter((f) =>
    f.isFile(),
  );
  for (const f of grossi) {
    const h = await open(join(f.parentPath, f.name), "r+");
    await h.write(randomBytes(4096), 0, 4096, 0);
    await h.close();
  }
  servizio("start");
  assert.equal(await risponde(8), false, "il tavolo è davvero rotto");

  console.log("4. Il ripristino");
  await copie("ripristina", "ultima", "--si");
  assert.equal((await stat(dati)).mode & 0o777, 0o700);
  const sessione = await fetch(`${sito}api/auth/get-session`, { headers: { cookie: biscotto } });
  assert.equal((await sessione.json())?.user?.username, "anna", "chi era dentro resta dentro");
  servizio("stop");
  assert.deepEqual(await impronta(), prima, "ogni riga di ogni tabella è tornata");
  servizio("start");
  assert.ok(await risponde(90));
  await entra("luca");
  console.log(`   ${Object.keys(prima).length} tabelle identiche, password e sessioni valide`);

  console.log("5. Una copia di una versione più vecchia: le migrazioni che mancano si applicano");
  servizio("stop");
  const v = new PGlite(dati);
  await v.exec(
    `drop table hidden_games, table_seats; delete from _migrations where name like '0007%'`,
  );
  const vecchia = await v.dumpDataDir("gzip");
  await v.close();
  writeFileSync(join(casa, "vecchia.tar.gz"), Buffer.from(await vecchia.arrayBuffer()));
  servizio("start");
  await copie("ripristina", join(casa, "vecchia.tar.gz"), "--si");
  servizio("stop");
  const dopo = await impronta();
  assert.ok(dopo.hidden_games && dopo.table_seats, "le tabelle nuove ci sono");
  assert.deepEqual(dopo.games, prima.games);
  servizio("start");
  assert.ok(await risponde(90));

  console.log("6. Una copia che si apre ma con cui l'app non parte: si torna indietro da soli");
  const storta = join(casa, "storta");
  const s = new PGlite(storta);
  await s.exec(`create table _migrations (name text primary key, applied_at timestamptz default now());
    create table "user" (id int); create table games (id int);`);
  const tar = await s.dumpDataDir("gzip");
  await s.close();
  writeFileSync(join(casa, "storta.tar.gz"), Buffer.from(await tar.arrayBuffer()));
  await assert.rejects(copie("ripristina", join(casa, "storta.tar.gz"), "--si"), (err) => {
    assert.match(err.stderr, /il tavolo è tornato com'era/);
    return true;
  });
  await entra("anna");
  servizio("stop");
  assert.equal((await impronta()).games.n, 800);
}

try {
  await prova();
  console.log("\nIl ripristino funziona.");
} catch (err) {
  console.error("\n!! Prova fallita:", err);
  if (existsSync(join(casa, "servizio.log")))
    console.error(execFileSync("tail", ["-n", "30", join(casa, "servizio.log")]).toString());
  process.exitCode = 1;
} finally {
  servizio("stop");
  await rm(casa, { recursive: true, force: true });
}
