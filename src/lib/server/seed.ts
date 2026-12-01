import { readFile } from "node:fs/promises";
import { getSql } from "@/lib/db";

/**
 * Account pre-impostati (admin e familiari), letti da un file JSON locale che
 * NON va mai messo in git:
 *
 *   [{ "utente": "admin", "nome": "Admin", "password": "…", "ruolo": "admin" },
 *    { "utente": "Anna", "password": "…" }]
 *
 * Percorso: `TAVOLINO_ACCOUNT_FILE`, altrimenti `.data/account-iniziali.json`.
 * Crea solo gli account che mancano: non cambia mai la password di un account
 * esistente, quindi dopo il primo avvio il file si può cancellare.
 */
type SeedEntry = {
  utente: string;
  nome?: string;
  password: string;
  ruolo?: "admin" | "user";
  email?: string;
};

type CreateUser = (input: {
  email: string;
  password: string;
  name: string;
  role: "admin" | "user";
  username: string;
}) => Promise<void>;

export async function seedAccounts(createUser: CreateUser): Promise<void> {
  const file = process.env.TAVOLINO_ACCOUNT_FILE?.trim() || ".data/account-iniziali.json";
  let entries: SeedEntry[];
  try {
    entries = JSON.parse(await readFile(file, "utf8")) as SeedEntry[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`[tavolino] ${file} illeggibile:`, err instanceof Error ? err.message : err);
    }
    return;
  }
  if (!Array.isArray(entries)) return;
  const sql = await getSql();
  for (const e of entries) {
    const username = String(e?.utente ?? "").trim();
    if (!username || typeof e.password !== "string") continue;
    const found = await sql`select id from "user" where username = ${username.toLowerCase()}`;
    if (found.length) continue;
    try {
      await createUser({
        email: e.email?.trim() || `${username.toLowerCase()}@utenti.tavolino.invalid`,
        password: e.password,
        name: e.nome?.trim() || username,
        role: e.ruolo === "admin" ? "admin" : "user",
        username,
      });
      console.log(
        `[tavolino] creato l'account ${username}${e.ruolo === "admin" ? " (admin)" : ""}`,
      );
    } catch (err) {
      console.error(
        `[tavolino] non riesco a creare ${username}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
}
