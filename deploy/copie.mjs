#!/usr/bin/env node
/**
 * Copie di sicurezza di Tavolino: si fanno, si controllano, si ruotano e si rimettono a posto.
 * Gira SUL SERVER, accanto a `tavolino.env` (ce lo mette deploy/pubblica.sh):
 *
 *   node copie.mjs crea                    la copia di ogni notte (timer tavolino-copia)
 *   node copie.mjs elenco                  le copie che ci sono
 *   node copie.mjs verifica   <copia>      apre la copia e conta che cosa c'è dentro
 *   node copie.mjs ripristina <copia>      ferma il tavolo, rimette i dati, riaccende
 *
 * <copia> è un nome dell'elenco, un percorso, oppure `ultima`.
 *
 * Il database lo esporta il servizio stesso, da acceso (src/lib/server/copia.ts). Una copia
 * prende il suo nome definitivo solo dopo essere stata riaperta e trovata uguale a quel che il
 * servizio ha contato; solo allora si buttano le vecchie. Se qualcosa va storto le copie buone
 * restano tutte al loro posto.
 */
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { mkdir, readFile, readdir, rename, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as aspetta } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";

const decomprimi = promisify(gunzip);
const QUI = dirname(realpathSync(fileURLToPath(import.meta.url)));
const GIORNALIERE = 7;
const SETTIMANALI = 4;
const NOME = /^tavolino-(\d{4})-(\d{2})-(\d{2})-\d{6}\.tar\.gz$/;
const IN_CORSO = /^in-corso-[0-9a-f-]+\.tar\.gz$/;

/** Dove stanno le cose: le stesse variabili del servizio, lette da `tavolino.env`. */
function luoghi() {
  const env = join(QUI, "tavolino.env");
  if (existsSync(env)) process.loadEnvFile(env);
  const dati = resolve(process.env.PGLITE_DIR?.trim() || ".data/pglite");
  const base = process.env.TAVOLINO_BASE?.trim() || "/tavolino/";
  return {
    dati,
    copie: join(dirname(dati), "copie", "notturne"),
    api: `http://127.0.0.1:${process.env.PORT?.trim() || "8140"}${base}api/`,
    servizio: process.env.TAVOLINO_SERVIZIO?.trim() || "tavolino",
  };
}

/** Il PGlite dell'app installata; dal repository, quello di node_modules. */
async function pglite() {
  for (const da of [join(QUI, "app/server/index.mjs"), join(QUI, "copie.mjs")]) {
    try {
      const file = createRequire(da).resolve("@electric-sql/pglite");
      return (await import(pathToFileURL(file).href)).PGlite;
    } catch (err) {
      if (err.code !== "MODULE_NOT_FOUND") throw err;
    }
  }
  throw new Error("Non trovo PGlite: l'app dev'essere in app/, accanto a questo file.");
}

/**
 * Apre una copia (in memoria, o nella cartella `dove`) e ne legge ogni riga di ogni tabella.
 * Restituisce quante righe ha ognuna; se la copia è rotta, tronca o non è di Tavolino, lancia.
 */
export async function apri(file, dove) {
  const PGlite = await pglite();
  let pg;
  try {
    // Decompressa qui: PGlite, davanti a un gzip rovinato, fa cadere tutto il processo.
    const tar = new File([await decomprimi(await readFile(file))], "copia.tar");
    pg = new PGlite({ dataDir: dove, loadDataDir: tar });
    await pg.waitReady;
    const { rows } = await pg.query(
      `select table_name as nome, format(
         'select count(*)::int as n, sum(length(t::text)) as letti from public.%I t', table_name) as sql
       from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`,
    );
    const tabelle = {};
    for (const { nome, sql } of rows) tabelle[nome] = (await pg.query(sql)).rows[0].n;
    if (!("_migrations" in tabelle && "user" in tabelle && "games" in tabelle))
      throw new Error("dentro non c'è un database di Tavolino");
    return tabelle;
  } catch (err) {
    throw new Error(`${basename(file)} non si apre: ${err?.message ?? err}`, { cause: err });
  } finally {
    if (pg?.ready) await pg.close();
  }
}

