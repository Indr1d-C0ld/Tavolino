import { getRequest } from "@tanstack/react-start/server";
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
  const ip = h?.get("x-forwarded-for")?.split(",")[0]?.trim() || h?.get("x-real-ip") || null;
  return { ip, userAgent: h?.get("user-agent") ?? null };
}
