import { createFileRoute } from "@tanstack/react-router";
import { dbSource } from "@/lib/db";
import { scriviCopia } from "@/lib/server/copia";

/**
 * Copia di sicurezza del database: POST /tavolino/api/copia, chiamata ogni notte da
 * `deploy/copie.mjs` (timer systemd `tavolino-copia`).
 *
 * Solo dalla macchina stessa, con la stessa regola di /tavolino/api/stato: ciò che passa dal
 * proxy ha X-Forwarded-For e riceve 404. I dati non escono di qui: la copia resta in una
 * cartella leggibile solo dal servizio, la risposta dice soltanto come si chiama.
 */
async function copia(request: Request): Promise<Response> {
  if (request.headers.has("x-forwarded-for") || request.headers.has("x-real-ip"))
    return new Response("Not Found", { status: 404 });
  if (dbSource !== "pglite")
    return Response.json({ errore: "I dati stanno su Postgres: usa pg_dump." }, { status: 409 });
  try {
    return Response.json(await scriviCopia(), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    console.error("[copia] non riuscita:", err);
    const errore = err instanceof Error ? err.message : String(err);
    return Response.json({ errore }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/copia")({
  server: { handlers: { POST: ({ request }) => copia(request) } },
});
