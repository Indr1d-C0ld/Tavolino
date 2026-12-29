import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { readSettings } from "@/lib/server/settings";

/**
 * Stato del tavolo per il bot Telegram di Balthasar: GET /tavolino/api/stato.
 *
 * Solo dalla macchina stessa. Il servizio ascolta su 127.0.0.1 e tutto quel che
 * arriva da fuori passa dal proxy Apache, che aggiunge sempre X-Forwarded-For:
 * una richiesta senza quell'intestazione viene per forza da Balthasar. Da fuori
 * l'indirizzo risponde 404, come se non esistesse.
 */

declare const __TAVOLINO_BUILD__: { commit: string; built: string };

const startedAt = Date.now();

type Row = Record<string, unknown>;
const num = (v: unknown) => (v == null ? 0 : Number(v) || 0);

async function stato(request: Request): Promise<Response> {
  if (request.headers.has("x-forwarded-for") || request.headers.has("x-real-ip")) {
    return new Response("Not Found", { status: 404 });
  }
  const sql = await getSql();
  const [u] = await sql<Row>`select
      count(*) filter (where not coalesce("isAnonymous", false)) as account,
      count(*) filter (where coalesce("isAnonymous", false)) as ospiti,
      count(*) filter (where role = 'admin') as admin,
      count(*) filter (where coalesce(banned, false)) as esclusi
    from "user"`;
  const [p] =
    await sql<Row>`select count(*) as n from presence where last_seen > now() - interval '5 minutes'`;
  const [s] = await sql<Row>`select count(*) as n from session where "expiresAt" > now()`;
  const [g] = await sql<Row>`select count(*) as totali,
      count(*) filter (where rated and status = 'finished') as valutate,
      count(*) filter (where created_at::date = current_date) as oggi,
      count(*) filter (where status in ('playing', 'waiting')) as in_corso
    from games`;
  const [a] = await sql<Row>`select
      count(*) filter (where kind = 'accesso') as accessi,
      count(*) filter (where kind in ('fallito', 'tavolo fallito', 'tavolo bloccato')) as falliti
    from access_log where at > now() - interval '24 hours'`;
  const [ultima] =
    await sql<Row>`select white_name, black_name, mode, result, result_reason, finished_at
    from games where status = 'finished' and finished_at is not null order by finished_at desc limit 1`;
  const [capo] = await sql<Row>`select p.display_name, p.rating from profiles p
    left join "user" u on u.id = p.user_id
    where not coalesce(u."isAnonymous", false) order by p.rating desc limit 1`;
  const [e] = await sql<Row>`select count(*) filter (where ok) as risolti,
      count(*) filter (where ok and at::date = current_date) as oggi from puzzle_attempts`;
  const [o] = await sql<Row>`select count(distinct line_id) filter (where best_errors = 0) as linee,
      count(*) filter (where last_at::date = current_date) as oggi from opening_progress`;
  const regole = await readSettings();
  const body = {
    versione: typeof __TAVOLINO_BUILD__ === "undefined" ? null : __TAVOLINO_BUILD__,
    acceso_da_s: Math.round((Date.now() - startedAt) / 1000),
    database: process.env.DATABASE_URL?.trim() ? "postgres" : "pglite",
    giocatori: {
      account: num(u?.account),
      ospiti: num(u?.ospiti),
      admin: num(u?.admin),
      esclusi: num(u?.esclusi),
      collegati: num(p?.n),
      sessioni: num(s?.n),
    },
    partite: {
      totali: num(g?.totali),
      valutate: num(g?.valutate),
      oggi: num(g?.oggi),
      in_corso: num(g?.in_corso),
      ultima: ultima
        ? {
            bianco: String(ultima.white_name),
            nero: String(ultima.black_name),
            modo: String(ultima.mode),
            risultato: ultima.result == null ? null : String(ultima.result),
            motivo: ultima.result_reason == null ? null : String(ultima.result_reason),
            quando: new Date(ultima.finished_at as string).toISOString(),
          }
        : null,
    },
    allenamento: {
      enigmi_risolti: num(e?.risolti),
      enigmi_oggi: num(e?.oggi),
      aperture_imparate: num(o?.linee),
      aperture_oggi: num(o?.oggi),
    },
    accessi_24h: { riusciti: num(a?.accessi), falliti: num(a?.falliti) },
    primo_in_classifica: capo
      ? { nome: String(capo.display_name), punteggio: num(capo.rating) }
      : null,
    regolazioni: {
      iscrizioni: regole.registrations,
      ospiti: regole.guests,
      manutenzione: regole.maintenance,
      avviso: regole.banner || null,
    },
  };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/stato")({
  server: { handlers: { GET: ({ request }) => stato(request) } },
});
