import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { adminMiddleware } from "@/lib/auth/middleware";
import { logAdmin } from "./access-log";
import { backupData } from "./backup";
import { readSettings, sanitizeSettings, writeSettings, type SiteSettings } from "./settings";

/**
 * Funzioni del pannello admin. Tutte passano da `adminMiddleware`, che
 * verifica il ruolo lato server: il pannello nascosto nell'interfaccia non
 * basta, sono queste funzioni a rifiutare chi non è admin.
 */

type Row = Record<string, unknown>;
type Ok<T> = { ok: true; data: T } | { ok: false; error: string };

const num = (v: unknown, d = 0) =>
  v == null || v === "" || Number.isNaN(Number(v)) ? d : Number(v);
const str = (v: unknown) => (v == null ? null : String(v));
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

async function authHeaders(): Promise<Headers> {
  const { getRequest } = await import("@tanstack/react-start/server");
  return getRequest()?.headers ?? new Headers();
}

async function betterAuth() {
  return (await import("@/lib/auth/server")).auth;
}

// "Collegato ora" = attività negli ultimi 5 minuti (tabella presence).

// ── Plancia ──────────────────────────────────────────────────────────────

export type Overview = {
  accounts: number;
  guests: number;
  admins: number;
  banned: number;
  onlineNow: number;
  activeSessions: number;
  failed24h: number;
  logins24h: number;
  games: number;
  gamesToday: number;
  gamesLive: number;
  perDay: { day: string; games: number; logins: number }[];
  system: {
    node: string;
    uptimeS: number;
    rssMb: number;
    heapMb: number;
    db: "postgres" | "pglite";
    dbSizeMb: number | null;
    startedAt: string;
  };
};

const startedAt = new Date().toISOString();

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async (): Promise<Ok<Overview>> => {
    const sql = await getSql();
    const [u] = await sql<Row>`select
      count(*) filter (where not coalesce("isAnonymous", false)) as accounts,
      count(*) filter (where coalesce("isAnonymous", false)) as guests,
      count(*) filter (where role = 'admin') as admins,
      count(*) filter (where coalesce(banned, false)) as banned
      from "user"`;
    const [p] =
      await sql<Row>`select count(*) as n from presence where last_seen > now() - interval '5 minutes'`.catch(
        () => [{ n: 0 }],
      );
    const [s] = await sql<Row>`select count(*) as n from session where "expiresAt" > now()`;
    const [a] = await sql<Row>`select
      count(*) filter (where kind in ('fallito', 'tavolo fallito', 'tavolo bloccato')) as failed,
      count(*) filter (where kind = 'accesso') as logins
      from access_log where at > now() - interval '24 hours'`;
    const [g] = await sql<Row>`select count(*) as total,
      count(*) filter (where created_at::date = current_date) as today,
      count(*) filter (where status in ('playing', 'waiting')) as live
      from games`;
    const days = await sql<Row>`with d as (
        select generate_series(current_date - 29, current_date, interval '1 day')::date as day
      )
      select to_char(d.day, 'YYYY-MM-DD') as day,
        (select count(*) from games where created_at::date = d.day) as games,
        (select count(*) from access_log where kind = 'accesso' and at::date = d.day) as logins
      from d order by d.day`;
    let dbSizeMb: number | null = null;
    try {
      const [size] = await sql<Row>`select pg_database_size(current_database()) as b`;
      dbSizeMb = Math.round((num(size?.b) / 1024 / 1024) * 10) / 10;
    } catch {
      dbSizeMb = null;
    }
    const mem = process.memoryUsage();
    return {
      ok: true,
      data: {
        accounts: num(u?.accounts),
        guests: num(u?.guests),
        admins: num(u?.admins),
        banned: num(u?.banned),
        onlineNow: num(p?.n),
        activeSessions: num(s?.n),
        failed24h: num(a?.failed),
        logins24h: num(a?.logins),
        games: num(g?.total),
        gamesToday: num(g?.today),
        gamesLive: num(g?.live),
        perDay: days.map((r) => ({
          day: String(r.day),
          games: num(r.games),
          logins: num(r.logins),
        })),
        system: {
          node: process.version,
          uptimeS: Math.round(process.uptime()),
          rssMb: Math.round(mem.rss / 1024 / 1024),
          heapMb: Math.round(mem.heapUsed / 1024 / 1024),
          db: process.env.DATABASE_URL?.trim() ? "postgres" : "pglite",
          dbSizeMb,
          startedAt,
        },
      },
    };
  });

