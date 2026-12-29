# TAVOLINO

**Il tavolo da scacchi di casa.** Si gioca dal browser, sul computer o sul telefono,
senza installare niente (o con l'app per Android): contro Stockfish, in due allo stesso
tavolo o a distanza con il codice di una stanza. Fra una partita e l'altra ci si allena
con **188 linee d'apertura** e **1208 enigmi**. Ogni partita finisce in archivio con
l'analisi del motore, ognuno ha il suo punteggio Elo e la classifica di casa decide chi
sparecchia.

Da noi è il tavolo della famiglia: gira su **Balthasar**, il server di casa, con le
iscrizioni chiuse e un account per ognuno. Questo repository è il codice completo, per
apparecchiarne uno vostro.

![Una partita sull'intarsio di acero e noce, con le mosse possibili del cavallo](docs/img/tavolo.jpg)

## Come si gioca

- **Contro il motore.** Stockfish 19, compilato in WebAssembly, gira direttamente nel
  browser di chi gioca. Otto livelli, da «Primi passi» a Stockfish a piena forza, con la
  forza [misurata](#quanto-sono-forti-i-livelli) facendoli giocare. Nessun livello muove a
  caso: i più bassi si accontentano di mosse meno buone, entro un limite preciso. Le prime
  mosse vengono dal repertorio di aperture, così le partite non cominciano tutte uguali.
- **Suggerimenti** e valutazione dal vivo nelle partite non valutate.
- **In due di persona**, con un solo tablet o telefono come scacchiera comune: fra due
  account, con i punti per tutti e due, o contro un ospite ([come funziona](#in-due-sullo-stesso-schermo)).
- **A distanza.** Uno apre una stanza, manda il codice all'altro e la partita si gioca in
  diretta.
- **Orologio facoltativo**: 1+0, 3+2, 5+0, 10+5, 15+10, 30+0 o una cadenza a scelta.
- **Si parte da dove si vuole**: una posizione FEN qualsiasi, il punto d'arrivo di
  un'apertura, un enigma o una posizione di una partita già giocata. Queste partite non
  sono valutate, e nemmeno quelle in cui si ritira una mossa.
- **Anche da tastiera**: frecce per spostarsi sulla scacchiera, Invio per scegliere e
  muovere, con la casa letta ad alta voce dai lettori di schermo.
- Patta, abbandono, mossa ritirata, promozione a scelta, pezzi catturati e vantaggio di
  materiale, mosse in notazione italiana (R D T A C), suono dei pezzi sul legno.

## In due sullo stesso schermo

![Anna e Luca giocano faccia a faccia con un tablet in mezzo al tavolo](docs/img/in-due.jpg)

Si sceglie «In due», poi con chi:

- **Un giocatore registrato.** L'altro si siede scrivendo il suo nome utente e la sua
  password sul dispositivo di chi ospita. La partita entra nell'archivio di tutti e due, conta
  per i traguardi di tutti e due e, se è valutata, sposta i due punteggi.
- **Un ospite**, con un nome scritto a mano: il punteggio non si muove.

La scacchiera si dispone in tre modi, ricordati dal dispositivo:

| Disposizione | Quando serve |
|---|---|
| **Faccia a faccia** | Il dispositivo sta in mezzo al tavolo: ognuno vede diritti i propri pezzi, il proprio orologio e la propria scelta di promozione |
| **Gira a ogni mossa** | Ci si passa il telefono: dopo la mossa la scacchiera si volta verso chi deve muovere |
| **Ferma** | Seduti fianco a fianco |

- **La password non apre l'account.** Chi si siede ottiene un posto, legato a quella sessione
  di chi ospita: serve solo a giocare quella partita. Dura dodici ore dall'ultima mossa e
  finisce prima se ci si alza o se chi ospita esce. Dopo cinque password sbagliate si
  aspettano dieci minuti, e ogni tentativo finisce nel registro dell'amministratore.
- **L'orologio lo tiene il server** e parte con la prima mossa, così c'è il tempo di sistemarsi.
- **Abbandono e patta** chiedono conferma e dicono i nomi. In valutata le mosse non si
  ritirano; in amichevole sì.
- **Rivincita** con un tocco, a colori scambiati. Lo schermo resta acceso finché si gioca.
- L'altro giocatore può seguire la partita anche dal suo dispositivo, senza poter muovere.

## Quanto sono forti i livelli

Stockfish calcola le mosse candidate con il loro valore; il livello ne sceglie una, più
spesso quella buona, e non accetta mai una perdita oltre il suo tetto. Dal «Circolo» in su
il tetto è sotto il valore di un pezzo: un cavallo non si lascia in presa così. Un matto in
una mossa si gioca sempre, a ogni livello.

| Livello | Punteggio dichiarato | Misurato | Perdita massima per mossa (centesimi di pedone) |
|---|---|---|---|
| Primi passi | 550 | 521 | 500 |
| Scolaro | 850 | 832 | 380 |
| Circolo | 1200 | 1214 | 280 |
| Agonista | 1500 | 1503 | 210 |
| Esperto | 1800 | 1778 | 150 |
| Maestro | 2200 | 2221 | 105 |
| Grande maestro | 2550 | 2557 | 80 |
| Stockfish | 3000 | non misurato | 0 |

Il punteggio viene da un torneo di 576 partite, fra livelli vicini e contro Stockfish
limitato con `UCI_Elo` (`scripts/motore/torneo.mjs`). È la scala dei motori, utile per
confrontare i livelli fra loro: non corrisponde al punteggio di una federazione o di un sito
di gioco. Il livello massimo non è misurato: è Stockfish senza freni.

## Aperture

![L'elenco delle aperture](docs/img/aperture.jpg)

**188 linee** in 48 famiglie, dall'Italiana alla Najdorf, dal Sistema di Londra al
Grünfeld, gambetti compresi. Ognuna ha il codice ECO, una difficoltà e due righe che
spiegano l'idea. Si cercano per nome, per codice o scrivendo le mosse.

- **Guarda**: si scorre la linea con le frecce.
- **Impara**: si gioca la propria parte seguendo la freccia, l'avversario risponde.
- **Prova**: a memoria. Al primo errore si illumina il pezzo, al secondo la mossa. Se la
  mossa è buona ma appartiene a un'altra apertura, il tavolo lo dice e non conta l'errore.

![Una linea da imparare: la Najdorf vista dal Nero](docs/img/impara.jpg)

Ogni linea si studia con il Bianco o con il Nero. Quelle riuscite tornano da ripassare dopo
1, 3, 7, 16, 35 e 70 giorni. Da una linea finita si può continuare la partita contro il
motore.

Le linee sono scritte a mano in `src/lib/chess/openings-data.ts`; i test ne controllano la
legalità e `scripts/motore/controlla-aperture.mjs` le fa valutare a Stockfish. I gambetti
scorretti sono indicati come tali.

## Enigmi

![Un enigma: matto in due mosse](docs/img/enigma.jpg)

**1208 posizioni** nate da partite fra motori, non copiate da una raccolta: matto in una,
due, tre o quattro mosse, mossa vincente, difesa unica, sacrifici, scacchi di scoperta,
promozioni, mosse quiete, finali.

- **I matti sono dimostrati.** Un risolutore esatto (`scripts/enigmi/matto.cpp`) prova tutte
  le difese: il numero di mosse è il minimo possibile e la mossa chiave è una sola.
- **Le altre soluzioni sono uniche** secondo Stockfish: la seconda scelta vale molto meno.
- **Punteggio degli enigmi** separato da quello delle partite: ogni enigma proposto è vicino
  alla forza di chi gioca.
- **La risposta che smentisce**: se la mossa è sbagliata si vede perché.
- **Enigma del giorno**, uguale per tutta la casa, e **ripasso** di quelli sbagliati.
- **I tuoi errori**: le sviste delle partite analizzate diventano enigmi. Vale la mossa di
  Stockfish o un'altra altrettanto buona.

La raccolta si rifà così:

```bash
g++ -O2 -std=c++17 -o matto scripts/enigmi/matto.cpp
node --experimental-strip-types scripts/enigmi/genera.mjs 600 grezzi.jsonl ./matto
node --experimental-strip-types scripts/enigmi/scegli.mjs grezzi.jsonl
```

## Dopo la partita

- **Archivio** con tutte le partite, da riaprire e rivedere mossa per mossa. Si
  importano anche partite in **PGN**, una o tante insieme, incollate o da file.
- **Analisi con Stockfish**, fino a profondità 16 per posizione: ogni mossa viene
  giudicata dal calo della probabilità di vittoria di chi l'ha giocata, con le soglie di
  Lichess (imprecisione, errore, svista), il grafico della partita e la precisione dei due
  giocatori. I matti contano come vittoria certa e le posizioni finali le giudica la
  scacchiera, senza motore. Su ogni mossa imprecisa una **freccia mostra quella giusta**; una
  barra segue la probabilità di vittoria e le frecce della tastiera scorrono la partita.
- **Punteggio Elo personale** con fattore K che si stabilizza con l'esperienza, la sua
  curva nel tempo, il picco, le serie di vittorie e i giorni passati al tavolo.
- **Aperture riconosciute** e contate, **51 traguardi** (dal primo arrocco al matto di
  cavallo, dalla maratona da ottanta mosse ai cento enigmi) e una **classifica comune**.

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
- **Partite**: quelle in corso e le ultime concluse, da aprire, annullare (niente punti, e non
  contano nelle statistiche) o eliminare.
- **Statistiche**: tipi di partita, cadenze, come finiscono, aperture, distribuzione dei
  punteggi, risultati contro il motore livello per livello, orari di gioco.
- **Regolazioni**: iscrizioni, ospiti, ospiti in classifica, manutenzione (entra solo
  l'admin), avviso in cima a ogni pagina, messaggio della pagina d'ingresso, scacchiera
  predefinita per i nuovi giocatori; copia di sicurezza dei dati in JSON.
- **Azzeramenti**, per un giocatore (scheda Accessi) o per tutta la piattaforma (Regolazioni).
  Si sceglie che cosa azzerare: punteggio e statistiche, enigmi, aperture, archivio delle
  partite; i traguardi seguono la voce a cui appartengono. Senza toccare l'archivio, le
  partite restano ma non si contano più. Si conferma scrivendo «AZZERA», e prima il server
  salva da solo una copia dei dati in JSON nella cartella `copie/` accanto al database.
- **Registro** di tutte le azioni fatte dal pannello.

## Anche sul telefono

<img src="docs/img/telefono.png" alt="Tavolino sul telefono" width="292">

La scacchiera occupa tutta la larghezza e si muove trascinando o toccando; la navigazione
scende in una barra in basso con tavolo, aperture, enigmi e archivio, e il resto sotto
«Altro».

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
- **Partite in transazione.** Mosse, chiusure e punteggi passano da un'unica funzione che
  blocca la riga (`src/lib/server/games.ts`): due richieste arrivate insieme non assegnano due
  volte i punti. Nelle partite fra due persone il tempo lo decide il server.
- **Limite ai tentativi d'accesso** per indirizzo. Vale l'ultimo indirizzo di
  `X-Forwarded-For`, quello scritto dal proxy; ciò che manda il visitatore non conta.
- **Migrazioni** SQL in `migrations/`, applicate in ordine: da sole all'avvio con
  PGlite, con `npm run db:migrate` su Postgres.
- **Spegnimento pulito.** Al SIGTERM (o con Ctrl+C) il server non accetta altro, finisce le
  richieste in corso, chiude PGlite ed esce con codice 0 (`src/lib/server/spegnimento.ts`): di
  solito in meno di due secondi, poco più di cinque se un visitatore non molla la connessione. Se
  invece il processo muore di colpo, i dati li recupera il WAL all'avvio seguente.
- **Stato per il monitoraggio**: `GET /tavolino/api/stato` restituisce in JSON giocatori,
  collegati, partite, allenamento, accessi e regolazioni, ma solo alle richieste fatte dalla macchina
  stessa (senza `X-Forwarded-For`); da fuori risponde 404. Da noi lo legge il bot
  Telegram del server. Con la stessa regola `POST /tavolino/api/copia` fa scrivere al servizio una
  [copia di sicurezza](#copie-di-sicurezza): risponde con il nome del file, mai con i dati.

```
src/
  routes/            pagine (tavolo, aperture, enigmi, archivio, partita, crescita, classifica, admin, login)
    api/             Better Auth, stato per il monitoraggio, copia di sicurezza
  components/chess/  scacchiera, pezzi, texture, schermata di gioco
  lib/chess/         dominio: temi, livelli, scelta delle mosse, aperture, enigmi, Elo, analisi, motore
  lib/server/        funzioni server (`chess.ts`, `table.ts`, …) e regole delle partite, senza HTTP (`games.ts`, `seats.ts`)
  lib/auth/          Better Auth, middleware, sessione nel browser
migrations/          schema SQL
scripts/motore/      torneo che misura i livelli, controllo delle aperture
scripts/enigmi/      generatore di enigmi e risolutore di matti
scripts/prove/       test di partite e copie sul codice vero, con un database temporaneo; prove di ripristino e spegnimento
deploy/              servizio systemd, proxy Apache, script di pubblicazione, copie notturne e ripristino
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

Lo spegnimento si prova sull'app compilata, con dati finti in una cartella temporanea: la uccide
a database aperto, la riaccende e controlla che al SIGTERM esca da sola e in fretta, con ogni riga
al suo posto.

```bash
npm run build && node scripts/prove/spegnimento.mjs
```

Il server di sviluppo ascolta solo su questa macchina, non sulla rete di casa.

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

Davanti ci va un proxy che conservi il prefisso e **accodi** l'indirizzo del visitatore a
`X-Forwarded-For`, come fa Apache da solo; il proxy deve stare sulla stessa macchina. Con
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
Installa anche la copia di sicurezza di ogni notte. Sono scritti per Balthasar, ma si adattano
cambiando host e cartelle.

## Copie di sicurezza

Ogni notte alle 4:20 un timer systemd dell'utente, senza sudo, fa una copia completa del
database: account (con le impronte delle password) e sessioni, partite, punteggi, allenamento,
regolazioni. Se a quell'ora la macchina era spenta, la copia si fa quando riparte. Le copie
stanno accanto al database, in `dati/copie/notturne/`, leggibili solo dall'utente del servizio
(cartella 700, file 600).

- **Il tavolo non si ferma.** PGlite è una cartella di file aperta da un solo processo: copiarla
  da fuori a servizio acceso può prendere una scrittura a metà. Fermare il servizio ogni notte
  la metterebbe al sicuro, ma interromperebbe chi gioca e, se poi non ripartisse, il tavolo
  resterebbe spento fino al mattino. La copia la fa quindi il processo stesso, dentro una
  transazione: le altre richieste aspettano circa un secondo e poi proseguono.
- **Ogni copia viene riaperta.** Prende il suo nome solo dopo che un secondo processo l'ha aperta
  e letta tutta, ritrovando in ogni tabella le righe contate dal servizio.
- **Ne restano 7 giornaliere e 4 settimanali**: l'ultima di ognuno degli ultimi sette giorni e
  l'ultima di ognuna delle quattro settimane precedenti. Le vecchie si buttano solo dopo una
  copia riuscita: se le copie si fermano, quelle che ci sono non scadono. Per tenerne una per
  sempre basta cambiarle nome.

```bash
systemctl --user list-timers tavolino-copia.timer   # quando tocca alla prossima
journalctl --user -u tavolino-copia -n 20           # com'è andata l'ultima
systemctl --user start tavolino-copia               # una copia adesso, per esempio prima di aggiornare
```

### Ripristinare

Sul server, nella cartella del servizio (da noi `~/Claude/balthasar-tavolino`):

```bash
node copie.mjs elenco                # le copie che ci sono
node copie.mjs verifica ultima       # apre l'ultima e dice che cosa c'è dentro, senza toccare niente
node copie.mjs ripristina ultima     # oppure il nome di una copia, o il percorso di un file
```

`ripristina` apre la copia in una cartella nuova mentre il tavolo è ancora acceso e chiede di
scrivere «RIPRISTINA». Poi ferma il servizio, scambia le cartelle, lo riaccende e aspetta che
risponda. **Quel che è successo dopo la copia sparisce dal tavolo**, ma i dati di prima non si
cancellano: restano accanto, in `pglite.prima-del-ripristino-…`, e se il tavolo non riparte
tornano al loro posto da soli. Una copia fatta con una versione più vecchia va bene: le migrazioni
che mancano si applicano all'avvio.

Se si riparte da una macchina nuova, prima si pubblica il tavolo, poi si dà a `ripristina` il
percorso della copia. Il file `tavolino.env` non è nella copia: con un `BETTER_AUTH_SECRET` nuovo
le password valgono ancora, ma ognuno deve rientrare.

La procedura si prova in locale con dati finti, in una cartella temporanea: accende l'app, fa la
copia, rovina il database, lo ripristina e confronta ogni riga di ogni tabella.

```bash
npm run build && node scripts/prove/ripristino.mjs
```

## Limiti noti

- **Il motore nel browser è la versione leggera** di Stockfish: in qualche posizione
  complicata valuta meno a fondo del motore completo. Le mosse che coincidono con quella
  consigliata non vengono mai penalizzate, quindi il rumore non sporca giudizi e
  precisione, ma il grafico può essere un po' più prudente del vero.
- **I punteggi dei livelli sono indicativi**: vengono da partite fra motori, e contro una
  persona lo stesso livello può sembrare più forte o più debole. Le partite giocate prima
  della versione 1.2.0 sono state valutate con i livelli vecchi.
- **Le frecce della mossa migliore** mancano nelle analisi salvate prima della 1.2.0: basta
  ricalcolarle.
- **Le analisi fatte prima della versione 1.0.1** usavano una formula sbagliata: basta
  premere «Ricalcola con Stockfish» per aggiornarle.
- **Contro il motore ci si fida del browser**: Stockfish gira lì, quindi le sue mosse e i
  tempi di quelle partite li manda il dispositivo. Chi sa usare gli strumenti del browser può
  gonfiarsi il punteggio; fra due persone no.
- **L'archivio** mostra le ultime 60 partite.
- **Le copie notturne stanno sullo stesso disco del database**: salvano da un errore o da un
  database rovinato, non dalla rottura del disco. Per quello `dati/copie/` va copiata anche su
  un'altra macchina.
- **Con un Postgres vero** (`DATABASE_URL`) le transazioni non sono state provate: noi usiamo
  PGlite.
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
