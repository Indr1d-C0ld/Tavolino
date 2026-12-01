# Tavolino per Android

L'app è una **Trusted Web Activity**: un guscio Android minimo che apre il tavolo in linea,
`https://timrouter.dns.army/tavolino/`, a tutto schermo, con il motore di Chrome (Stockfish
in WebAssembly compreso). Il tavolo vero resta sul server: quando Tavolino si aggiorna,
l'app non va ripubblicata. Sul telefono che non ha un browser adatto (Chrome, Edge, Samsung
Internet…) l'app apre il tavolo in una sua WebView.

Per un tavolo vostro basta cambiare indirizzo e nome del pacchetto in `genera.mjs` (e in
`twa-manifest.json`, se esiste già).

## File

| File | Cosa contiene |
|---|---|
| `twa-manifest.json` | La configurazione: pacchetto `army.dns.timrouter.tavolino`, nome, colori, icone, versione |
| `genera.mjs` | Rigenera il progetto Android in `progetto/` dalla configurazione, con la libreria di Bubblewrap |
| `compila.sh` | Compila e firma: `dist/tavolino-<versione>.apk` (installazione diretta) e `.aab` (per un negozio) |
| `assetlinks.json` | Il collegamento fra dominio e app (vedi sotto) |

`progetto/` e `dist/` non sono nel repository: si rigenerano.

## Compilare

```bash
node android/genera.mjs
bash android/compila.sh
```

Serve: JDK 17 in `~/.local/opt/jdk-17`, Android SDK in `~/Android/Sdk` (build-tools 36),
Bubblewrap installato con npm in `~/.local/opt/node`. La versione dell'app segue quella del
sito (`package.json`): 1.1.0 diventa il codice di versione 10100.

## La chiave di firma

Sta **fuori dal repository**, in `~/.config/tavolino-android/`: `tavolino.keystore` (alias
`tavolino`) e `keystore.env` con le password, leggibili solo dal proprietario. Va conservata:
un aggiornamento dell'app installata si può firmare solo con la stessa chiave. Una copia di
sicurezza di quella cartella, in un posto non pubblico, è una buona idea.

Impronta SHA-256 del certificato (pubblica):
`F8:53:35:E8:12:F7:E6:CA:3D:F5:2E:10:3D:E0:D1:00:6A:75:45:D3:53:9F:50:39:38:B9:6B:75:65:91:23:1D`

## Collegamento fra dominio e app

Perché Android apra il tavolo senza la barra dell'indirizzo in cima, il dominio deve
dichiarare di riconoscere l'app: la voce di `assetlinks.json` va pubblicata in
`https://timrouter.dns.army/.well-known/assetlinks.json`, accanto a quelle delle altre app
del dominio. Finché non c'è, l'app funziona lo stesso, ma mostra una sottile barra con
l'indirizzo.

## Installare sul telefono

- Si scarica l'APK dalla pagina delle release del repository, lo si apre sul telefono e si
  permette l'installazione da origini sconosciute.
- Oppure, con il debug wireless del telefono (`adb pair`, poi `adb connect`):
  `adb install -r android/dist/tavolino-<versione>.apk`.

Al primo avvio si entra con il proprio account, come dal browser; l'accesso resta ricordato.
