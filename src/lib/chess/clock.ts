import type { Mode, Result } from "./domain";

/** Modalità in cui il tempo lo tiene il server: nessun dispositivo può dichiararlo. */
export function serverClock(mode: Mode | string): boolean {
  return mode === "online" || mode === "table";
}

/** Si gioca in due davanti allo stesso schermo. */
export function sharedScreen(mode: Mode | string): boolean {
  return mode === "local" || mode === "table";
}

const turnIn = (fen: string): "w" | "b" => (fen.split(" ")[1] === "b" ? "b" : "w");

export type ClockState = {
  mode: Mode | string;
  status: string;
  fen: string;
  initialMs: number | null;
  whiteMs: number | null;
  blackMs: number | null;
  /** Quando è partito il tempo di chi muove (orologio del server); null = non è ancora partito. */
  clockAt: number | null;
  /** Che ora era sul server quando ha mandato questa partita. */
  serverNow: number;
};

/**
 * Il tempo che resta ai due giocatori. `sinceMs` è quanto è passato, su questo dispositivo,
 * da quando è arrivata la risposta del server; `localMs` da quando è cambiata la posizione.
 * L'ora del dispositivo non entra mai nel conto: un tablet con l'orologio avanti di un minuto
 * mostrerebbe un minuto in meno.
 */
export function remaining(
  g: ClockState,
  sinceMs: number,
  localMs: number,
): { w: number | null; b: number | null } {
  if (g.initialMs == null || g.status !== "playing") return { w: g.whiteMs, b: g.blackMs };
  let elapsed = localMs;
  if (serverClock(g.mode))
    elapsed = g.clockAt == null ? 0 : Math.max(0, g.serverNow - g.clockAt) + sinceMs;
  const turn = turnIn(g.fen);
  return {
    w: turn === "w" ? (g.whiteMs ?? 0) - elapsed : g.whiteMs,
    b: turn === "b" ? (g.blackMs ?? 0) - elapsed : g.blackMs,
  };
}

/**
 * Chi vince quando a `loser` scade il tempo. Se all'altro è rimasto solo il re non può dare
 * matto in nessun modo: è patta (regolamento FIDE, articolo 6.9).
 */
export function flagResult(fen: string, loser: "w" | "b"): { result: Result; reason: string } {
  const pieces = fen.split(" ")[0].replace(/[^a-z]/gi, "");
  const other = loser === "w" ? pieces.replace(/[A-Z]/g, "") : pieces.replace(/[a-z]/g, "");
  if (other.length <= 1) return { result: "1/2-1/2", reason: "tempo scaduto contro il solo re" };
  return { result: loser === "w" ? "0-1" : "1-0", reason: "tempo" };
}
