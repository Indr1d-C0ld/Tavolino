# TAVOLINO

**Il tavolo da scacchi di casa.** Si gioca dal browser, sul computer o sul telefono,
senza installare niente (o con l'app per Android): contro Stockfish, in due allo stesso
tavolo o a distanza con il codice di una stanza. Ogni partita finisce in archivio con
l'analisi del motore, ognuno ha il suo punteggio Elo e la classifica di casa decide chi
sparecchia.

Da noi è il tavolo della famiglia: gira su **Balthasar**, il server di casa, con le
iscrizioni chiuse e un account per ognuno. Questo repository è il codice completo, per
apparecchiarne uno vostro.

![Una partita sull'intarsio di acero e noce, con le mosse possibili del cavallo](docs/img/tavolo.jpg)

## Come si gioca

- **Contro il motore.** Stockfish 19, compilato in WebAssembly, gira direttamente nel
  browser di chi gioca. Otto livelli, da «Primi passi» (circa 600) a «Grande maestro» e
  fino a Stockfish a piena forza; i livelli bassi sbagliano apposta, con una probabilità
  che cala salendo. Se il motore non si carica entra in gioco un avversario di riserva
  più semplice, scritto in TypeScript.
- **In due allo stesso tavolo**, passandosi il dispositivo. Si gira la scacchiera con un
  tocco.
- **A distanza.** Uno apre una stanza, manda il codice all'altro e la partita si gioca in
  diretta.
- **Orologio facoltativo**: 1+0, 3+2, 5+0, 10+5, 15+10, 30+0 o una cadenza a scelta.
- **Si parte da dove si vuole**: una posizione FEN qualsiasi come inizio partita.
- Patta, abbandono, mossa ritirata, promozione a scelta, suono dei pezzi sul legno.

## Dopo la partita

- **Archivio** con tutte le partite, da riaprire e rivedere mossa per mossa. Si
  importano anche partite in **PGN**, una o tante insieme, incollate o da file.
- **Analisi con Stockfish**, fino a profondità 16 per posizione: ogni mossa viene
  giudicata dal calo della probabilità di vittoria di chi l'ha giocata, con le soglie di
  Lichess (imprecisione, errore, svista), il grafico della partita e la precisione dei due
  giocatori. I matti contano come vittoria certa e le posizioni finali le giudica la
  scacchiera, senza motore.
- **Punteggio Elo personale** con fattore K che si stabilizza con l'esperienza, la sua
  curva nel tempo, il picco, le serie di vittorie e i giorni passati al tavolo.
- **Aperture riconosciute** e contate, **42 traguardi** (dal primo arrocco al matto di
  cavallo, dalla miniatura alla maratona da ottanta mosse) e una **classifica comune**.

![L'analisi della «partita dell'Opera» di Morphy (1858): la combinazione finale senza macchie, le sviste del Nero segnate](docs/img/analisi.jpg)

## Un tavolo da guardare

Dodici scacchiere e nove set di pezzi, da abbinare come si vuole.

![Le sei scacchiere nuove, ognuna con il suo set di pezzi](docs/img/scacchiere.jpg)

**Le scacchiere.** Sei sono a tinta unita (noce, torneo, notte, marmo, inchiostro,
contrasto). Le altre sei hanno materiali veri, disegnati per l'occasione:

| | | |
|---|---|---|
| ![Acero e noce](docs/img/acero-legno.jpg) | ![Marmo di Carrara](docs/img/carrara-marmo.jpg) | ![Palissandro](docs/img/palissandro-metallo.jpg) |
| **Acero e noce**, intarsiati: la venatura cambia verso da una casa all'altra. Pezzi in legno. | **Marmo di Carrara** e nero venato. Pezzi in marmo. | **Palissandro**. Pezzi in argento e bronzo. |
| ![Ardesia](docs/img/ardesia-vetro.jpg) | ![Cuoio](docs/img/cuoio-giada.jpg) | ![Pergamena](docs/img/pergamena-torneo.jpg) |
| **Ardesia**. Pezzi in cristallo e vetro fumé. | **Cuoio**. Pezzi in giada e corallo. | **Pergamena**. Pezzi da torneo. |

Le texture proseguono da una casa all'altra come in una tavola vera: ogni casa mostra la
sua porzione di un'unica immagine grande quanto la scacchiera. La cornice ha le coordinate
incise sul bordo; l'ultima mossa è un velo trasparente che lascia vedere la venatura e lo
scacco un alone rosso attorno al re.

**I pezzi.** Un set Staunton disegnato da zero su una griglia di 100 unità: basi a
gradini, collari, la mitra dell'alfiere con il suo taglio, il cavallo con orecchie,
occhio, narice e criniera, la corona della regina e la croce del re. Lo stesso disegno in
sei materiali, ognuno con il suo gradiente, la sua texture, l'ombra cilindrica e i
riflessi: **bosso ed ebano**, **torneo**, **marmo**, **argento e bronzo**, **vetro**,
**giada e corallo**. Restano anche tre set più semplici: classico, linea e geometria.

![I nove set di pezzi, nella finestra «Il tavolo»](docs/img/pezzi.png)

Non c'è una sola immagine bitmap: venature, marmo, ardesia, cuoio e pergamena sono SVG
generati al volo con il rumore procedurale (`feTurbulence`), calcolati una volta e messi
in cache. Ogni giocatore sceglie scacchiera e pezzi dalla finestra «Il tavolo», con le
anteprime vere.

## Chi gioca

- **Account** con nome utente o email e password. Gli account della famiglia si
  preparano in un file, fuori da git, e vengono creati al primo avvio (vedi sotto).
- **Ospiti**, se l'amministratore li ammette: si gioca subito, senza registrarsi. Se poi
  l'ospite crea un account, partite, punteggio e traguardi passano con lui; se entra in un
  account che esiste già, le sue partite finiscono nell'archivio di quell'account.
- **Iscrizioni** aperte o chiuse, a scelta dell'amministratore.

## Il pannello dell'amministratore

![La plancia del pannello](docs/img/pannello.png)

Riservato agli account con ruolo admin; il controllo lo fanno le funzioni del server, non
solo l'interfaccia. Sette schede:

- **Plancia**: chi è collegato, account, ospiti ed esclusi, partite di oggi e in corso,
  accessi e tentativi falliti delle ultime 24 ore, grafico di 30 giorni, memoria, tempo
  di attività e peso del database.
- **Accessi**: crea un account, rinomina, reimposta la password, scollega, escludi (con
  motivo e scadenza) o riammetti, dai o togli il ruolo admin, elimina, nota privata.
- **Connessioni**: sessioni aperte con indirizzo, dispositivo e ultima attività, da
  chiudere una per una o tutte insieme; registro degli accessi riusciti e falliti.
- **Partite**: quelle in corso e le ultime concluse, da aprire, annullare senza assegnare
  punti o eliminare.
- **Statistiche**: tipi di partita, cadenze, come finiscono, aperture, distribuzione dei
  punteggi, risultati contro il motore livello per livello, orari di gioco.
- **Regolazioni**: iscrizioni, ospiti, ospiti in classifica, manutenzione (entra solo
  l'admin), avviso in cima a ogni pagina, messaggio della pagina d'ingresso, scacchiera
  predefinita per i nuovi giocatori; copia di sicurezza dei dati in JSON.
- **Registro** di tutte le azioni fatte dal pannello.

## Anche sul telefono

<img src="docs/img/telefono.png" alt="Tavolino sul telefono" width="292">

La scacchiera occupa tutta la larghezza e si muove trascinando o toccando; la navigazione
scende in una barra in basso.

## App per Android

![Tavolino per Android: l'icona del re in bosso](docs/img/app-android.jpg)

Tavolino si installa anche come app, con la sua icona (il re in bosso) fra le altre del
telefono. È una **Trusted Web Activity**: un guscio Android minimo che apre il tavolo a
tutto schermo con il motore di Chrome, quindi con Stockfish in WebAssembly come nel
browser.

- **Si aggiorna da sola.** Il tavolo vero resta sul server: quando il sito cambia, l'app
  mostra già la versione nuova, senza reinstallare niente. Va ripubblicata solo se
  cambiano nome, icona o indirizzo.
- **Si entra una volta.** Al primo avvio si accede con il proprio account, come dal
  browser, e l'accesso resta ricordato.
- **Senza rete** compare una pagina di cortesia con il re in bosso, invece della pagina
  d'errore del browser.
- **Senza Chrome** (o un browser compatibile come Edge o Samsung Internet) l'app apre il
  tavolo in una sua WebView.
- Serve **Android 7** o più recente.

**Installarla.** L'APK firmato è allegato a ogni release:
[tavolino-1.1.0.apk](https://github.com/Indr1d-C0ld/Tavolino/releases/download/v1.1.0/tavolino-1.1.0.apk)
(o l'ultima versione dalla [pagina delle release](https://github.com/Indr1d-C0ld/Tavolino/releases)).
Lo si apre dal telefono e si permette l'installazione da origini sconosciute; in
alternativa, con il debug wireless, `adb install -r tavolino-1.1.0.apk`.

Così com'è, l'app apre il **nostro** tavolo (`timrouter.dns.army/tavolino/`), che ha le
iscrizioni chiuse. Per un tavolo vostro si cambiano indirizzo e nome del pacchetto in
`android/genera.mjs` e si ricompila con la propria chiave:

```bash
node android/genera.mjs   # rigenera il progetto Android con Bubblewrap
bash android/compila.sh   # compila e firma: android/dist/tavolino-<versione>.apk e .aab
```

Strumenti richiesti, chiave di firma e collegamento fra dominio e app sono spiegati in
[android/README.md](android/README.md).

Dal browser del telefono, in alternativa, basta «Aggiungi a schermata Home»: il sito ha
il suo manifest e le sue icone, e diventa un'app installata anche su iPhone.

## Come è fatto

| Parte | Con che cosa |
|---|---|
| Interfaccia | React 19, TanStack Router, TanStack Query, Tailwind CSS 4 |
| Server | TanStack Start (rendering lato server e funzioni server), Nitro con preset `node-server` |
| Accessi | Better Auth con i plugin `username`, `admin` e `anonymous` |
| Dati | PGlite (Postgres in WebAssembly, salvato in una cartella) oppure un Postgres vero |
| Regole | chess.js |
| Motore | Stockfish 19 «lite single» in WebAssembly, in un Web Worker nel browser |
| Grafica | SVG disegnati a mano, texture procedurali con `feTurbulence` |
| App Android | Trusted Web Activity generata con la libreria di Bubblewrap |

Qualche dettaglio:

- **Tutto sotto un prefisso.** Il sito vive sotto `/tavolino/` (configurabile al build):
  da lì derivano le rotte, le funzioni server, il percorso di Better Auth e quello dei
  cookie, che quindi non escono dal prefisso.
- **Sicurezza delle funzioni server.** Ognuna verifica la sessione lato server e filtra
  i dati per l'utente; quelle del pannello controllano il ruolo. Le richieste scritte da
  altri siti vengono respinte con Fetch Metadata (`Sec-Fetch-Site`).
- **Registro accessi e presenza** scritti dagli hook di Better Auth: ogni nuova sessione,
  ogni tentativo fallito con l'indirizzo, l'ultima attività di ognuno.
- **Migrazioni** SQL in `migrations/`, applicate in ordine: da sole all'avvio con
  PGlite, con `npm run db:migrate` su Postgres.
- **Stato per il monitoraggio**: `GET /tavolino/api/stato` restituisce in JSON giocatori,
  collegati, partite, accessi e regolazioni, ma solo alle richieste fatte dalla macchina
  stessa (senza `X-Forwarded-For`); da fuori risponde 404. Da noi lo legge il bot
  Telegram del server.

```
src/
  routes/            pagine (tavolo, archivio, partita, crescita, classifica, admin, login)
    api/             Better Auth e stato per il monitoraggio
  components/chess/  scacchiera, pezzi, texture, schermata di gioco
  lib/chess/         dominio: temi, livelli, Elo, traguardi, analisi, motore
  lib/server/        funzioni server: partite, pannello, regolazioni, ospiti, account iniziali
  lib/auth/          Better Auth, middleware, sessione nel browser
migrations/          schema SQL
deploy/              servizio systemd, proxy Apache, script di pubblicazione
android/             app per Android (Trusted Web Activity con Bubblewrap)
public/engines/      Stockfish in WebAssembly
```

## Avvio in locale

Serve Node.js 20 o più recente.

```bash
npm ci
npm run dev          # http://localhost:8080/tavolino/
```

Il database è PGlite in `.data/pglite`, creato al primo avvio. Per avere subito degli
account, mettete un file `.data/account-iniziali.json` (la cartella `.data/` è esclusa da
git):

```json
[
  { "utente": "admin", "nome": "Admin", "password": "una-password-lunga", "ruolo": "admin" },
  { "utente": "Anna", "password": "un'altra-password" },
  { "utente": "Luca", "password": "e-un'altra-ancora" }
]
```

Gli account vengono creati all'avvio solo se mancano, e una password già esistente non
viene mai cambiata: dopo il primo avvio il file si può cancellare.

Altri comandi: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Pubblicazione

`npm run build` produce in `.output/` un server Node autosufficiente, con PGlite e
Stockfish dentro:

```bash
NODE_ENV=production HOST=127.0.0.1 PORT=8140 \
BETTER_AUTH_SECRET=$(openssl rand -hex 32) \
BETTER_AUTH_URL=https://example.org \
PGLITE_DIR=/var/lib/tavolino/pglite \
node .output/server/index.mjs
```

| Variabile | Uso |
|---|---|
| `BETTER_AUTH_SECRET` | chiave per firmare i cookie, obbligatoria in produzione |
| `BETTER_AUTH_URL` | l'origine pubblica, senza percorso (`https://example.org`) |
| `PGLITE_DIR` | cartella del database PGlite (predefinita `.data/pglite`) |
| `DATABASE_URL` | in alternativa a PGlite, un Postgres vero |
| `TAVOLINO_ACCOUNT_FILE` | il file degli account iniziali (predefinito `.data/account-iniziali.json`) |
| `TAVOLINO_BASE` | il prefisso, al momento del build (predefinito `/tavolino/`) |
| `HOST`, `PORT` | dove ascolta il server |

Davanti ci va un proxy che conservi il prefisso e passi l'indirizzo del visitatore. Con
Apache (`deploy/tavolino.conf`):

```apache
<Location /tavolino/>
    ProxyPass        http://127.0.0.1:8140/tavolino/ retry=2
    ProxyPassReverse http://127.0.0.1:8140/tavolino/
    RequestHeader set X-Forwarded-Proto expr=%{REQUEST_SCHEME}
</Location>
```

Nella cartella `deploy/` ci sono anche il servizio utente systemd (`tavolino.service`) e
lo script con cui lo pubblichiamo sul nostro server (`pubblica.sh`): compila, copia, crea
al primo giro il file con il segreto e riavvia il servizio, senza mai toccare i dati.
Sono scritti per Balthasar, ma si adattano cambiando host e cartelle.

## Limiti noti

- **Il motore nel browser è la versione leggera** di Stockfish: in qualche posizione
  complicata valuta meno a fondo del motore completo. Le mosse che coincidono con quella
  consigliata non vengono mai penalizzate, quindi il rumore non sporca giudizi e
  precisione, ma il grafico può essere un po' più prudente del vero.
- **Le analisi fatte prima della versione 1.0.1** usavano una formula sbagliata: basta
  premere «Ricalcola con Stockfish» per aggiornarle.
- **Le partite a distanza** si aggiornano interrogando il server ogni poco più di un
  secondo, non con una connessione in tempo reale.
- **Niente email**: non c'è conferma dell'indirizzo né recupero della password. Una
  password dimenticata la reimposta l'amministratore dal pannello.
- **L'app per Android mostra una sottile barra con l'indirizzo** in cima: per toglierla
  il dominio deve pubblicare il suo `assetlinks.json` (vedi
  [android/README.md](android/README.md)), che da noi non c'è ancora.
- Nelle partite importate da PGN i nomi dei giocatori vengono tagliati a 24 caratteri.

## Storia

Tavolino è nato come prototipo generato con Grok Build ed è stato poi riscritto in buona
parte per diventare un servizio di casa: via l'infrastruttura della piattaforma
d'origine, accessi propri con account, ospiti e ruoli, pannello di amministrazione,
scacchiere e pezzi nuovi, pubblicazione su un server proprio sotto un prefisso.

## Licenza

Il codice di Tavolino è distribuito con la licenza **GNU General Public License,
versione 3 o successiva** (GPL-3.0-or-later): vedi [LICENSE](LICENSE).

Componenti di terzi inclusi o usati:

- **Stockfish** (`public/engines/`), GPL-3.0: https://stockfishchess.org
- **chess.js**, BSD-2-Clause: https://github.com/jhlywa/chess.js
- **Better Auth**, **TanStack**, **React**, **PGlite** e le altre dipendenze, ognuna
  con la sua licenza (vedi `package.json`).
- I caratteri **Fraunces** e **Outfit** vengono da Google Fonts, con licenza SIL Open
  Font License.
