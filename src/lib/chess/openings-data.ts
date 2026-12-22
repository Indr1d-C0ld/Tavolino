/**
 * Il repertorio di Tavolino. Una riga per linea:
 *   ECO | chi la sceglie (w/b) | livello 1–3 | famiglia | variante | mosse | idea
 *
 * Mosse in notazione algebrica internazionale. Le controlla `npm test` (legalità,
 * doppioni) e `scripts/motore/controlla-aperture.mjs` (valutazione di Stockfish).
 */
export const OPENINGS_RAW = `
C50|w|1|Italiana|Giuoco piano|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6|Sviluppo tranquillo: alfiere puntato su f7, c3 e d3 a sostegno del centro. La spinta d4 arriva quando tutto è pronto.
C54|w|2|Italiana|Attacco al centro|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5|Il Bianco occupa subito il centro con c3 e d4; il Nero lo rompe con d5 e ottiene gioco contro il pedone isolato.
C54|w|3|Italiana|Attacco Greco|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 Nxe4 O-O Bxc3 d5 Bf6 Re1 Ne7 Rxe4 d6|Il Bianco offre un pedone per aprire la colonna e contro il re ancora al centro. Vecchia di quattro secoli e ancora velenosa.
C51|w|2|Italiana|Gambetto Evans|e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O Nge7|Un pedone laterale in cambio di tempo: l'alfiere nero viene scacciato e il Bianco prende tutto il centro.
C50|b|1|Italiana|Difesa ungherese|e4 e5 Nf3 Nc6 Bc4 Be7 d4 d6 O-O Nf6 Nc3 O-O|Il Nero evita ogni complicazione con l'alfiere in e7: solida, un po' passiva.
C55|b|1|Due cavalli|Linea moderna|e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3 Na5 Bb5 a6 Ba4 b5 Bc2 c5|Il Nero sviluppa il cavallo e attacca subito e4. Con d3 si entra in una partita di manovra.
C57|w|3|Due cavalli|Attacco Fegatello|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4|Il sacrificio più famoso per chi comincia: cavallo in f7 e re nero trascinato in mezzo alla scacchiera. L'errore del Nero è riprendere in d5 col cavallo: si gioca Ca5.
C58|b|2|Due cavalli|Linea principale con Ca5|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5 Bd6|La risposta giusta al salto in g5: il Nero dà un pedone e guadagna sviluppo e iniziativa.
C57|b|3|Due cavalli|Contrattacco Traxler|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Nxf7 Bxf2+ Kf1 Qe7 Nxh8 d5|Il Nero ignora la minaccia su f7 e colpisce f2. Selvaggia: si gioca solo sapendola.
C56|w|2|Due cavalli|Attacco con d4|e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Nxe4 Re1 d5 Bxd5 Qxd5 Nc3 Qa5 Nxe4 Be6|Il Bianco apre il centro prima che il Nero arrocchi e recupera i pedoni con la torre in e1.
C60|w|1|Spagnola|Chiusa, linea principale|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3|La regina delle aperture: pressione sul cavallo c6 che difende e5, poi c3 e d4 per conquistare il centro.
C96|b|2|Spagnola|Variante Chigorin|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7|Il Nero scaccia l'alfiere e si espande con c5, tenendo saldo e5 con la donna in c7.
C92|b|3|Spagnola|Variante Zaitsev|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Bb7 d4 Re8 Nbd2 Bf8|Pressione su e4 con alfiere e torre. La preferita di Karpov nei campionati del mondo.
C95|b|3|Spagnola|Variante Breyer|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7|Il cavallo torna a casa per ripartire da d7: libera c5 e la diagonale dell'alfiere.
C89|b|3|Spagnola|Attacco Marshall|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 Nxe5 Nxe5 Rxe5 c6|Un pedone per un attacco duraturo sul re bianco: uno dei gambetti più rispettati ad alto livello.
C67|b|2|Spagnola|Difesa berlinese|e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8|Il «muro di Berlino»: donne cambiate presto e un finale solidissimo. Con questa Kramnik fermò Kasparov.
C68|w|1|Spagnola|Variante di cambio|e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1|Il Bianco rovina i pedoni neri e punta a un finale con una maggioranza sana sull'ala di re.
C80|b|2|Spagnola|Variante aperta|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6|Il Nero prende in e4 e sceglie pezzi attivi e gioco aperto invece della difesa paziente.
C63|b|3|Spagnola|Gambetto Schliemann|e4 e5 Nf3 Nc6 Bb5 f5 Nc3 fxe4 Nxe4 d5 Nxe5 dxe4 Nxc6 Qg5|Contrattacco immediato con f5: affilato, conta conoscere le mosse esatte.
C61|b|2|Spagnola|Variante Bird|e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 O-O Bc5 d3 c6|Il Nero cambia subito il cavallo: fuori dalla teoria più pesante, con pedoni insoliti.
C65|b|2|Spagnola|Anti-berlinese con d3|e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Bc5 c3 O-O O-O d6|Il Bianco evita il finale berlinese e tiene tutti i pezzi per una lunga manovra.
C45|w|1|Scozzese|Linea classica|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4|Il centro si apre alla terza mossa: gioco semplice e pezzi attivi, la preferita di Kasparov come sorpresa.
C45|w|2|Scozzese|Variante Mieses|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4|Il Bianco guadagna spazio con e5 al prezzo di qualche mossa goffa: ne nasce una lotta sbilanciata.
C44|w|2|Scozzese|Gambetto scozzese|e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 e5 d5 Bb5 Ne4 Nxd4 Bd7|Sviluppo prima del pedone: l'alfiere punta f7 e il Bianco riprende in d4 al momento giusto.
C44|w|2|Scozzese|Gambetto Göring|e4 e5 Nf3 Nc6 d4 exd4 c3 dxc3 Nxc3 Bb4 Bc4 d6|Un pedone per aprire linee: il Bianco sviluppa con tempo e mira a f7.
C47|w|1|Quattro cavalli|Variante spagnola|e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6|Simmetria e sviluppo naturale: ottima per imparare i principi dell'apertura.
C47|w|1|Quattro cavalli|Variante scozzese|e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 Bb4 Nxc6 bxc6 Bd3 d5 exd5 cxd5|Il centro si apre in una posizione ordinata, con piani chiari per entrambi.
C48|b|2|Quattro cavalli|Variante Rubinstein|e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Nd4 Nxd4 exd4 e5 dxc3 exf6 Qxf6|Il Nero rompe la simmetria con il salto in d4 e risolve tutti i problemi.
C47|w|3|Quattro cavalli|Gambetto Halloween|e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5 Nxe5 d4 Ng6 e5 Ng8 Bc4 d5 Bxd5 c6|Un cavallo intero per il centro e lo sviluppo: non è corretta, ma nelle partite veloci fa paura.
C42|b|1|Difesa russa|Linea classica|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7|Invece di difendere e5 il Nero attacca e4. Attenzione: prima d6, poi si riprende il pedone.
C42|w|2|Difesa russa|Attacco Nimzowitsch|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Nc3 Nxc3 dxc3 Be7 Be3 O-O Qd2 Nd7 O-O-O|Il Bianco arrocca lungo e attacca, evitando la simmetria della linea principale.
C43|w|2|Difesa russa|Attacco Steinitz|e4 e5 Nf3 Nf6 d4 Nxe4 Bd3 d5 Nxe5 Nd7 Nxd7 Bxd7 O-O Bd6|Subito d4: pezzi liberi e un centro simmetrico dove conta l'iniziativa.
C41|b|1|Philidor|Linea di Hanham|e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O|Una struttura compatta: il Nero sostiene e5 e aspetta. Un po' stretta, ma difficile da sfondare.
C41|w|1|Philidor|Variante di cambio|e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7 Bf4 O-O Qd2|Il Nero rinuncia al centro per sviluppare in fretta; il Bianco ha più spazio.
C33|w|2|Gambetto di re|Accettato, gambetto d'alfiere|e4 e5 f4 exf4 Bc4 Nf6 Nc3 c6 d4 Bb4|L'apertura romantica: un pedone per la colonna f e il centro. Qui l'alfiere esce prima del cavallo.
C34|b|2|Gambetto di re|Accettato, difesa Fischer|e4 e5 f4 exf4 Nf3 d6 d4 g5 h4 g4 Ng1 Bh6|Il Nero tiene il pedone in più controllando prima la casa e5: l'idea di Bobby Fischer.
C37|w|3|Gambetto di re|Gambetto Muzio|e4 e5 f4 exf4 Nf3 g5 Bc4 g4 O-O gxf3 Qxf3 Qf6 e5 Qxe5|Un cavallo intero sacrificato per l'attacco lungo la colonna f. Spettacolo puro.
C36|b|2|Gambetto di re|Difesa moderna|e4 e5 f4 exf4 Nf3 d5 exd5 Nf6 Bc4 Nxd5 O-O Be7|Il Nero restituisce il pedone e apre il gioco: la via più semplice contro il gambetto.
C30|b|1|Gambetto di re|Rifiutato|e4 e5 f4 Bc5 Nf3 d6 c3 Nf6 d4 exd4 cxd4 Bb4+|Il Nero non prende: l'alfiere in c5 impedisce l'arrocco e disturba tutto il piano bianco.
C31|b|3|Gambetto di re|Controgambetto Falkbeer|e4 e5 f4 d5 exd5 e4 d3 Nf6 dxe4 Nxe4 Nf3 Bc5|Al gambetto si risponde con un gambetto: il pedone in e4 toglie il respiro al Bianco.
C25|w|1|Viennese|Con alfiere in c4|e4 e5 Nc3 Nf6 Bc4 Nc6 d3 Bb4 Ne2 d5 exd5 Nxd5|Come il gambetto di re, ma preparata: il cavallo in c3 difende e4 prima di spingere.
C29|w|2|Viennese|Gambetto viennese|e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3|Il pedone f avanza con e4 già protetto. Se il Nero prende in f4, la spinta e5 è molto forte.
C27|b|3|Viennese|Variante Frankenstein-Dracula|e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6 Nb5 g6 Qf3 f5 Qd5 Qe7|Il nome dice tutto: torri e pezzi presi da una parte e dall'altra. Da sapere a memoria.
C21|w|2|Partita del centro|Gambetto danese|e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2 d5 Bxd5 Nf6|Due pedoni per due alfieri che spazzano la scacchiera. Il Nero si salva restituendo con d5.
C22|w|1|Partita del centro|Linea principale|e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6 Nc3 Bb4 Bd2 O-O O-O-O|La donna esce presto ma si piazza bene in e3: arrocco lungo e attacco.
C23|w|1|Partita d'alfiere|Linea classica|e4 e5 Bc4 Nf6 d3 c6 Nf3 d5 Bb3 Bd6|L'alfiere prima del cavallo: si evita la difesa russa e si tiene aperta la spinta f4.
C20|b|1|Trappole da principianti|Contro il matto del barbiere|e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 Ne2 Bg7|La donna e l'alfiere guardano f7: basta g6 al momento giusto, poi il Nero sviluppa con tempo.
C40|b|3|Gambetto lettone|Linea principale|e4 e5 Nf3 f5 Nxe5 Qf6 d4 d6 Nc4 fxe4 Nc3 Qg6|Rischioso ma pieno di trappole: il Nero gioca un gambetto di re a colori invertiti.
B90|b|2|Siciliana|Najdorf, attacco inglese|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O|L'arma di Fischer e Kasparov. Con a6 il Nero toglie b5 ai pezzi bianchi e prepara l'espansione sull'ala di donna.
B96|w|3|Siciliana|Najdorf, 6.Ag5|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7|La linea più aggressiva contro la Najdorf: arrocchi opposti e corsa all'attacco.
B92|w|2|Siciliana|Najdorf, 6.Ae2|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O Be3 Be6|La via posizionale: il Bianco punta alla casa d5 invece che al re.
B76|w|3|Siciliana|Dragone, attacco jugoslavo|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8|Arrocchi opposti e attacchi a tempo: h4-h5 contro la colonna c. Chi arriva prima vince.
B70|b|2|Siciliana|Dragone, linea classica|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 O-O O-O Be3 Nc6 Nb3 Be6|L'alfiere in g7 è il cuore del Dragone: guarda fino in a1 e sostiene il gioco sull'ala di donna.
B35|b|2|Siciliana|Dragone accelerato|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 Bc4 O-O Bb3 d6|Il Nero arriva in fianchetto senza d6, così può spingere d5 in un colpo solo.
B38|w|2|Siciliana|Legatura Maróczy|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4 Bg7 Be3 Nf6 Nc3 O-O Be2 d6 O-O Bd7|I pedoni in c4 ed e4 impediscono d5: spazio e pazienza contro il Dragone accelerato.
B33|b|3|Siciliana|Sveshnikov|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Bxf6 gxf6 Nd5 f5|Il Nero accetta un buco in d5 in cambio di attività e della coppia degli alfieri. Molto moderna.
B32|b|2|Siciliana|Kalashnikov|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 c4 Be7 N1c3 a6 Na3 Be6|Cugina della Sveshnikov, con meno teoria: spinta e5 immediata e gioco sulle case scure.
B56|b|2|Siciliana|Classica|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 Be7 O-O-O O-O|Sviluppo naturale dei due cavalli: il Nero tiene aperte molte strutture.
B80|b|2|Siciliana|Scheveningen|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 Be2 Be7 O-O O-O f4 Nc6 Be3 a6|Il piccolo centro d6-e6: elastico, difficile da attaccare, pronto a scattare con d5.
B81|w|3|Siciliana|Attacco Keres|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 g4 h6 h4 Nc6 Rg1 h5|Contro la Scheveningen il Bianco si lancia subito con g4 per scacciare il cavallo f6.
B41|b|2|Siciliana|Kan|e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Nf6 O-O Qc7 Qe2 d6 c4 g6|Massima flessibilità: il Nero ritarda lo sviluppo dei pezzi per scegliere la struttura giusta.
B48|b|2|Siciliana|Taimanov|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6 O-O-O Bb4|Cavallo in c6 e donna in c7: controllo di e5 e alfiere libero di uscire in b4.
B40|b|3|Siciliana|Quattro cavalli|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Ndb5 Bb4 a3 Bxc3+ Nxc3 d5 exd5 exd5|Il Nero cede la coppia degli alfieri per sviluppo e un pedone centrale isolato ma attivo.
B22|w|1|Siciliana|Alapin|e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4 Nb6 Bb5|Con c3 il Bianco prepara d4 e un centro di pedoni: meno teoria e idee chiare.
B22|b|1|Siciliana|Alapin con d5|e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 e6 Bd3 Nc6 O-O Be7|La donna può uscire presto perché il cavallo bianco non ha la casa c3.
B23|w|1|Siciliana|Chiusa|e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 Be3 e6 Qd2 Nge7|Niente d4: fianchetto, pezzi dietro ai pedoni e poi attacco sull'ala di re con f4.
B23|w|2|Siciliana|Attacco Grand Prix|e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6 f5 Nge7|Il pedone f si lancia contro il re nero: attacco diretto e facile da capire.
B21|w|2|Siciliana|Gambetto Smith-Morra|e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6 O-O Nf6 Qe2 Be7 Rd1|Un pedone per linee aperte e pezzi attivi: torri su c e d, donna in e2.
B51|w|1|Siciliana|Variante di Mosca|e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nf6 Re1 Nc6 c3 e6|Lo scacco in b5 cambia un pezzo e porta a posizioni sane, senza la teoria della Najdorf.
B31|w|2|Siciliana|Rossolimo|e4 c5 Nf3 Nc6 Bb5 g6 Bxc6 dxc6 d3 Bg7 h3 Nf6 Nc3 O-O|Il Bianco cede l'alfiere per rovinare i pedoni neri, poi gioca lentamente.
B27|b|2|Siciliana|Iperaccelerata|e4 c5 Nf3 g6 d4 cxd4 Nxd4 Nc6 c4 Nf6 Nc3 d6 Be2 Nxd4 Qxd4 Bg7|Fianchetto immediato: il Nero evita la Rossolimo ma concede la legatura.
B44|b|3|Siciliana|Riccio|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nb5 d6 c4 Nf6 N1c3 a6 Na3 Be7 Be2 O-O O-O b6|Pedoni in a6, b6, d6, e6: una tana da cui scattare con b5 o d5 quando il Bianco si distrae.
C02|w|1|Francese|Variante di spinta|e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4 cxd4 cxd4 Nf5|Il Bianco prende spazio con e5; il Nero attacca la base della catena in d4. La lezione classica sui pedoni.
C01|w|1|Francese|Variante di cambio|e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5 Bg4|Centro simmetrico e alfiere nero finalmente libero: tranquilla, buona per imparare.
C18|b|3|Francese|Winawer|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4|Il Nero cede l'alfiere buono per rovinare i pedoni e attaccare il centro. Tagliente per entrambi.
C11|b|2|Francese|Classica Steinitz|e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3 cxd4 Nxd4 Bc5|Catena lunga del Bianco, contrattacco del Nero in c5 e su d4.
C14|w|2|Francese|Classica con Ag5|e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4 a6 Nf3 c5|Si cambia l'alfiere delle case scure: il Bianco ha spazio, il Nero rompe con c5 e f6.
C13|w|3|Francese|Attacco Alekhine-Chatard|e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 h4 Bxg5 hxg5 Qxg5 Nh3 Qe7 Nf4|Un pedone in h4 per aprire la colonna h davanti all'arrocco nero.
C07|w|2|Francese|Tarrasch|e4 e6 d4 d5 Nd2 c5 exd5 Qxd5 Ngf3 cxd4 Bc4 Qd6 O-O Nf6 Nb3 Nc6|Il cavallo in d2 evita l'inchiodatura della Winawer; il Bianco cerca un vantaggio duraturo.
C05|b|2|Francese|Tarrasch chiusa|e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6|Il Nero colpisce la catena da entrambi i lati: c5 e f6.
C10|b|1|Francese|Rubinstein|e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6 Bd3 c5|Il Nero scioglie la tensione e sviluppa senza debolezze: la Francese più semplice.
C00|w|1|Francese|Attacco indiano di re|e4 e6 d3 d5 Nd2 Nf6 Ngf3 c5 g3 Nc6 Bg2 Be7 O-O O-O Re1|Uno schema che va bene contro quasi tutto: fianchetto, e5 e pezzi verso il re nero.
B18|b|1|Caro-Kann|Classica|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6|Solida come la Francese, ma con l'alfiere campo chiaro già fuori dalla catena.
B12|w|2|Caro-Kann|Variante di spinta|e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nd7 O-O Ne7|Spazio al Bianco; il Nero sviluppa l'alfiere e colpisce con c5. È la linea più giocata oggi.
B12|w|3|Caro-Kann|Spinta, attacco Short|e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4 Bg6 Nge2 c5 h4 h5|Il Bianco insegue l'alfiere con i pedoni: aggressiva e piena di tattica.
B13|w|1|Caro-Kann|Variante di cambio|e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7|Struttura stabile e un piano semplice: cavallo in e5 e pressione sull'ala di re.
B14|w|2|Caro-Kann|Attacco Panov|e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Bb4 cxd5 Nxd5 Bd2 Nc6|Pedone isolato in d4 in cambio di attività: idee da gambetto di donna.
B17|b|2|Caro-Kann|Variante Karpov|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6 Bc4 Bf5|Il cavallo prepara Cf6 senza rovinare i pedoni. Da non cadere nel matto affogato in d6.
B15|b|2|Caro-Kann|Variante Tartakower|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6 c3 Bd6 Bd3 O-O Ne2 Re8|Il Nero accetta i pedoni doppi in cambio di un arrocco solido e della colonna e.
B11|w|1|Caro-Kann|Due cavalli|e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 d4 Nf6 Bd3 dxe4 Nxe4|Sviluppo rapido e coppia degli alfieri, senza impegnare subito il pedone d.
B01|b|1|Scandinava|Donna in a5|e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6|Il Nero apre subito il centro. La donna in a5 è sicura e il resto si sviluppa da solo.
B01|b|2|Scandinava|Donna in d6|e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6 g3 Bg4 Bg2 Nc6|Versione moderna: la donna guarda il centro e prepara l'arrocco lungo.
B01|b|2|Scandinava|Con Cf6|e4 d5 exd5 Nf6 d4 Nxd5 Nf3 g6 c4 Nb6 Nc3 Bg7 h3 O-O|Il Nero riprende col cavallo e attacca il centro bianco da lontano.
B01|b|3|Scandinava|Gambetto islandese|e4 d5 exd5 Nf6 c4 e6 dxe6 Bxe6 Nf3 Qe7 Qe2 Nc6|Un pedone per sviluppo lampo e colonna e aperta.
B07|b|1|Pirc|Linea classica|e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6 a4 Nbd7|Il Nero lascia il centro al Bianco per attaccarlo dopo, con c5 o e5.
B09|w|2|Pirc|Attacco austriaco|e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Nc6 O-O e5|Tre pedoni al centro e un'idea sola: e5 e attacco. La prova più severa per la Pirc.
B07|w|1|Pirc|Attacco 150|e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5 O-O-O Nbd7|Alfiere in e3, donna in d2, Ah6 e pedone h: un attacco facile da imparare.
B06|b|1|Moderna|Linea principale|e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2 b5 f3 Nd7|Fianchetto immediato e massima elasticità: il Nero sceglie il piano a seconda del Bianco.
B06|w|2|Moderna|Tre pedoni|e4 g6 d4 Bg7 Nc3 d6 f4 Nf6 Nf3 O-O Be3 b6|Il Bianco occupa tutto e chiede al Nero di dimostrare che il centro è debole.
B03|b|2|Alekhine|Quattro pedoni|e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4 dxe5 fxe5 Nc6 Be3 Bf5 Nc3 e6|Il cavallo provoca i pedoni ad avanzare: poi diventano bersagli.
B04|b|1|Alekhine|Variante moderna|e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7 h3 Bh5 c4 Nb6|Il Bianco si accontenta di un piccolo vantaggio di spazio, il Nero sviluppa con calma.
B02|w|1|Alekhine|Variante di cambio|e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6 cxd6 Nc3 g6 Be3 Bg7 Rc1 O-O|Una struttura chiara con un pedone in più al centro per il Bianco.
B00|b|2|Difese insolite|Nimzowitsch|e4 Nc6 d4 d5 e5 Bf5 c3 e6 Nf3 Nge7|Il cavallo in c6 invita il Bianco al centro: fuori dai sentieri battuti già alla prima mossa.
B00|b|2|Difese insolite|Owen|e4 b6 d4 Bb7 Bd3 e6 Nf3 c5 c3 Nf6 Qe2 Be7|Fianchetto di donna contro e4: provocatoria, punta alla pressione su e4.
D30|w|1|Gambetto di donna|Rifiutato, ortodosso|d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6|Il classico dei classici: il Bianco preme su d5, il Nero tiene e libera l'alfiere c8 con b6.
D37|w|2|Gambetto di donna|Rifiutato con Af4|d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3 c5 dxc5 Bxc5 Qc2 Nc6|L'alfiere in f4 invece che in g5: la scelta più moderna.
D35|w|1|Gambetto di donna|Variante di cambio|d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 c6 Bd3 Nbd7 Qc2 O-O|Struttura Carlsbad: il Bianco avanza b4-b5 per creare una debolezza. Il famoso attacco di minoranza.
D53|b|2|Gambetto di donna|Difesa Lasker|d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 Ne4 Bxe7 Qxe7|Il salto in e4 cambia i pezzi e toglie peso alla posizione: la ricetta della semplicità.
D32|b|2|Gambetto di donna|Difesa Tarrasch|d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O|Il Nero accetta il pedone isolato in cambio di pezzi liberi.
D34|b|2|Gambetto di donna|Semi-Tarrasch|d4 d5 c4 e6 Nc3 Nf6 Nf3 c5 cxd5 Nxd5 e4 Nxc3 bxc3 cxd4 cxd4 Bb4+|Si riprende col cavallo: il Bianco ha il centro, il Nero semplifica.
D43|b|2|Gambetto di donna|Trappola dell'elefante|d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Kxd8|Se il Bianco prende in d5 perde un pezzo: il cavallo non era inchiodato davvero.
D20|w|1|Gambetto di donna|Accettato, linea classica|d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Bb3 Nc6|Il Nero prende, il Bianco riprende con calma e resta con un po' più di spazio.
D20|w|2|Gambetto di donna|Accettato con e4|d4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6 O-O Be6 Bxe6 fxe6|Tutto il centro subito. Il Nero deve rispondere con e5 o con attività immediata.
D08|b|3|Gambetto di donna|Controgambetto Albin|d4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Nge7 Bg2 Ng6|Il pedone in d4 dà fastidio a tutti. Se il Bianco gioca e3 troppo presto cade in una trappola.
D07|b|3|Gambetto di donna|Difesa Chigorin|d4 d5 c4 Nc6 Nc3 dxc4 Nf3 Nf6 e4 Bg4 Be3 e6|Pezzi invece di pedoni: il Nero sviluppa in fretta e attacca d4.
D15|b|1|Slava|Linea principale|d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O|Il pedone c6 sostiene d5 senza chiudere l'alfiere c8.
D10|w|1|Slava|Variante di cambio|d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3 Bf5 Nf3 e6|Simmetrica e solida: conta la mossa in più del Bianco.
D11|b|2|Slava|Con a6|d4 d5 c4 c6 Nf3 Nf6 Nc3 a6 e3 b5 b3 Bg4 Be2 e6|La Chebanenko: il Nero prepara b5 e aspetta di sapere dove mettere l'alfiere.
D45|b|2|Semi-slava|Merano|d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3 Bb7|Il Nero prende in c4 al momento giusto e si espande con b5 e c5.
D44|b|3|Semi-slava|Variante Botvinnik|d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 dxc4 e4 b5 e5 h6 Bh4 g5 Nxg5 hxg5 Bxg5 Nbd7|Una delle linee più complicate che esistano: pezzi appesi dappertutto.
D43|b|2|Semi-slava|Variante di Mosca|d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 h6 Bxf6 Qxf6 e3 Nd7 Bd3 dxc4 Bxc4 g6|Il Nero ottiene la coppia degli alfieri, il Bianco spazio e sviluppo.
E20|b|2|Nimzo-indiana|Classica con Dc2|d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 d5 Nf3 dxc4 Qxc4 b6|Il Nero controlla e4 con i pezzi e cede l'alfiere per il cavallo; il Bianco evita i pedoni doppi.
E46|w|2|Nimzo-indiana|Rubinstein|d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4|Sviluppo naturale: il Bianco accetta i pedoni doppi per la coppia degli alfieri.
E26|w|3|Nimzo-indiana|Sämisch|d4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3+ bxc3 c5 e3 Nc6 Bd3 O-O Ne2 b6|Il Bianco costringe al cambio e punta su un centro mobile e l'attacco al re.
E12|b|1|Indiana di donna|Linea principale|d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O Nc3 Ne4|Alfiere in b7 e controllo di e4: una difesa sana, senza debolezze.
E15|b|2|Indiana di donna|Con Aa6|d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7 Bg2 c6|L'alfiere attacca c4 e obbliga il Bianco a una piccola concessione.
E11|b|1|Bogo-indiana|Linea principale|d4 Nf6 c4 e6 Nf3 Bb4+ Bd2 Qe7 g3 Nc6 Bg2 Bxd2+ Nbxd2 d6|Scacco, cambio e poi e5: semplice da ricordare.
E04|w|2|Catalana|Aperta|d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 Be7 O-O O-O Qc2 a6 Qxc4 b5 Qc2 Bb7|L'alfiere in g2 preme per tutta la partita sull'ala di donna nera.
E06|w|2|Catalana|Chiusa|d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O Nbd7 Qc2 c6 Nbd2 b6|Pressione lenta: prima si completa lo sviluppo, poi si spinge e4.
E97|b|2|Est-indiana|Classica, Mar del Plata|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7|Il Bianco avanza sull'ala di donna, il Nero attacca il re con f5, f4 e g5.
E80|w|2|Est-indiana|Sämisch|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 Nge2 c6 Qd2 Nbd7|Il pedone in f3 blinda il centro e prepara l'arrocco lungo con attacco.
E76|w|3|Est-indiana|Quattro pedoni|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 cxd5 Re8|Quattro pedoni al centro: o schiacciano il Nero o crollano tutti insieme.
E62|w|1|Est-indiana|Fianchetto|d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 c6|La risposta più tranquilla: l'alfiere in g2 smorza gli attacchi neri.
D85|b|3|Grünfeld|Variante di cambio|d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Bc4 c5 Ne2 Nc6 Be3 O-O|Il Nero regala il centro e poi lo bombarda con c5 e l'alfiere in g7.
D97|b|3|Grünfeld|Variante russa|d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3 dxc4 Qxc4 O-O e4 a6 Be2 b5|La donna bianca esce presto per tenere il centro; il Nero la insegue.
D91|w|2|Grünfeld|Con Ag5|d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Bg5 Ne4 Bh4 Nxc3 bxc3 dxc4 e3 Be6|Il Bianco evita la teoria pesante e tiene una posizione comoda.
A57|b|2|Benoni|Gambetto Benko|d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 g6 Nc3 Bxa6 e4 Bxf1 Kxf1 d6|Un pedone per le colonne a e b aperte: pressione fino al finale.
A60|b|3|Benoni|Moderna|d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2 O-O O-O Re8|Sbilanciata: maggioranza nera sull'ala di donna, maggioranza bianca al centro.
A56|b|2|Benoni|Ceca|d4 Nf6 c4 c5 d5 e5 Nc3 d6 e4 Be7 Nf3 O-O Be2 Ne8|Centro chiuso a doppia mandata: il Nero manovra e prepara f5.
A52|b|2|Gambetto Budapest|Linea principale|d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 e3 Ngxe5|Sorpresa alla seconda mossa. Il Nero quasi sempre riprende il pedone in e5.
A52|b|3|Gambetto Budapest|Fajarowicz|d4 Nf6 c4 e5 dxe5 Ne4 Nf3 Bb4+ Nbd2 Nc6 a3 Bxd2+ Bxd2 Nxd2 Qxd2 Qe7|Versione da trappole: il cavallo in e4 minaccia più di quanto sembri.
A80|b|2|Olandese|Stonewall|d4 f5 g3 Nf6 Bg2 e6 Nf3 d5 O-O Bd6 c4 c6 b3 Qe7|Muro in c6-d5-e6-f5: controllo di e4 e attacco sul re. L'alfiere c8 è il prezzo.
A87|b|2|Olandese|Leningrado|d4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6 Nc3 Qe8|Olandese con il fianchetto: l'idea è e5 e gioco attivo sull'ala di re.
A96|b|1|Olandese|Classica|d4 f5 c4 Nf6 g3 e6 Bg2 Be7 Nf3 O-O O-O d6 Nc3 a5|Struttura elastica d6-e6: il Nero prepara e5.
A83|w|3|Olandese|Gambetto Staunton|d4 f5 e4 fxe4 Nc3 Nf6 Bg5 Nc6 d5 Ne5 Qd4 Nf7|Un pedone per punire l'indebolimento dell'ala di re.
D02|w|1|Sistema di Londra|Linea principale|d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3|Lo stesso schema contro quasi tutto: alfiere in f4, piramide di pedoni e3-d4-c3. Perfetto per iniziare.
A46|w|1|Sistema di Londra|Contro il fianchetto|d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 Nbd7 O-O|Contro l'Est-indiana si gioca allo stesso modo: solido e senza sorprese.
A45|w|2|Sistema di Londra|Attacco Jobava|d4 Nf6 Nc3 d5 Bf4 e6 Nb5 Na6 e3 c6 Nc3 Nc7|Versione aggressiva: cavallo in c3 con minaccia in b5 e arrocco lungo.
D05|w|1|Sistema Colle|Linea principale|d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6 O-O O-O dxc5 Bxc5 e4|Sviluppo dietro ai pedoni e poi e4: il centro si apre quando tutto è pronto.
D05|w|1|Sistema Colle|Zukertort|d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 b3 Nc6 O-O Bd6 Bb2 O-O Nbd2 Qe7|Con l'alfiere in b2 il Bianco mira a e5 e al re nero.
A45|w|2|Attacco Trompowsky|Linea principale|d4 Nf6 Bg5 Ne4 Bf4 c5 f3 Qa5+ c3 Nf6 Nd2 cxd4 Nb3 Qb6|L'alfiere esce alla seconda mossa e chiede subito al Nero cosa vuole fare.
A45|w|1|Attacco Trompowsky|Con d5|d4 Nf6 Bg5 d5 Bxf6 exf6 e3 Bd6 g3 c6 Bg2 f5|Pedoni doppi per il Nero, gioco semplice per il Bianco.
A48|w|1|Attacco Torre|Linea principale|d4 Nf6 Nf3 e6 Bg5 c5 e3 Be7 Nbd2 d5 c3 Nc6 Bd3 O-O|Schema solido con l'alfiere fuori dalla catena e attacco sull'ala di re.
D01|w|2|Attacco Veresov|Linea principale|d4 d5 Nc3 Nf6 Bg5 Nbd7 Nf3 g6 e3 Bg7 Bd3 O-O O-O c5|Una spagnola di donna: pezzi fuori in fretta e idea e4.
D00|w|3|Gambetto Blackmar-Diemer|Linea principale|d4 d5 e4 dxe4 Nc3 Nf6 f3 exf3 Nxf3 e6 Bg5 Be7 Bd3 Nc6|Un pedone per attaccare: colonna f aperta e pezzi puntati sul re.
A40|b|2|Difese insolite|Englund|d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4 Rb1 Qa3|Gambetto scorretto ma pieno di trappole: vale la pena saperlo affrontare col Bianco.
A40|b|1|Difese insolite|Polacca|d4 b5 e4 Bb7 Bd3 e6 Nf3 a6 O-O c5 c3 Nf6 Re1 d5|Spinta in b5 alla prima mossa: spazio sull'ala di donna in cambio del centro.
A43|b|1|Benoni|Antica|d4 c5 d5 e5 e4 d6 Nc3 Be7 Nf3 Nf6 Be2 O-O|Centro subito chiuso: conta manovrare, non calcolare.
A20|w|1|Inglese|Siciliana rovesciata|c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7|Una Siciliana a colori invertiti con un tempo in più per il Bianco.
A28|w|2|Inglese|Quattro cavalli|c4 e5 Nc3 Nf6 Nf3 Nc6 g3 Bb4 Bg2 O-O O-O e4 Ng5 Bxc3 bxc3 Re8|Lotta attorno alla casa e4 con l'alfiere campo chiaro protagonista.
A34|w|2|Inglese|Simmetrica|c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 e6 O-O Nge7 d3 O-O|Entrambi in fianchetto: chi rompe per primo la simmetria?
A30|b|2|Inglese|Riccio|c4 c5 Nf3 Nf6 Nc3 e6 g3 b6 Bg2 Bb7 O-O Be7 d4 cxd4 Qxd4 d6|Il Nero si chiude a riccio e aspetta il momento di d5 o b5.
A15|w|2|Inglese|Anglo-indiana con e4|c4 Nf6 Nc3 e6 e4 d5 e5 d4 exf6 dxc3 bxc3 Qxf6 d4 e5|Il Bianco prova a impedire la Nimzo-indiana con una spinta energica.
A10|w|1|Inglese|Sistema Botvinnik|c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7 e4 d6 Nge2 Nge7 d3 O-O O-O|Pedoni in c4, d3, e4: presa salda su d5 e poi attacco su entrambi i lati.
A09|w|1|Réti|Linea principale|Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O b3 c5 Bb2 Nc6|Il centro si attacca da lontano, con i due alfieri in fianchetto.
A09|b|2|Réti|Accettata|Nf3 d5 c4 dxc4 e3 Nf6 Bxc4 e6 O-O c5 b3 a6 Bb2 b5|Il Nero prende in c4 e si espande sull'ala di donna.
A07|w|1|Attacco indiano di re|Schema base|Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4 d3 Nbd7 Nbd2 e5 e4 Be7|Lo stesso ordine contro tutto: cavallo, fianchetto, arrocco, d3 ed e4.
A08|w|2|Attacco indiano di re|Contro la Francese|Nf3 d5 g3 c5 Bg2 Nc6 O-O e6 d3 Nf6 Nbd2 Be7 e4 O-O Re1 b5 e5 Nd7|Il pedone in e5 taglia la scacchiera: tutti i pezzi bianchi vanno verso h7.
A04|w|1|Réti|Trasposizione al fianchetto|Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 e4 c5|Nessuno scopre le carte: la partita comincia dopo l'arrocco.
A02|w|1|Bird|Linea principale|f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O O-O d3 c5|Un'Olandese a colori invertiti: controllo di e5 e attacco sull'ala di re.
A02|b|2|Bird|Gambetto From|f4 e5 fxe5 d6 exd6 Bxd6 Nf3 g5 d4 g4 Ne5 Bxe5 dxe5 Qxd1+|Il Nero punisce f4 con un gambetto: attenzione al matto in g3.
A01|w|1|Larsen|Linea principale|b3 e5 Bb2 Nc6 e3 d5 Bb5 Bd6 f4 Qh4+ g3 Qe7|L'alfiere in b2 guarda tutta la diagonale: fuori teoria ma sensata.
A00|w|2|Aperture insolite|Sokolsky|b4 e5 Bb2 Bxb4 Bxe5 Nf6 c4 O-O Nf3 Nc6 Bb2 d5|Il pedone b apre la strada all'alfiere: si scambia un pedone laterale con uno centrale.
A00|w|3|Aperture insolite|Grob|g4 d5 Bg2 Bxg4 c4 c6 cxd5 cxd5 Qb3 Nf6 Qxb7 Nbd7|Stravagante e rischiosa: buona per sorprendere, non per imparare.
A00|w|1|Aperture insolite|Van 't Kruijs|e3 d5 d4 Nf6 Nf3 e6 c4 Be7 Nc3 O-O|Modesta ma flessibile: spesso rientra in altre aperture.
C44|w|1|Ponziani|Linea principale|e4 e5 Nf3 Nc6 c3 Nf6 d4 Nxe4 d5 Ne7 Nxe5 Ng6 Nxg6 hxg6|Come la Spagnola, ma preparando subito d4. Antica e piena di trappole.
C40|b|3|Gambetto elefante|Linea principale|e4 e5 Nf3 d5 exd5 Bd6 d4 e4 Ne5 Nf6 Nc3 O-O|Contrattacco immediato in d5: rischioso ma fastidioso.
B08|w|1|Pirc|Con h3|e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 h3 O-O Be3 c6 a4 d5|Il Bianco toglie la casa g4 all'alfiere e gioca al centro.
C15|w|2|Francese|Winawer, con Ce2|e4 e6 d4 d5 Nc3 Bb4 Ne2 dxe4 a3 Be7 Nxe4 Nf6 N2g3 O-O|Il Bianco evita i pedoni doppi e il caos della linea principale.
C12|b|3|Francese|MacCutcheon|e4 e6 d4 d5 Nc3 Nf6 Bg5 Bb4 e5 h6 Bd2 Bxc3 bxc3 Ne4 Qg4 g6|Il Nero contrattacca invece di difendersi: teoria affilata.
B10|b|1|Caro-Kann|Attacco accelerato|e4 c6 c4 d5 exd5 cxd5 cxd5 Nf6 Nc3 Nxd5 Nf3 Nc6 d4 Bg4|Il Bianco colpisce subito d5; il Nero riprende col cavallo e sviluppa.
D94|b|2|Grünfeld|Variante chiusa|d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 e3 O-O Be2 c5 dxc5 dxc4 Bxc4 Qa5|Il Bianco gioca con prudenza, il Nero ottiene parità con c5.
E60|b|1|Est-indiana|Contro il sistema con e3|d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 c3 Nbd7 Nbd2 e5|Anche contro gli schemi tranquilli l'idea resta e5.
E70|w|2|Est-indiana|Variante Averbakh|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5 e6 Qd2 exd5 exd5 Re8|L'alfiere in g5 rende più difficile la spinta e5.
E91|b|3|Est-indiana|Con Ca6|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Na6 Be3 Ng4 Bg5 Qe8|Il cavallo va verso c5: alternativa meno studiata al Mar del Plata.
D31|w|3|Semi-slava|Gambetto Marshall|d4 d5 c4 e6 Nc3 c6 e4 dxe4 Nxe4 Bb4+ Bd2 Qxd4 Bxb4 Qxe4+ Be2 Na6|Pedone per iniziativa: gli alfieri bianchi comandano le case scure.
A85|w|2|Olandese|Con Cc3 e Ag5|d4 f5 Nc3 Nf6 Bg5 d5 Bxf6 exf6 e3 c6 Bd3 Be6 Qf3 Qd7|Il Bianco rovina i pedoni neri e gioca contro le case deboli.
C46|w|1|Tre cavalli|Linea principale|e4 e5 Nf3 Nc6 Nc3 g6 d4 exd4 Nxd4 Bg7 Be3 Nf6 Be2 O-O|Il Nero sceglie il fianchetto: somiglia a una Siciliana Dragone.
`;
