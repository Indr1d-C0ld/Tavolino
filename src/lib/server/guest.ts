import { getSql } from "@/lib/db";

/**
 * Sposta i dati di un ospite sull'account con cui ha appena fatto accesso o
 * registrazione. Chiamata dal plugin `anonymous` di Better Auth prima che
 * l'utente ospite venga cancellato.
 *
 * - Account nuovo (nessun profilo): eredita tutto, punteggio compreso; il
 *   nome al tavolo diventa quello scelto in registrazione.
 * - Account esistente: le partite dell'ospite passano nel suo archivio e i
 *   traguardi si sommano, ma punteggio e storico restano quelli dell'account;
 *   il profilo ospite viene scartato.
 */
export async function adoptGuest(guestId: string, userId: string): Promise<void> {
  if (!guestId || !userId || guestId === userId) return;
  const sql = await getSql();

  const [target] = await sql<{
    user_id: string;
  }>`select user_id from profiles where user_id = ${userId}`;
  const [account] = await sql<{ name: string }>`select name from "user" where id = ${userId}`;

  if (!target) {
    await sql`update profiles set user_id = ${userId} where user_id = ${guestId}`;
    await sql`update rating_points set user_id = ${userId} where user_id = ${guestId}`;
    const name = String(account?.name ?? "")
      .trim()
      .slice(0, 24);
    if (name) await sql`update profiles set display_name = ${name} where user_id = ${userId}`;
  } else {
    await sql`delete from rating_points where user_id = ${guestId}`;
    await sql`delete from profiles where user_id = ${guestId}`;
  }

  const [profile] = await sql<{
    display_name: string;
  }>`select display_name from profiles where user_id = ${userId}`;
  const displayName = profile?.display_name ?? null;

  await sql`update games set owner_id = ${userId} where owner_id = ${guestId}`;
  if (displayName) {
    await sql`update games set white_user_id = ${userId}, white_name = ${displayName} where white_user_id = ${guestId}`;
    await sql`update games set black_user_id = ${userId}, black_name = ${displayName} where black_user_id = ${guestId}`;
  } else {
    await sql`update games set white_user_id = ${userId} where white_user_id = ${guestId}`;
    await sql`update games set black_user_id = ${userId} where black_user_id = ${guestId}`;
  }

  await sql`insert into hidden_games (user_id, game_id, hidden_at)
    select ${userId}, game_id, hidden_at from hidden_games where user_id = ${guestId}
    on conflict do nothing`;

  await sql`insert into achievements (user_id, code, unlocked_at)
    select ${userId}, code, unlocked_at from achievements where user_id = ${guestId}
    on conflict (user_id, code) do nothing`;
  await sql`delete from achievements where user_id = ${guestId}`;

  // Allenamento: quello che l'account ha già vale di più, il resto si aggiunge.
  await sql`insert into opening_progress
    select ${userId}, line_id, side, runs, clean, best_errors, last_at, due_at
    from opening_progress where user_id = ${guestId}
    on conflict (user_id, line_id, side) do nothing`;
  await sql`delete from opening_progress where user_id = ${guestId}`;
  await sql`insert into puzzle_attempts
    select ${userId}, puzzle_id, ok, tries, delta, at from puzzle_attempts where user_id = ${guestId}
    on conflict (user_id, puzzle_id) do nothing`;
  await sql`delete from puzzle_attempts where user_id = ${guestId}`;
  await sql`update puzzle_profile set user_id = ${userId} where user_id = ${guestId}
    and not exists (select 1 from puzzle_profile where user_id = ${userId})`;
  await sql`delete from puzzle_profile where user_id = ${guestId}`;
}