// ── Accessi (utenti) ─────────────────────────────────────────────────────

export type AdminUser = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  role: string;
  isAnonymous: boolean;
  banned: boolean;
  banReason: string | null;
  banExpires: string | null;
  createdAt: string | null;
  lastSeen: string | null;
  lastIp: string | null;
  sessions: number;
  rating: number | null;
  games: number;
  note: string | null;
};

export const adminUsers = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async (): Promise<Ok<AdminUser[]>> => {
    const sql = await getSql();
    const rows =
      await sql<Row>`select u.id, u.name, u."displayUsername", u.username, u.email, u.role,
        coalesce(u."isAnonymous", false) as anon, coalesce(u.banned, false) as banned, u."banReason", u."banExpires",
        u."createdAt", pr.last_seen, pr.ip,
        p.display_name, p.rating, p.admin_note,
        (select count(*) from session s where s."userId" = u.id and s."expiresAt" > now()) as sessions,
        (select count(*) from games g where g.owner_id = u.id or g.white_user_id = u.id or g.black_user_id = u.id) as games
      from "user" u
      left join profiles p on p.user_id = u.id
      left join presence pr on pr.user_id = u.id
      order by (u.role = 'admin') desc, coalesce(u."isAnonymous", false), pr.last_seen desc nulls last, u."createdAt" desc
      limit 500`;
    return {
      ok: true,
      data: rows.map((r) => {
        const anon = Boolean(r.anon);
        return {
          id: String(r.id),
          name: String(r.display_name ?? r.name ?? ""),
          username: str(r.displayUsername ?? r.username),
          email: anon || String(r.email ?? "").endsWith(".invalid") ? null : str(r.email),
          role: String(r.role ?? "user"),
          isAnonymous: anon,
          banned: Boolean(r.banned),
          banReason: str(r.banReason),
          banExpires: iso(r.banExpires),
          createdAt: iso(r.createdAt),
          lastSeen: iso(r.last_seen),
          lastIp: str(r.ip),
          sessions: num(r.sessions),
          rating: r.rating == null ? null : num(r.rating),
          games: num(r.games),
          note: str(r.admin_note),
        };
      }),
    };
  });

type UserAction =
  | { action: "ban"; userId: string; reason?: string; days?: number }
  | { action: "unban"; userId: string }
  | { action: "role"; userId: string; role: "admin" | "user" }
  | { action: "password"; userId: string; password: string }
  | { action: "disconnect"; userId: string }
  | { action: "rename"; userId: string; name: string }
  | { action: "note"; userId: string; note: string }
  | { action: "remove"; userId: string };

