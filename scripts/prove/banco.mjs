/**
 * Banco di prova delle funzioni server: carica i moduli veri con Vite e li fa lavorare su un
 * PGlite temporaneo, con le migrazioni vere. Niente browser, niente HTTP, niente password.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export async function banco() {
  const dir = await mkdtemp(join(tmpdir(), "tavolino-prove-"));
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = join(dir, "pglite");
  const vite = await createServer({
    root,
    configFile: false,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: { "@": join(root, "src") } },
  });
  const load = (file) => vite.ssrLoadModule(`/src/lib/server/${file}.ts`);
  const [games, seats, profile] = [await load("games"), await load("seats"), await load("profile")];
  const db = await vite.ssrLoadModule("/src/lib/db.ts");
  const sql = await db.getSql();

  /** Un account con la sua sessione; la «password» in chiaro fa da impronta di se stessa. */
  async function account(nome, extra = {}) {
    const id = `id-${nome}`;
    await sql`insert into "user" (id, name, email, "emailVerified", username, "isAnonymous", banned)
      values (${id}, ${nome}, ${`${nome}@prova.invalid`}, false, ${nome}, ${extra.anonimo ?? false}, ${extra.escluso ?? false})`;
    await sql`insert into account (id, "accountId", "providerId", "userId", password, "updatedAt")
      values (${`acc-${nome}`}, ${id}, 'credential', ${id}, ${`segreta-${nome}`}, now())`;
    await profile.ensureProfile(sql, id);
    return sessione(nome, "a", extra);
  }
  async function sessione(nome, quale, extra = {}) {
    const id = `id-${nome}`;
    const sessionId = `sess-${nome}-${quale}`;
    await sql`insert into session (id, "expiresAt", token, "updatedAt", "userId")
      values (${sessionId}, now() + interval '1 day', ${sessionId}, now(), ${id})`;
    return { userId: id, sessionId, isAnonymous: extra.anonimo ?? false, isAdmin: false };
  }
  const verify = async (hash, password) => hash != null && hash === password;
  const siedi = (chi, nome, password = `segreta-${nome}`) =>
    seats.sitDown(sql, chi, { identifier: nome, password }, verify, { ip: null, userAgent: null });
  const punti = async (nome) =>
    (await sql`select rating from profiles where user_id = ${`id-${nome}`}`)[0]?.rating;

  return {
    dir,
    load,
    sql,
    games,
    seats,
    account,
    sessione,
    siedi,
    punti,
    async chiudi() {
      const pg = await db.getPglite();
      await pg.close();
      await vite.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
