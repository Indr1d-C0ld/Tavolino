// Genera (o rigenera) il progetto Android di Tavolino: una Trusted Web Activity che apre
// il tavolo in linea a tutto schermo, con il motore di Chrome.
// La configurazione sta in twa-manifest.json; la chiave di firma NON sta nel repository (vedi README.md).
// Uso: node android/genera.mjs            (poi: bash android/compila.sh)
import { createRequire } from "node:module";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const require = createRequire(import.meta.url);
const core = require(join(homedir(), ".local/opt/node/lib/node_modules/@bubblewrap/cli/node_modules/@bubblewrap/core"));
const here = dirname(fileURLToPath(import.meta.url));
const conf = join(here, "twa-manifest.json");
const out = join(here, "progetto");
const pkg = JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8"));
const SITO = "https://timrouter.dns.army/tavolino/";

let twa;
if (existsSync(conf)) twa = await core.TwaManifest.fromFile(conf);
else {
  twa = await core.TwaManifest.fromWebManifest(`${SITO}manifest.webmanifest`);
  twa.packageId = "army.dns.timrouter.tavolino";
  twa.name = "Tavolino";
  twa.launcherName = "Tavolino";
  twa.maskableIconUrl = `${SITO}app/icona-512.png`;
  // solo indicativo: la firma la fa compila.sh, con la chiave in ~/.config/tavolino-android
  twa.signingKey = { path: "~/.config/tavolino-android/tavolino.keystore", alias: "tavolino" };
  twa.enableNotifications = false;
  twa.orientation = "any";
  // i colori della barra di navigazione si scrivono nel file (la libreria li vuole come oggetti)
  await twa.saveToFile(conf);
  const json = JSON.parse(readFileSync(conf, "utf8"));
  for (const k of ["themeColor", "themeColorDark", "backgroundColor", "navigationColor", "navigationColorDark",
    "navigationDividerColor", "navigationDividerColorDark"]) json[k] = "#14110e";
  writeFileSync(conf, JSON.stringify(json, null, 2));
  twa = await core.TwaManifest.fromFile(conf);
}
// Senza un browser capace di Trusted Web Activity (Chrome, Edge, Samsung Internet…)
// l'app apre il tavolo in una sua WebView invece di arrendersi.
twa.fallbackType = "webview";
// la versione dell'app segue quella del sito: 1.1.0 → 10100
const [ma, mi, pa] = pkg.version.split(".").map(Number);
twa.appVersionName = pkg.version;
twa.appVersionCode = ma * 10000 + mi * 100 + pa;
twa.generatorApp = "tavolino/android/genera.mjs";
// la scorciatoia «impostazioni del sito» va lasciata: senza, la libreria cerca la sua attività all'avvio e l'app si chiude
twa.enableSiteSettingsShortcut = true;
// la libreria delle Trusted Web Activity vuole almeno Android 7 (API 24)
twa.minSdkVersion = Math.max(24, twa.minSdkVersion ?? 0);
await twa.saveToFile(conf);
if (existsSync(out)) rmSync(out, { recursive: true });
await new core.TwaGenerator().createTwaProject(out, twa, new core.ConsoleLog("genera"));
// senza regole che proteggano le classi della libreria, R8 rinomina una classe che la libreria
// cerca per nome e l'app si chiude all'avvio: il guscio è piccolo, si compila senza
const gradle = join(out, "app", "build.gradle");
writeFileSync(gradle, readFileSync(gradle, "utf8").replace(/minifyEnabled true/g, "minifyEnabled false"));
// jcenter è in sola lettura da anni e spesso non risponde: le stesse librerie stanno su Maven Central
const radice = join(out, "build.gradle");
writeFileSync(radice, readFileSync(radice, "utf8").replace(/jcenter\(\)/g, "mavenCentral()"));
// con una rete lenta Gradle rinuncia ai download dopo pochi secondi: tempi lunghi e qualche tentativo in più
const proprieta = join(out, "gradle.properties");
writeFileSync(proprieta, readFileSync(proprieta, "utf8") + [
  "",
  "# rete lenta: tempi di attesa lunghi e tentativi ripetuti per i download delle dipendenze",
  "systemProp.org.gradle.internal.http.connectionTimeout=180000",
  "systemProp.org.gradle.internal.http.socketTimeout=180000",
  "systemProp.org.gradle.internal.repository.max.retries=6",
  "systemProp.org.gradle.internal.repository.initial.backoff=2000",
  "systemProp.java.net.preferIPv4Stack=true",
  "systemProp.networkaddress.cache.negative.ttl=0",
  "",
].join("\n"));
console.log(`progetto Android in ${out} · ${twa.packageId} · versione ${twa.appVersionName} (${twa.appVersionCode})`);
