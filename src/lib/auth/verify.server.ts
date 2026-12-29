import { getRequest } from "@tanstack/react-start/server";
import { clientIp } from "./client-ip";
import { auth, seeded } from "./server";

/** Lanciata quando una funzione server richiede un utente e la richiesta non ha sessione. */
export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "Riservato all'amministratore.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export type VerifiedUser = {
  id: string;
  sessionId: string | null;
  email: string | null;
  isAnonymous: boolean;
  isAdmin: boolean;
};

/** L'utente della sessione corrente (account od ospite), o null. */
export async function getSessionUser(): Promise<VerifiedUser | null> {
  await seeded;
  const request = getRequest();
  if (!request) return null;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return null;
  const u = session.user as {
    id: string;
    email?: string | null;
    isAnonymous?: boolean | null;
    role?: string | null;
  };
  return {
    id: u.id,
    sessionId: session.session?.id ?? null,
    email: u.email ?? null,
    isAnonymous: Boolean(u.isAnonymous),
    isAdmin: (u.role ?? "").split(",").includes("admin"),
  };
}

/** L'utente verificato, oppure `UnauthorizedError`. */
export async function requireUser(): Promise<VerifiedUser> {
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function requireUserId(): Promise<string> {
  return (await requireUser()).id;
}

export function requestMeta(): { ip: string | null; userAgent: string | null } {
  const h = getRequest()?.headers;
  return { ip: clientIp(h), userAgent: h?.get("user-agent") ?? null };
}

let nobody: Promise<string> | null = null;

/** La password di un account, senza aprire una sessione (vedi `server/seats.ts`). */
export async function verifyPassword(hash: string | null, password: string): Promise<boolean> {
  const { password: tool } = await auth.$context;
  // Account inesistente: si controlla lo stesso contro un'impronta finta, così il tempo di
  // risposta non dice se il nome esiste.
  nobody ??= tool.hash(crypto.randomUUID());
  const ok = await tool.verify({ hash: hash ?? (await nobody), password });
  return ok && hash != null;
}
