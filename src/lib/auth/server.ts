/**
 * Better Auth per Tavolino (solo lato server: non importarlo dal client).
 *
 * Due modi di entrare:
 *   - account con email e password;
 *   - ospite (plugin `anonymous`): un utente senza credenziali, legato al
 *     cookie di sessione del browser. Quando l'ospite si registra o accede con
 *     un account, `onLinkAccount` sposta partite e punteggio sul nuovo utente
 *     e Better Auth cancella l'utente ospite.
 *
 * Variabili d'ambiente:
 *   - `BETTER_AUTH_SECRET` (obbligatoria in produzione): chiave per firmare i
 *     cookie. Generala con `openssl rand -hex 32`.
 *   - `BETTER_AUTH_URL`: l'origine pubblica del sito, senza percorso
 *     (es. https://timrouter.dns.army); il prefisso /tavolino lo aggiunge `basePath`.
 *   - `DATABASE_URL`: Postgres; senza, si usa PGlite su disco (`.data/pglite`).
 */
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, anonymous, username } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { ensureDbReady, getPglite, trackBackgroundWork } from "../db";
import { adoptGuest } from "../server/guest";
import { logAccess } from "../server/access-log";
import { seedAccounts } from "../server/seed";
import { readSettings } from "../server/settings";
import { clientIp } from "./client-ip";
import { pgliteDialect } from "./pglite-dialect";

void ensureDbReady();

const env = (key: string): string | undefined => process.env[key]?.trim() || undefined;

const isProduction = process.env.NODE_ENV === "production";

/**
 * In sviluppo, senza segreto configurato, ne generiamo uno per processo e lo
 * teniamo su `globalThis` così l'HMR non invalida le sessioni. In produzione
 * è obbligatorio: un segreto casuale a ogni avvio disconnetterebbe tutti.
 */
function authSecret(): string {
  const fromEnv = env("BETTER_AUTH_SECRET");
  if (fromEnv) return fromEnv;
  if (isProduction) {
    throw new Error("BETTER_AUTH_SECRET non impostata: è obbligatoria in produzione.");
  }
  const g = globalThis as typeof globalThis & { __tavolinoDevSecret__?: string };
  g.__tavolinoDevSecret__ ??= randomBytes(32).toString("hex");
  return g.__tavolinoDevSecret__;
}

/** Prefisso del sito senza barra finale, es. "/tavolino" (da `base` in vite.config.ts). */
const BASE_PATH = import.meta.env.BASE_URL.replace(/\/+$/, "");

const LOCAL_DEV_ORIGINS = ["http://localhost:8080", "http://127.0.0.1:8080", "http://[::1]:8080"];
const publicUrl = env("BETTER_AUTH_URL");
const trustedOrigins = publicUrl ? [publicUrl, ...LOCAL_DEV_ORIGINS] : LOCAL_DEV_ORIGINS;

const databaseUrl = env("DATABASE_URL");
const database = databaseUrl
  ? new Pool({ connectionString: databaseUrl })
  : { dialect: pgliteDialect(() => getPglite()), type: "postgres" as const };

function guestName(): string {
  return `Ospite ${String(Math.floor(1000 + Math.random() * 9000))}`;
}

export const auth = betterAuth({
  appName: "Tavolino",
  // BETTER_AUTH_URL è solo l'origine (https://timrouter.dns.army); il prefisso lo aggiunge basePath.
  baseURL: publicUrl ?? "http://localhost:8080",
  basePath: `${BASE_PATH}/api/auth`,
  secret: authSecret(),
  database,
  trustedOrigins,

  emailAndPassword: {
    enabled: true,
    // 6 caratteri: alcune password di famiglia già scelte sono di 7.
    minPasswordLength: 6,
    maxPasswordLength: 128,
  },

  // Sessione di 60 giorni, rinnovata a ogni giorno di utilizzo: un ospite
  // che torna spesso non perde il suo profilo.
  session: {
    expiresIn: 60 * 60 * 24 * 60,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 60 },
  },

  advanced: {
    useSecureCookies: isProduction,
    cookiePrefix: "tavolino",
    // I cookie valgono solo sotto /tavolino: gli altri siti di Balthasar non li ricevono.
    defaultCookieAttributes: { path: BASE_PATH || "/" },
    // Il proxy Apache di Balthasar accoda l'indirizzo vero a X-Forwarded-For. Con un proxy
    // fidato Better Auth legge la lista da destra; senza, una lista di due voci la scarta e
    // passerebbe a X-Real-IP, che scrive il visitatore: cambiandolo a ogni richiesta si
    // aggirava il limite ai tentativi di accesso.
    ipAddress: { ipAddressHeaders: ["x-forwarded-for"], trustedProxies: ["127.0.0.1", "::1"] },
  },

  // Ogni nuova sessione (accesso con password od ospite) finisce nel registro accessi.
  databaseHooks: {
    session: {
      create: {
        after: async (session) => {
          await logAccess({
            kind: "accesso",
            userId: session.userId,
            ip: session.ipAddress ?? null,
            userAgent: session.userAgent ?? null,
          });
        },
      },
    },
  },

  hooks: {
    // Regolazioni del pannello: registrazioni, ospiti, manutenzione.
    before: createAuthMiddleware(async (ctx) => {
      const path = ctx.path ?? "";
      if (!path.startsWith("/sign-up") && path !== "/sign-in/anonymous") return;
      const settings = await readSettings();
      if (settings.maintenance) {
        throw new APIError("FORBIDDEN", {
          message: "Tavolino è in manutenzione: riprova più tardi.",
          code: "MAINTENANCE",
        });
      }
      if (path.startsWith("/sign-up") && !settings.registrations) {
        throw new APIError("FORBIDDEN", {
          message: "Le registrazioni sono chiuse.",
          code: "REGISTRATIONS_CLOSED",
        });
      }
      if (path === "/sign-in/anonymous" && !settings.guests) {
        throw new APIError("FORBIDDEN", {
          message: "L'accesso come ospite è disattivato.",
          code: "GUESTS_DISABLED",
        });
      }
    }),
    // Tentativi di accesso falliti, per la supervisione dal pannello.
    after: createAuthMiddleware(async (ctx) => {
      const path = ctx.path ?? "";
      if (path !== "/sign-in/email" && path !== "/sign-in/username") return;
      if (!(ctx.context.returned instanceof APIError)) return;
      const body = (ctx.body ?? {}) as { email?: string; username?: string };
      await logAccess({
        kind: "fallito",
        identifier: String(body.username ?? body.email ?? "").slice(0, 120),
        ip: clientIp(ctx.headers),
        userAgent: ctx.headers?.get("user-agent") ?? null,
      });
    }),
  },

  plugins: [
    username({ minUsernameLength: 3, maxUsernameLength: 24 }),
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    anonymous({
      generateName: guestName,
      emailDomainName: "ospite.tavolino.invalid",
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        await adoptGuest(anonymousUser.user.id, newUser.user.id);
      },
    }),
    // Deve restare ultimo: porta i Set-Cookie di Better Auth nelle risposte di TanStack Start.
    tanstackStartCookies(),
  ],
});

// Account pre-impostati (admin e familiari): vedi `src/lib/server/seed.ts`.
// Utente e password si scrivono in due tempi: chi spegne aspetta che siano al loro posto.
export const seeded = trackBackgroundWork(
  ensureDbReady().then(() =>
    seedAccounts(async ({ email, password, name, role, username: user }) => {
      await auth.api.createUser({
        body: { email, password, name, role, data: { username: user, displayUsername: user } },
      });
    }),
  ),
);
