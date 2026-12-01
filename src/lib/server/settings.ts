import { getSql } from "@/lib/db";

/** Regolazioni del sito, modificabili solo dal pannello admin. */
export type SiteSettings = {
  /** Chi non ha un account può crearne uno dalla pagina di accesso. */
  registrations: boolean;
  /** "Gioca subito come ospite" è disponibile. */
  guests: boolean;
  /** I profili ospite compaiono in classifica. */
  guestsInLeaderboard: boolean;
  /** Solo l'admin può usare il sito; gli altri vedono un avviso. */
  maintenance: boolean;
  /** Testo mostrato in cima a ogni pagina (vuoto = nessun avviso). */
  banner: string;
  /** Messaggio sotto il titolo nella pagina di accesso. */
  welcome: string;
  /** Tema della scacchiera per chi non ne ha scelto uno. */
  defaultBoard: string;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  registrations: true,
  guests: true,
  guestsInLeaderboard: true,
  maintenance: false,
  banner: "",
  welcome: "Scacchi di casa. Il tuo punteggio, la tua crescita.",
  defaultBoard: "noce",
};

export function sanitizeSettings(raw: Partial<Record<keyof SiteSettings, unknown>>): SiteSettings {
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  const text = (v: unknown, d: string, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : d;
  return {
    registrations: bool(raw.registrations, DEFAULT_SETTINGS.registrations),
    guests: bool(raw.guests, DEFAULT_SETTINGS.guests),
    guestsInLeaderboard: bool(raw.guestsInLeaderboard, DEFAULT_SETTINGS.guestsInLeaderboard),
    maintenance: bool(raw.maintenance, DEFAULT_SETTINGS.maintenance),
    banner: text(raw.banner, DEFAULT_SETTINGS.banner, 240),
    welcome: text(raw.welcome, DEFAULT_SETTINGS.welcome, 240),
    defaultBoard:
      text(raw.defaultBoard, DEFAULT_SETTINGS.defaultBoard, 32) || DEFAULT_SETTINGS.defaultBoard,
  };
}

const cache: { at: number; value: SiteSettings | null } = { at: 0, value: null };

export async function readSettings(): Promise<SiteSettings> {
  if (cache.value && Date.now() - cache.at < 5_000) return cache.value;
  const sql = await getSql();
  const rows = await sql<{ key: string; value: unknown }>`select key, value from settings`;
  const raw: Record<string, unknown> = {};
  for (const r of rows) raw[r.key] = r.value;
  cache.value = sanitizeSettings(raw);
  cache.at = Date.now();
  return cache.value;
}

export async function writeSettings(next: SiteSettings): Promise<SiteSettings> {
  const clean = sanitizeSettings(next);
  const sql = await getSql();
  for (const [key, value] of Object.entries(clean)) {
    await sql`insert into settings (key, value, updated_at) values (${key}, ${JSON.stringify(value)}::jsonb, now())
      on conflict (key) do update set value = excluded.value, updated_at = now()`;
  }
  cache.value = clean;
  cache.at = Date.now();
  return clean;
}
