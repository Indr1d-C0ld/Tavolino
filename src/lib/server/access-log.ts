import { getSql } from "@/lib/db";

/**
 * Registro accessi. Oltre alle voci scritte qui ci sono quelle del secondo posto a un
 * dispositivo («tavolo», «tavolo fallito», «tavolo bloccato»), scritte da `seats.ts`: lì `user_id` è chi
 * ospita e `identifier` l'account che si è seduto o che si è provato.
 *
 * Non deve mai far fallire un accesso, quindi gli errori si limitano al log. */
export async function logAccess(entry: {
  kind: "accesso" | "fallito" | "uscita";
  userId?: string | null;
  identifier?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  try {
    const sql = await getSql();
    await sql`insert into access_log (kind, user_id, identifier, ip, user_agent)
      values (${entry.kind}, ${entry.userId ?? null}, ${entry.identifier ?? null}, ${entry.ip ?? null}, ${(entry.userAgent ?? "").slice(0, 300) || null})`;
  } catch (err) {
    console.error("[tavolino] registro accessi:", err instanceof Error ? err.message : err);
  }
}

const lastTouch = new Map<string, number>();

/** Aggiorna l'ultima attività di un utente, al massimo una volta ogni 30 secondi. */
export async function touchPresence(
  userId: string,
  ip: string | null,
  userAgent: string | null,
): Promise<void> {
  const now = Date.now();
  if (now - (lastTouch.get(userId) ?? 0) < 30_000) return;
  lastTouch.set(userId, now);
  try {
    const sql = await getSql();
    await sql`insert into presence (user_id, last_seen, ip, user_agent) values (${userId}, now(), ${ip}, ${(userAgent ?? "").slice(0, 300) || null})
      on conflict (user_id) do update set last_seen = now(), ip = excluded.ip, user_agent = excluded.user_agent`;
  } catch (err) {
    console.error("[tavolino] presenza:", err instanceof Error ? err.message : err);
  }
}

export async function logAdmin(
  adminId: string,
  action: string,
  target?: string | null,
  detail?: string | null,
): Promise<void> {
  const sql = await getSql();
  await sql`insert into admin_log (admin_id, action, target, detail) values (${adminId}, ${action}, ${target ?? null}, ${detail ?? null})`;
}
