import { createMiddleware } from "@tanstack/react-start";

/**
 * Middleware delle funzioni server: blocca le richieste cross-site, mette in
 * `context.userId` l'id verificato dell'utente (account od ospite), registra
 * l'ultima attività e, in manutenzione, lascia passare solo l'admin.
 * Ogni query su dati personali va filtrata per `context.userId`.
 */
export const authMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  // Solo moduli `*.server` (o caricati dinamicamente) qui, così Vite non li porta nel browser.
  const { assertSameSiteRequest } = await import("./isolation.server");
  const { requireUser, requestMeta, ForbiddenError } = await import("./verify.server");
  const { readSettings } = await import("../server/settings");
  const { touchPresence } = await import("../server/access-log");
  assertSameSiteRequest();
  const user = await requireUser();
  if (!user.isAdmin && (await readSettings()).maintenance) {
    throw new ForbiddenError("Tavolino è in manutenzione: riprova più tardi.");
  }
  const meta = requestMeta();
  void touchPresence(user.id, meta.ip, meta.userAgent);
  return next({
    context: {
      userId: user.id,
      sessionId: user.sessionId,
      isAnonymous: user.isAnonymous,
      isAdmin: user.isAdmin,
    },
  });
});

/** Come `authMiddleware`, ma solo per l'admin: tutti gli altri ricevono 403. */
export const adminMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context }) => {
    if (!context.isAdmin) {
      const { ForbiddenError } = await import("./verify.server");
      throw new ForbiddenError();
    }
    return next();
  });
