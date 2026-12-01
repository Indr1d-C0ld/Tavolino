#!/bin/bash
# Da lanciare SU BALTHASAR, una volta sola: sudo bash ~/Claude/balthasar-tavolino/installa-apache.sh
# Abilita il proxy Apache per https://timrouter.dns.army/tavolino/
set -euo pipefail
QUI="$(cd "$(dirname "$0")" && pwd)"
CONF=/etc/apache2/conf-available/tavolino.conf
if [ -f "$CONF" ]; then cp "$CONF" "$CONF.prima-di-aggiornamento"; fi
install -m 644 "$QUI/tavolino.conf" "$CONF"
a2enmod -q proxy proxy_http headers >/dev/null
a2enconf -q tavolino
apache2ctl configtest
systemctl reload apache2
echo "Fatto: https://timrouter.dns.army/tavolino/"