export const adminUserAction = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator((input: UserAction) => input)
  .handler(async ({ context, data }): Promise<Ok<null>> => {
    const sql = await getSql();
    const auth = await betterAuth();
    const headers = await authHeaders();
    const userId = String(data.userId ?? "");
    const [target] = await sql<Row>`select id, name, username from "user" where id = ${userId}`;
    if (!target) return { ok: false, error: "Utente non trovato." };
    const label = String(target.username ?? target.name ?? userId);
    const self = userId === context.userId;
    if (self && (data.action === "ban" || data.action === "remove" || data.action === "role")) {
      return { ok: false, error: "Non puoi farlo sul tuo stesso account." };
    }
    try {
      switch (data.action) {
        case "ban": {
          const days = Math.max(0, Math.min(3650, Math.round(Number(data.days) || 0)));
          await auth.api.banUser({
            headers,
            body: {
              userId,
              banReason: data.reason?.trim().slice(0, 200) || "Escluso dall'amministratore",
              ...(days ? { banExpiresIn: days * 86_400 } : {}),
            },
          });
          await logAdmin(
            context.userId,
            "esclusione",
            label,
            days ? `${days} giorni` : "senza scadenza",
          );
          break;
        }
        case "unban":
          await auth.api.unbanUser({ headers, body: { userId } });
          await logAdmin(context.userId, "riammissione", label);
          break;
        case "role": {
          const role = data.role === "admin" ? "admin" : "user";
          await auth.api.setRole({ headers, body: { userId, role } });
          await logAdmin(context.userId, "ruolo", label, role);
          break;
        }
        case "password": {
          const pw = String(data.password ?? "");
          if (pw.length < 6)
            return { ok: false, error: "La password deve avere almeno 6 caratteri." };
          await auth.api.setUserPassword({ headers, body: { userId, newPassword: pw } });
          await logAdmin(context.userId, "password reimpostata", label);
          break;
        }
        case "disconnect":
          await auth.api.revokeUserSessions({ headers, body: { userId } });
          await logAdmin(context.userId, "scollegamento", label);
          break;
        case "rename": {
          const name = String(data.name ?? "")
            .trim()
            .slice(0, 24);
          if (!name) return { ok: false, error: "Il nome è vuoto." };
          await sql`update profiles set display_name = ${name} where user_id = ${userId}`;
          await sql`update games set white_name = ${name} where white_user_id = ${userId}`;
          await sql`update games set black_name = ${name} where black_user_id = ${userId}`;
          await logAdmin(context.userId, "nome", label, name);
          break;
        }
        case "note":
          await sql`update profiles set admin_note = ${String(data.note ?? "").slice(0, 500) || null} where user_id = ${userId}`;
          break;
        case "remove":
          await auth.api.removeUser({ headers, body: { userId } });
          await sql`delete from profiles where user_id = ${userId}`;
          await sql`delete from rating_points where user_id = ${userId}`;
          await sql`delete from achievements where user_id = ${userId}`;
          await sql`delete from presence where user_id = ${userId}`;
          await sql`delete from opening_progress where user_id = ${userId}`;
          await sql`delete from puzzle_attempts where user_id = ${userId}`;
          await sql`delete from puzzle_profile where user_id = ${userId}`;
          await logAdmin(context.userId, "eliminazione", label);
          break;
        default:
          return { ok: false, error: "Azione sconosciuta." };
      }
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Operazione non riuscita." };
    }
  });

export const adminCreateUser = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(
    (input: {
      username: string;
      name?: string;
      password: string;
      role?: "admin" | "user";
      email?: string;
    }) => input,
  )
  .handler(async ({ context, data }): Promise<Ok<null>> => {
    const username = String(data.username ?? "").trim();
    if (!/^[A-Za-z0-9_.]{3,24}$/.test(username)) {
      return {
        ok: false,
        error: "Nome utente: da 3 a 24 caratteri tra lettere, numeri, punto e trattino basso.",
      };
    }
    if (String(data.password ?? "").length < 6)
      return { ok: false, error: "La password deve avere almeno 6 caratteri." };
    const sql = await getSql();
    const taken = await sql`select 1 from "user" where username = ${username.toLowerCase()}`;
    if (taken.length) return { ok: false, error: "Nome utente già in uso." };
    const auth = await betterAuth();
    try {
      await auth.api.createUser({
        headers: await authHeaders(),
        body: {
          email: data.email?.trim() || `${username.toLowerCase()}@utenti.tavolino.invalid`,
          password: data.password,
          name: data.name?.trim() || username,
          role: data.role === "admin" ? "admin" : "user",
          data: { username, displayUsername: username },
        },
      });
      await logAdmin(
        context.userId,
        "nuovo account",
        username,
        data.role === "admin" ? "admin" : null,
      );
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Creazione non riuscita." };
    }
  });

// ── Connessioni ──────────────────────────────────────────────────────────

export type Connection = {
  id: string;
  userId: string;
  name: string;
  isAnonymous: boolean;
  ip: string | null;
  userAgent: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  lastSeen: string | null;
  online: boolean;
  mine: boolean;
};

export const adminConnections = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async ({ context }): Promise<Ok<Connection[]>> => {
    const sql = await getSql();
    const rows =
      await sql<Row>`select s.id, s."userId", s."ipAddress", s."userAgent", s."createdAt", s."expiresAt",
        coalesce(p.display_name, u.name) as name, coalesce(u."isAnonymous", false) as anon,
        pr.last_seen, (pr.last_seen > now() - interval '5 minutes') as online
      from session s
      join "user" u on u.id = s."userId"
      left join profiles p on p.user_id = s."userId"
      left join presence pr on pr.user_id = s."userId"
      where s."expiresAt" > now()
      order by pr.last_seen desc nulls last, s."createdAt" desc
      limit 500`;
    return {
      ok: true,
      data: rows.map((r) => ({
        id: String(r.id),
        userId: String(r.userId),
        name: String(r.name ?? ""),
        isAnonymous: Boolean(r.anon),
        ip: str(r.ipAddress),
        userAgent: str(r.userAgent),
        createdAt: iso(r.createdAt),
        expiresAt: iso(r.expiresAt),
        lastSeen: iso(r.last_seen),
        online: Boolean(r.online),
        mine: r.userId === context.userId,
      })),
    };
  });

