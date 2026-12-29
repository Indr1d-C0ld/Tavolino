#!/bin/bash
# Da lanciare SU MELCHIOR, dalla cartella del progetto: bash deploy/pubblica.sh
# Compila Tavolino, lo copia su Balthasar e riavvia il servizio utente "tavolino".
# Al primo giro prepara anche cartella, segreto, account iniziali, servizio e copie notturne.
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=${TAVOLINO_HOST:-balthasar}
DEST='Claude/balthasar-tavolino'

echo "== Compilo"
npm run build >/dev/null
test -f .output/server/index.mjs

echo "== Preparo $HOST:~/$DEST"
ssh "$HOST" "mkdir -p ~/$DEST/app ~/$DEST/dati && chmod 700 ~/$DEST/dati"

# Segreto e variabili d'ambiente: creati una volta sola sul server, mai sovrascritti.
ssh "$HOST" "cd ~/$DEST && if [ ! -f tavolino.env ]; then umask 077; cat > tavolino.env <<ENV
NODE_ENV=production
HOST=127.0.0.1
PORT=8140
BETTER_AUTH_URL=https://timrouter.dns.army
BETTER_AUTH_SECRET=\$(openssl rand -hex 32)
PGLITE_DIR=\$HOME/$DEST/dati/pglite
TAVOLINO_ACCOUNT_FILE=\$HOME/$DEST/dati/account-iniziali.json
ENV
echo '   creato tavolino.env con un segreto nuovo'; fi"

# Account iniziali: copiati solo se sul server non ci sono ancora (il file resta fuori da git).
if [ -f .data/account-iniziali.json ] && ! ssh "$HOST" "test -f ~/$DEST/dati/account-iniziali.json"; then
  scp -q .data/account-iniziali.json "$HOST:$DEST/dati/account-iniziali.json"
  ssh "$HOST" "chmod 600 ~/$DEST/dati/account-iniziali.json"
  echo "   copiati gli account iniziali"
fi

echo "== Copio l'applicazione"
rsync -a --delete .output/ "$HOST:$DEST/app/"
scp -q deploy/tavolino.conf deploy/installa-apache.sh deploy/copie.mjs "$HOST:$DEST/"

echo "== Servizio"
scp -q deploy/tavolino.service deploy/tavolino-copia.service deploy/tavolino-copia.timer "$HOST:.config/systemd/user/"
ssh "$HOST" "systemctl --user daemon-reload && systemctl --user enable -q tavolino && systemctl --user restart tavolino && systemctl --user enable -q --now tavolino-copia.timer"

echo "== Controllo"
for i in $(seq 1 20); do
  if ssh "$HOST" "curl -fsS -o /dev/null http://127.0.0.1:8140/tavolino/login"; then
    echo "   Tavolino risponde su Balthasar (127.0.0.1:8140)."
    if ! ssh "$HOST" "test -f /etc/apache2/conf-enabled/tavolino.conf"; then
      echo "   Manca il proxy Apache: su Balthasar lancia"
      echo "   sudo bash ~/$DEST/installa-apache.sh"
    else
      echo "   Online: https://timrouter.dns.army/tavolino/"
    fi
    # La prima copia si fa subito: se qualcosa non va lo si scopre adesso, non la notte.
    if ! ssh "$HOST" "ls ~/$DEST/dati/copie/notturne/tavolino-*.tar.gz >/dev/null 2>&1"; then
      echo "== Prima copia di sicurezza"
      if ! ssh "$HOST" "systemctl --user start tavolino-copia"; then
        echo "!! Copia non riuscita: ssh $HOST journalctl --user -u tavolino-copia -n 20" >&2
        exit 1
      fi
      ssh "$HOST" "cd ~/$DEST && node copie.mjs elenco" | sed 's/^/   /'
    fi
    exit 0
  fi
  sleep 1
done
echo "!! Il servizio non risponde: ssh $HOST journalctl --user -u tavolino -n 50" >&2
exit 1