/** Le tabelle che non tornano fra quel che il servizio ha contato e quel che c'è nella copia. */
export function differenze(attese, trovate) {
  return [...new Set([...Object.keys(attese), ...Object.keys(trovate)])]
    .filter((t) => attese[t] !== trovate[t])
    .map((t) => `${t}: ${attese[t] ?? "manca"} nel tavolo, ${trovate[t] ?? "manca"} nella copia`);
}

/**
 * Quali copie tenere: l'ultima di ognuno degli ultimi 7 giorni, e l'ultima di ognuna delle 4
 * settimane prima di quella in corso. Si contano i giorni in cui una copia c'è, non quelli
 * passati: se le copie si fermano, le vecchie non scadono. I nomi che non sono nostri non
 * entrano nel conto e non si toccano: per tenere una copia per sempre basta rinominarla.
 */
export function daTenere(nomi, giornaliere = GIORNALIERE, settimanali = SETTIMANALI) {
  const giorni = new Map();
  const settimane = new Map();
  for (const nome of nomi.filter((n) => NOME.test(n)).sort((a, b) => (a < b ? 1 : -1))) {
    const [, a, m, g] = NOME.exec(nome).map(Number);
    const giorno = Date.UTC(a, m - 1, g) / 86_400_000;
    const settimana = Math.floor((giorno + 3) / 7); // il giorno 0, 1/1/1970, era un giovedì
    if (!giorni.has(giorno)) giorni.set(giorno, nome);
    if (!settimane.has(settimana)) settimane.set(settimana, nome);
  }
  return new Set([
    ...[...giorni.values()].slice(0, giornaliere),
    ...[...settimane.values()].slice(1, 1 + settimanali),
  ]);
}

async function ruota(copie) {
  const nomi = await readdir(copie);
  const tieni = daTenere(nomi);
  const via = nomi.filter((n) => NOME.test(n) && !tieni.has(n));
  for (const nome of via) await rm(join(copie, nome));
  // Resti di copie interrotte a metà (corrente saltata): dopo un giorno non servono a nessuno.
  for (const nome of nomi.filter((n) => IN_CORSO.test(n))) {
    const s = await stat(join(copie, nome)).catch(() => null);
    if (s && Date.now() - s.mtimeMs > 86_400_000) await rm(join(copie, nome), { force: true });
  }
  return { tenute: tieni.size, via };
}

function timbro(d = new Date()) {
  const due = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}` +
    `-${due(d.getHours())}${due(d.getMinutes())}${due(d.getSeconds())}`
  );
}

const mega = (byte) => `${(byte / 1e6).toFixed(1).replace(".", ",")} MB`;
const riassunto = (t) =>
  `${t.user} account, ${t.games} partite, ${Object.values(t).reduce((a, b) => a + b, 0)} righe in ${Object.keys(t).length} tabelle`;

/** Chiede la copia al servizio. Dopo un riavvio della macchina può non essere ancora pronto. */
async function chiedi(api) {
  const fine = Date.now() + 60_000;
  for (;;) {
    try {
      return await fetch(`${api}copia`, { method: "POST", signal: AbortSignal.timeout(180_000) });
    } catch (err) {
      if (err.cause?.code !== "ECONNREFUSED" || Date.now() > fine)
        throw new Error(
          `Tavolino non risponde (${err.cause?.code ?? err.message}): niente copia.`,
          {
            cause: err,
          },
        );
      await aspetta(2_000);
    }
  }
}

async function crea() {
  const { api, copie } = luoghi();
  const r = await chiedi(api);
  if (r.status === 404)
    throw new Error("La versione in esercizio non sa ancora fare copie: va pubblicata di nuovo.");
  const esito = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Il servizio non ha fatto la copia: ${esito.errore ?? r.status}`);
  const provvisoria = join(copie, basename(esito.file));
  try {
    const diverse = differenze(esito.tabelle, await apri(provvisoria));
    if (diverse.length) throw new Error(`La copia non torna. ${diverse.join("; ")}`);
    const nome = `tavolino-${timbro()}.tar.gz`;
    await rename(provvisoria, join(copie, nome));
    console.log(`Copia fatta e riaperta: ${nome}, ${mega(esito.byte)}`);
    console.log(`Dentro: ${riassunto(esito.tabelle)}`);
  } finally {
    await rm(provvisoria, { force: true });
  }
  const { tenute, via } = await ruota(copie);
  console.log(`Copie tenute: ${tenute}${via.length ? `. Buttate: ${via.join(", ")}` : ""}`);
}