export const adminRevokeSession = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator((input: { sessionId?: string; all?: boolean }) => input)
  .handler(async ({ context, data }): Promise<Ok<{ closed: number }>> => {
    const sql = await getSql();
    if (data.all) {
      const gone =
        await sql<Row>`delete from session where "userId" <> ${context.userId} returning id`;
      await logAdmin(context.userId, "chiuse tutte le sessioni", null, `${gone.length} sessioni`);
      return { ok: true, data: { closed: gone.length } };
    }
    const gone =
      await sql<Row>`delete from session where id = ${String(data.sessionId ?? "")} returning "userId"`;
    if (gone.length) await logAdmin(context.userId, "sessione chiusa", String(gone[0].userId));
    return { ok: true, data: { closed: gone.length } };
  });

export type AccessEntry = {
  id: number;
  at: string;
  kind: string;
  name: string | null;
  identifier: string | null;
  ip: string | null;
  userAgent: string | null;
};

export const adminAccessLog = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator((input: { kind?: string } | undefined) => input ?? {})
  .handler(async ({ data }): Promise<Ok<AccessEntry[]>> => {
    const sql = await getSql();
    const kind = data.kind && data.kind !== "tutti" ? data.kind : null;
    const rows = await sql<Row>`select a.id, a.at, a.kind, a.identifier, a.ip, a.user_agent,
        coalesce(p.display_name, u.name) as name
      from access_log a
      left join "user" u on u.id = a.user_id
      left join profiles p on p.user_id = a.user_id
      where (${kind}::text is null or a.kind = ${kind}
        or (${kind} = 'fallito' and a.kind in ('tavolo fallito', 'tavolo bloccato'))
        or (${kind} = 'accesso' and a.kind = 'tavolo'))
      order by a.at desc limit 300`;
    return {
      ok: true,
      data: rows.map((r) => ({
        id: num(r.id),
        at: iso(r.at) ?? "",
        kind: String(r.kind),
        name: str(r.name),
        identifier: str(r.identifier),
        ip: str(r.ip),
        userAgent: str(r.user_agent),
      })),
    };
  });

export const adminClearAccessLog = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .handler(async ({ context }): Promise<Ok<null>> => {
    const sql = await getSql();
    await sql`delete from access_log where at < now() - interval '30 days'`;
    await logAdmin(
      context.userId,
      "registro accessi sfoltito",
      null,
      "eliminate le voci più vecchie di 30 giorni",
    );
    return { ok: true, data: null };
  });

// ── Partite ──────────────────────────────────────────────────────────────

export type AdminGame = {
  id: number;
  white: string;
  black: string;
  mode: string;
  status: string;
  result: string | null;
  reason: string | null;
  rated: boolean;
  moves: number;
  opening: string | null;
  room: string | null;
  createdAt: string | null;
  finishedAt: string | null;
};

export const adminGames = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async (): Promise<Ok<AdminGame[]>> => {
    const sql = await getSql();
    const rows =
      await sql<Row>`select id, white_name, black_name, mode, status, result, result_reason, rated, move_count,
        opening, room_code, created_at, finished_at
      from games order by (status <> 'finished') desc, id desc limit 200`;
    return {
      ok: true,
      data: rows.map((r) => ({
        id: num(r.id),
        white: String(r.white_name),
        black: String(r.black_name),
        mode: String(r.mode),
        status: String(r.status),
        result: str(r.result),
        reason: str(r.result_reason),
        rated: Boolean(r.rated),
        moves: num(r.move_count),
        opening: str(r.opening),
        room: str(r.room_code),
        createdAt: iso(r.created_at),
        finishedAt: iso(r.finished_at),
      })),
    };
  });

