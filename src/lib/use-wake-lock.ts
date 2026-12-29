import { useEffect } from "react";

/**
 * Tiene acceso lo schermo finché `active` è vero. Il browser toglie il blocco quando la pagina
 * va in secondo piano: al ritorno si richiede. Dove non esiste non succede niente.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let over = false;
    let lock: WakeLockSentinel | null = null;
    const ask = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) void got.release();
        else lock = got;
      } catch {
        /* batteria scarica o permesso negato: lo schermo si spegne come al solito */
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [active]);
}
