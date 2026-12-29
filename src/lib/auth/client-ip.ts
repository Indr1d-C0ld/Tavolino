/**
 * Indirizzo del visitatore dietro il proxy. Apache accoda l'indirizzo vero in fondo a
 * `X-Forwarded-For`: quello che viene prima, come `X-Real-IP`, lo scrive chi fa la richiesta
 * e può essere inventato. Vale quindi solo l'ultima voce.
 */
export function clientIp(headers: Headers | null | undefined): string | null {
  return headers?.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
}