export const adminGameAction = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator((input: { gameId: number; action: "annulla" | "elimina" }) => input)
  .handler(async ({ context, data }): Promise<Ok<null>> => {
    const sql = await getSql();
    const id = Number(data.gameId);
    if (data.action === "annulla") {
      // Chiusa senza risultato: niente punti assegnati, resta in archivio.
      const done =
        await sql<Row>`update games set status = 'finished', result = null, result_reason = 'annullata dall''amministratore',
        rated = false, draw_offer = null, finished_at = now() where id = ${id} and status <> 'finished' returning id`;
      if (!done.length) return { ok: false, error: "La partita è già conclusa." };
      await logAdmin(context.userId, "partita annullata", `#${id}`);
    } else {
      await sql`delete from games where id = ${id}`;
      await logAdmin(context.userId, "partita eliminata", `#${id}`);
    }
    return { ok: true, data: null };
  });

// ── Statistiche ──────────────────────────────────────────────────────────

type Count = { label: string; n: number };

export type AdminStats = {
  modes: Count[];
  buckets: Count[];
  results: Count[];
  openings: Count[];
  hours: number[];
  ratings: Count[];
  engine: { level: number; games: number; wins: number; draws: number; losses: number }[];
  topPlayers: { name: string; games: number; rating: number }[];
  analyzed: number;
  avgAccuracy: number | null;
  avgMoves: number | null;
  training: { solved: number; failed: number; players: number; lines: number; runs: number };
};

export const adminStats = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async (): Promise<Ok<AdminStats>> => {
    const sql = await getSql();
    // Dopo un azzeramento globale si contano solo le partite finite da allora in poi.
    const [cut] = await sql<Row>`select value #>> '{}' as v from settings where key = 'statsSince'`;
    const since = str(cut?.v) ?? "-infinity";
    const count = (rows: Row[]) =>
      rows.map((r) => ({ label: String(r.label ?? "—"), n: num(r.n) }));
    const modes =
      await sql<Row>`select mode as label, count(*) as n from games where greatest(created_at, coalesce(finished_at, created_at)) > ${since}::timestamptz and coalesce(result_reason, '') <> 'annullata dall''amministratore' group by mode order by n desc`;
    const buckets =
      await sql<Row>`select time_bucket as label, count(*) as n from games where greatest(created_at, coalesce(finished_at, created_at)) > ${since}::timestamptz and coalesce(result_reason, '') <> 'annullata dall''amministratore' group by time_bucket order by n desc`;
    const results =
      await sql<Row>`select coalesce(result_reason, 'in corso') as label, count(*) as n from games where greatest(created_at, coalesce(finished_at, created_at)) > ${since}::timestamptz and coalesce(result_reason, '') <> 'annullata dall''amministratore' group by 1 order by n desc limit 12`;
    const openings =
      await sql<Row>`select opening as label, count(*) as n from games where opening is not null and greatest(created_at, coalesce(finished_at, created_at)) > ${since}::timestamptz and coalesce(result_reason, '') <> 'annullata dall''amministratore' group by opening order by n desc limit 12`;
    const hoursRows =
      await sql<Row>`select finished_hour as h, count(*) as n from games where finished_hour is not null and greatest(created_at, coalesce(finished_at, created_at)) > ${since}::timestamptz and coalesce(result_reason, '') <> 'annullata dall''amministratore' group by finished_hour`;
    const hours = Array.from({ length: 24 }, () => 0);
    for (const r of hoursRows) if (num(r.h, -1) >= 0 && num(r.h) < 24) hours[num(r.h)] = num(r.n);
    const ratings =
      await sql<Row>`select (floor(rating / 100) * 100)::int as b, count(*) as n from profiles group by 1 order by 1`;
    const engine = await sql<Row>`select engine_level as level, count(*) as games,
        count(*) filter (where (white_user_id is not null and result = '1-0') or (black_user_id is not null and result = '0-1')) as wins,
        count(*) filter (where result = '1/2-1/2') as draws,
        count(*) filter (where (white_user_id is not null and result = '0-1') or (black_user_id is not null and result = '1-0')) as losses
      from games where mode = 'engine' and status = 'finished' and engine_level is not null and greatest(created_at, coalesce(finished_at, created_at)) > ${since}::timestamptz and coalesce(result_reason, '') <> 'annullata dall''amministratore'
      group by engine_level order by engine_level`;
    const top = await sql<Row>`select p.display_name as name, p.rating,
        (select count(*) from games g where g.status = 'finished' and g.finished_at > coalesce(p.stats_since, '-infinity'::timestamptz) and coalesce(g.result_reason, '') <> 'annullata dall''amministratore' and (g.white_user_id = p.user_id or g.black_user_id = p.user_id)) as games
      from profiles p order by games desc, p.rating desc limit 10`;
    const [a] = await sql<Row>`select count(*) filter (where analysis is not null) as analyzed,
        avg(nullif(coalesce(accuracy_white, 0) + coalesce(accuracy_black, 0), 0) /
          nullif((accuracy_white is not null)::int + (accuracy_black is not null)::int, 0)) as acc,
        avg(move_count) filter (where status = 'finished') as moves
      from games where greatest(created_at, coalesce(finished_at, created_at)) > ${since}::timestamptz and coalesce(result_reason, '') <> 'annullata dall''amministratore'`;
    const [pz] = await sql<Row>`select coalesce(sum(solved), 0) as solved,
        coalesce(sum(failed), 0) as failed, count(*) as players from puzzle_profile`;
    const [op] =
      await sql<Row>`select count(distinct line_id) filter (where best_errors = 0) as lines,
        coalesce(sum(runs), 0) as runs from opening_progress`;
    return {
      ok: true,
      data: {
        training: {
          solved: num(pz?.solved),
          failed: num(pz?.failed),
          players: num(pz?.players),
          lines: num(op?.lines),
          runs: num(op?.runs),
        },
        modes: count(modes),
        buckets: count(buckets),
        results: count(results),
        openings: count(openings),
        hours,
        ratings: ratings.map((r) => ({ label: `${num(r.b)}–${num(r.b) + 99}`, n: num(r.n) })),
        engine: engine.map((r) => ({
          level: num(r.level),
          games: num(r.games),
          wins: num(r.wins),
          draws: num(r.draws),
          losses: num(r.losses),
        })),
        topPlayers: top.map((r) => ({
          name: String(r.name),
          games: num(r.games),
          rating: num(r.rating),
        })),
        analyzed: num(a?.analyzed),
        avgAccuracy: a?.acc == null ? null : Math.round(num(a.acc)),
        avgMoves: a?.moves == null ? null : Math.round(num(a.moves)),
      },
    };
  });

