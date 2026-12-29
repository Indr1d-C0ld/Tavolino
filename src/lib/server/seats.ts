import type { Sql } from "@/lib/db";
import { ensureProfile, iso, num, str, type Row } from "./profile";

/**
 * Chi è seduto a questo dispositivo, oltre a chi ha fatto l'accesso.
 *
 * Per una partita fra due account serve il consenso di tutti e due, perché muove il
 * punteggio di tutti e due: il secondo giocatore scrive la sua password sul dispositivo
 * dell'altro. Non apre una sessione (chi ospita non può leggere né toccare il suo account):
 * ottiene un posto, che vale per quella sessione e scade dopo dodici ore senza mosse.
 */

const HOURS = 12;
/** Password sbagliate ammesse in dieci minuti: per chi ospita, e per l'account che si prova. */
const MAX_BY_HOST = 5;
const MAX_ON_ACCOUNT = 10;

/** Chi fa la richiesta, come lo ha verificato il middleware. */
export type Caller = {
  userId: string;
  sessionId: string | null;
  isAnonymous: boolean;
  isAdmin: boolean;
};

export type Seat = { userId: string; name: string; rating: number; until: string };

type Fail = { ok: false; error: string };

/**
 * Confronta una password con la sua impronta. Senza impronta (account inesistente) deve
 * metterci lo stesso tempo e rispondere `false`.
 */
export type VerifyPassword = (hash: string | null, password: string) => Promise<boolean>;

const notBanned = (r: Row) =>
  !r.banned || (r.banExpires != null && new Date(String(iso(r.banExpires))).getTime() < Date.now());

export async function listSeats(sql: Sql, who: Caller): Promise<Seat[]> {
  if (!who.sessionId) return [];
  const rows =
    await sql<Row>`select s.user_id, s.expires_at, coalesce(p.display_name, u.name) as name, p.rating,
      u.banned, u."banExpires"
    from table_seats s join "user" u on u.id = s.user_id
    left join profiles p on p.user_id = s.user_id
    where s.host_session = ${who.sessionId} and s.host_id = ${who.userId} and s.expires_at > now()
    order by s.created_at desc`;
  return rows.filter(notBanned).map((r) => ({
    userId: String(r.user_id),
    name: String(r.name),
    rating: num(r.rating, 1200),
    until: iso(r.expires_at) ?? "",
  }));
}

/** Il posto è valido? Se sì lo allunga: finché si gioca nessuno deve rimettere la password. */
export async function holdSeat(sql: Sql, who: Caller, rivalId: string): Promise<boolean> {
  if (!who.sessionId) return false;
  const rows =
    await sql<Row>`update table_seats s set expires_at = now() + ${`${HOURS} hours`}::interval
    from "user" u where u.id = s.user_id
      and s.host_session = ${who.sessionId} and s.host_id = ${who.userId} and s.user_id = ${rivalId}
      and s.expires_at > now()
    returning u.banned, u."banExpires"`;
  return rows.length > 0 && notBanned(rows[0]);
}

export async function sitDown(
  sql: Sql,
  who: Caller,
  input: { identifier?: unknown; password?: unknown },
  verify: VerifyPassword,
  from: { ip: string | null; userAgent: string | null },
): Promise<{ ok: true; data: Seat } | Fail> {
  if (who.isAnonymous || !who.sessionId)
    return { ok: false, error: "Per giocare fra due account entra prima con il tuo." };
  const typed = typeof input.identifier === "string" ? input.identifier.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!typed || !password || typed.length > 200 || password.length > 128)
    return { ok: false, error: "Servono nome utente e password dell'altro giocatore." };

  const [user] = typed.includes("@")
    ? await sql<Row>`select * from "user" where lower(email) = ${typed}`
    : await sql<Row>`select * from "user" where username = ${typed}`;
  if (user?.id === who.userId)
    return { ok: false, error: "Tu sei già seduto: serve l'account dell'altro giocatore." };

  // Il tentativo si scrive prima di controllare la password: così anche cento richieste
  // mandate insieme si contano tutte.
  const target = str(user?.username) ?? str(user?.email) ?? typed.slice(0, 120);
  const [attempt] =
    await sql<Row>`insert into access_log (kind, user_id, identifier, ip, user_agent)
    values ('tavolo fallito', ${who.userId}, ${target}, ${from.ip}, ${(from.userAgent ?? "").slice(0, 300) || null})
    returning id`;
  const [tries] = await sql<Row>`select
      count(*) filter (where user_id = ${who.userId}) as by_host,
      count(*) filter (where identifier = ${target}) as on_account
    from access_log where kind = 'tavolo fallito' and at > now() - interval '10 minutes'
      and id <= ${num(attempt.id)}`;
  if (num(tries?.by_host) > MAX_BY_HOST || num(tries?.on_account) > MAX_ON_ACCOUNT) {
    // Un tentativo respinto non allunga l'attesa.
    await sql`update access_log set kind = 'tavolo bloccato' where id = ${num(attempt.id)}`;
    return { ok: false, error: "Troppi tentativi: riprovate fra dieci minuti." };
  }

  const [account] = user
    ? await sql<Row>`select password from account
        where "userId" = ${String(user.id)} and "providerId" = 'credential' and password is not null`
    : [];
  const right = await verify(str(account?.password), password);
  if (!right || !user || user.isAnonymous) return { ok: false, error: "Credenziali non corrette." };
  if (!notBanned(user))
    return { ok: false, error: "Questo account è stato escluso dall'amministratore." };

  const rivalId = String(user.id);
  await sql`update access_log set kind = 'tavolo' where id = ${num(attempt.id)}`;
  const profile = await ensureProfile(sql, rivalId);
  const [seat] = await sql<Row>`insert into table_seats (host_session, host_id, user_id, expires_at)
    values (${who.sessionId}, ${who.userId}, ${rivalId}, now() + ${`${HOURS} hours`}::interval)
    on conflict (host_session, user_id) do update set expires_at = excluded.expires_at
    returning expires_at`;
  return {
    ok: true,
    data: {
      userId: rivalId,
      name: String(profile.display_name),
      rating: num(profile.rating, 1200),
      until: iso(seat.expires_at) ?? "",
    },
  };
}

export async function standUp(sql: Sql, who: Caller, rivalId: string): Promise<void> {
  if (!who.sessionId) return;
  await sql`delete from table_seats
    where host_session = ${who.sessionId} and host_id = ${who.userId} and user_id = ${rivalId}`;
}
