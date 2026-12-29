import { getSql } from "@/lib/db";
import { readSettings } from "./settings";

/** Tutti i dati di gioco, senza password né sessioni. */
export async function backupData() {
  const sql = await getSql();
  return {
    creato: new Date().toISOString(),
    utenti:
      await sql`select id, name, username, "displayUsername", email, role, "isAnonymous", banned, "createdAt" from "user"`,
    profili: await sql`select * from profiles`,
    punteggi: await sql`select * from rating_points`,
    partite: await sql`select * from games`,
    partite_nascoste: await sql`select * from hidden_games`,
    traguardi: await sql`select * from achievements`,
    enigmi: await sql`select * from puzzle_profile`,
    enigmi_tentati: await sql`select * from puzzle_attempts`,
    aperture: await sql`select * from opening_progress`,
    regolazioni: await readSettings(),
  };
}
