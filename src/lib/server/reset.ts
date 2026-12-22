import { createServerFn } from "@tanstack/react-start";
import { getSql, type Sql } from "@/lib/db";
import { adminMiddleware } from "@/lib/auth/middleware";
import { ACHIEVEMENTS } from "@/lib/chess/domain";
import { logAdmin } from "./access-log";
import { backupData } from "./backup";
import { syncAchievements, type Row } from "./profile";

/**
 * Azzeramenti dal pannello, per un giocatore o per tutta la piattaforma.
 *
 * Vittorie e traguardi si ricavano dalle partite: azzerare le statistiche senza
 * toccare l'archivio vuol dire contare solo le partite finite dopo `stats_since`.
 * Prima di ogni azzeramento si scrive sul server una copia dei dati: se la copia
 * non riesce, non si azzera niente.
 */

export type ResetPart = "punteggio" | "enigmi" | "aperture" | "partite";
const PARTS: ResetPart[] = ["punteggio", "enigmi", "aperture", "partite"];

/** Parola da scrivere per confermare l'azzeramento globale. */
export const RESET_WORD = "AZZERA";

const PUZZLE_CODES = ["en1", "en25", "en100", "en500", "enserie", "en1600"];
const OPENING_CODES = ["ap1", "ap10", "ap50", "apm"];
const GAME_CODES = ACHIEVEMENTS.map((a) => a.code).filter(
  (c) => !PUZZLE_CODES.includes(c) && !OPENING_CODES.includes(c),
);

/** `uid` nullo = tutti i giocatori. */
async function reset(sql: Sql, uid: string | null, parts: Set<ResetPart>) {
  const codes: string[] = [];
  if (parts.has("partite")) {
    // Le partite giocate contro un altro account restano: sono anche sue.
    await sql`delete from games where ${uid}::text is null or (
      owner_id = ${uid} and coalesce(white_user_id, ${uid}) = ${uid}
      and coalesce(black_user_id, ${uid}) = ${uid})`;
  }
  if (parts.has("punteggio")) {
    codes.push(...GAME_CODES);
    await sql`update profiles set rating = 1200, rd = 220, peak_rating = 1200,
      current_streak = 0, best_streak = 0, play_days = 0, last_played_on = null,
      stats_since = now() where ${uid}::text is null or user_id = ${uid}`;
    await sql`delete from rating_points where ${uid}::text is null or user_id = ${uid}`;
    await sql`insert into rating_points (user_id, rating, delta)
      select user_id, 1200, 0 from profiles where ${uid}::text is null or user_id = ${uid}`;
    if (uid == null)
      await sql`insert into settings (key, value, updated_at)
        values ('statsSince', to_jsonb(now()), now())
        on conflict (key) do update set value = excluded.value, updated_at = now()`;
  }
  if (parts.has("enigmi")) {
    codes.push(...PUZZLE_CODES);
    await sql`delete from puzzle_attempts where ${uid}::text is null or user_id = ${uid}`;
    await sql`delete from puzzle_profile where ${uid}::text is null or user_id = ${uid}`;
  }
  if (parts.has("aperture")) {
    codes.push(...OPENING_CODES);
    await sql`delete from opening_progress where ${uid}::text is null or user_id = ${uid}`;
  }
  for (const code of codes)
    await sql`delete from achievements where code = ${code} and (${uid}::text is null or user_id = ${uid})`;
}

export const adminReset = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator((input: { userId: string | null; parts: ResetPart[]; confirm?: string }) => input)
  .handler(
    async ({
      context,
      data,
    }): Promise<{ ok: true; data: { copy: string } } | { ok: false; error: string }> => {
      const parts = new Set(
        PARTS.filter((p) => Array.isArray(data.parts) && data.parts.includes(p)),
      );
      if (!parts.size) return { ok: false, error: "Scegli che cosa azzerare." };
      // Senza partite non ci sono statistiche: le due cose vanno insieme.
      if (parts.has("partite")) parts.add("punteggio");
      const sql = await getSql();
      // Un id mancante non deve mai diventare «tutti»: il globale è solo `null` esplicito.
      const uid = data.userId === null ? null : String(data.userId ?? "");
      let label: string | null = null;
      if (uid === null) {
        if (data.confirm !== RESET_WORD)
          return { ok: false, error: `Scrivi ${RESET_WORD} per confermare.` };
      } else {
        const [target] = await sql<Row>`select id, name, username from "user" where id = ${uid}`;
        if (!target) return { ok: false, error: "Utente non trovato." };
        label = String(target.username ?? target.name ?? uid);
      }
      let copy: string;
      try {
        copy = await saveCopy();
      } catch (err) {
        console.error("[azzeramento] copia non riuscita:", err);
        return { ok: false, error: "Copia di sicurezza non riuscita: non ho azzerato niente." };
      }
      await reset(sql, uid, parts);
      if (uid !== null) await syncAchievements(sql, uid);
      await logAdmin(
        context.userId,
        uid === null ? "azzeramento globale" : "azzeramento",
        label ?? "tutta la piattaforma",
        `${[...parts].join(", ")} · copia ${copy}`,
      );
      return { ok: true, data: { copy } };
    },
  );

/** Scrive la copia accanto al database, leggibile solo dal servizio. */
async function saveCopy(): Promise<string> {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { dirname, join } = await import("node:path");
  const dir = join(dirname(process.env.PGLITE_DIR?.trim() || ".data/pglite"), "copie");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const name = `prima-di-azzerare-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  await writeFile(join(dir, name), JSON.stringify(await backupData(), null, 2), { mode: 0o600 });
  return name;
}
