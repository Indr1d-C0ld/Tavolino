import { subscribe, unsubscribe } from "node:diagnostics_channel";
import type { Server } from "node:http";
import { definePlugin } from "nitro";
import type { DbGlobal } from "@/lib/db";

/**
 * Spegnimento: al SIGTERM (o Ctrl+C) si lasciano finire le richieste, si chiude PGlite e si esce.
 *
 * Senza, il processo restava in piedi finché systemd non lo uccideva: Postgres tiene armato un
 * timer che dopo un recupero dal WAL si rinnova all'infinito, e un database mai chiuso il
 * recupero lo rifà a ogni avvio.
 *
 * Il server HTTP lo chiude già srvx, sullo stesso segnale: non accetta altro, aspetta le
 * richieste in corso e dopo 5 secondi stacca chi resta. Qui si aspetta soltanto che abbia
 * finito. L'hook `close` di Nitro sarebbe il posto giusto, ma il preset `node-server` non lo
 * chiama (3.0.260610-beta).
 *
 * È un plugin di Nitro, quindi c'è solo nell'app compilata: in sviluppo il segnale resta a
 * Vite. Di `db.ts` prende solo i tipi e lo stato su `globalThis`: importarlo ne metterebbe una
 * seconda copia nel server.
 */

/** Quanto si aspettano richieste e lavori; il resto sta comodo nei 20 secondi di systemd. */
const LIMITE = 10_000;

const PRIMA_RICHIESTA = "http.server.request.start";

export default definePlugin(() => {
  // Nitro non dà il server ai plugin: lo si prende dalla prima richiesta. Se non ne è mai
  // arrivata una non c'è nemmeno niente da aspettare.
  let server: Server | undefined;
  const conosci = (messaggio: unknown) => {
    server = (messaggio as { server: Server }).server;
    unsubscribe(PRIMA_RICHIESTA, conosci);
  };
  subscribe(PRIMA_RICHIESTA, conosci);

  let inCorso = false;
  const spegni = async () => {
    if (inCorso) return;
    inCorso = true;
    const stato = globalThis as DbGlobal;
    const richieste = new Promise<void>((ok) => (server ? server.once("close", ok) : ok()));
    // Chi finisce adesso la sua richiesta terrebbe aperta la connessione altri 5 secondi.
    setInterval(() => server?.closeIdleConnections(), 50);
    await Promise.race([
      richieste.then(() => Promise.allSettled(stato.__dbBackgroundWork__ ?? [])),
      new Promise((ok) => setTimeout(ok, LIMITE)),
    ]);
    try {
      // Un database che non si è aperto non è da chiudere: l'errore l'ha già scritto db.ts.
      const pg = await stato.__pgliteInstance__?.catch(() => undefined);
      await pg?.close();
    } catch (err) {
      console.error("[db] chiusura non riuscita:", err);
      process.exit(1);
    }
    process.exit(0);
  };
  process.on("SIGTERM", spegni);
  process.on("SIGINT", spegni);
});