async function nomiCopie(copie) {
  const nomi = await readdir(copie).catch(() => []);
  return nomi.filter((n) => NOME.test(n)).sort();
}

async function elenco() {
  const { copie } = luoghi();
  const nomi = await nomiCopie(copie);
  for (const nome of nomi) console.log(`${nome}  ${mega((await stat(join(copie, nome))).size)}`);
  console.log(nomi.length ? `Stanno in ${copie}` : `Nessuna copia in ${copie}`);
}

async function trova(quale) {
  const { copie } = luoghi();
  if (!quale) throw new Error("Quale copia? Un nome di `elenco`, un percorso, oppure `ultima`.");
  if (quale === "ultima") {
    const nome = (await nomiCopie(copie)).at(-1);
    if (!nome) throw new Error(`Nessuna copia in ${copie}`);
    return join(copie, nome);
  }
  for (const file of [join(copie, basename(quale)), resolve(quale)])
    if (existsSync(file)) return file;
  throw new Error(`Non trovo ${quale}, né in ${copie} né come percorso.`);
}

async function verifica(quale) {
  const file = await trova(quale);
  console.log(`${basename(file)} si apre: ${riassunto(await apri(file))}`);
}

/** Il tavolo risponde e legge il database: /api/stato fa una decina di interrogazioni. */
async function risponde(api, secondi) {
  const fine = Date.now() + secondi * 1000;
  while (Date.now() < fine) {
    const r = await fetch(`${api}stato`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) return true;
    await aspetta(500);
  }
  return false;
}

async function ripristina(quale, subito) {
  const { api, dati, servizio } = luoghi();
  const file = await trova(quale);
  const systemctl = (azione) =>
    execFileSync("systemctl", ["--user", azione, servizio], { stdio: "inherit" });
  const ora = timbro();
  const nuova = `${dati}.nuova-${ora}`;
  const prima = `${dati}.prima-del-ripristino-${ora}`;

  // Tutto il lavoro lungo si fa accanto, a tavolo acceso: se la copia non va, non è cambiato niente.
  await mkdir(nuova, { recursive: true, mode: 0o700 });
  try {
    console.log(`${basename(file)}: ${riassunto(await apri(file, nuova))}`);
    if (!subito) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const parola = await rl.question(
        "Quel che è successo dopo la copia sparisce dal tavolo. Scrivi RIPRISTINA per continuare: ",
      );
      rl.close();
      if (parola.trim() !== "RIPRISTINA") throw new Error("Lasciato tutto com'era.");
    }
    systemctl("stop");
  } catch (err) {
    await rm(nuova, { recursive: true, force: true });
    throw err;
  }

  const cera = existsSync(dati);
  if (cera) await rename(dati, prima);
  await rename(nuova, dati);
  systemctl("start");
  if (await risponde(api, 60)) {
    console.log("Il tavolo risponde con i dati della copia.");
    if (cera) console.log(`I dati di prima sono in ${prima}: se è tutto a posto, si cancellano.`);
    return;
  }
  if (!cera) throw new Error(`Il tavolo non riparte: journalctl --user -u ${servizio} -n 50`);
  console.error("Il tavolo non riparte con questa copia: rimetto i dati di prima.");
  systemctl("stop");
  await rename(dati, `${dati}.ripristino-fallito-${ora}`);
  await rename(prima, dati);
  systemctl("start");
  throw new Error(
    (await risponde(api, 60))
      ? "Ripristino annullato: il tavolo è tornato com'era."
      : `Nemmeno i dati di prima ripartono: journalctl --user -u ${servizio} -n 50`,
  );
}

const USO = "Uso: node copie.mjs crea | elenco | verifica <copia> | ripristina <copia> [--si]";

async function main([comando, ...resto]) {
  process.umask(0o077); // password e sessioni: niente per gli altri utenti della macchina
  const quale = resto.find((a) => a !== "--si");
  if (comando === "crea") return crea();
  if (comando === "elenco") return elenco();
  if (comando === "verifica") return verifica(quale);
  if (comando === "ripristina") return ripristina(quale, resto.includes("--si"));
  throw new Error(USO);
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
)
  main(process.argv.slice(2)).then(
    () => process.exit(0),
    (err) => {
      console.error(`!! ${err.message}`);
      process.exit(1);
    },
  );