// ── Regolazioni e registro admin ─────────────────────────────────────────

export const adminGetSettings = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async (): Promise<Ok<SiteSettings>> => ({ ok: true, data: await readSettings() }));

export const adminSaveSettings = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator((input: SiteSettings) => input)
  .handler(async ({ context, data }): Promise<Ok<SiteSettings>> => {
    const before = await readSettings();
    const next = await writeSettings(sanitizeSettings(data));
    const changed = (Object.keys(next) as (keyof SiteSettings)[]).filter(
      (k) => next[k] !== before[k],
    );
    if (changed.length) await logAdmin(context.userId, "regolazioni", null, changed.join(", "));
    return { ok: true, data: next };
  });

export type AdminLogEntry = {
  id: number;
  at: string;
  admin: string;
  action: string;
  target: string | null;
  detail: string | null;
};

export const adminLog = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async (): Promise<Ok<AdminLogEntry[]>> => {
    const sql = await getSql();
    const rows =
      await sql<Row>`select l.id, l.at, l.action, l.target, l.detail, coalesce(u."displayUsername", u.name, l.admin_id) as admin
      from admin_log l left join "user" u on u.id = l.admin_id order by l.at desc limit 200`;
    return {
      ok: true,
      data: rows.map((r) => ({
        id: num(r.id),
        at: iso(r.at) ?? "",
        admin: String(r.admin),
        action: String(r.action),
        target: str(r.target),
        detail: str(r.detail),
      })),
    };
  });

/** Copia completa dei dati di gioco (senza password né sessioni), da scaricare dal pannello. */
export const adminBackup = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async ({ context }): Promise<Ok<string>> => {
    const data = await backupData();
    await logAdmin(context.userId, "copia di sicurezza scaricata");
    return { ok: true, data: JSON.stringify(data, null, 2) };
  });
