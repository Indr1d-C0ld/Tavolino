import { useState } from "react";
import { Link, Navigate } from "@tanstack/react-router";
import { signOut } from "./client";
import { useCurrentUser } from "./use-current-user";

export const SIGN_IN_PATH = "/login";

export function RedirectToSignIn({ to = SIGN_IN_PATH }: { to?: string }) {
  return <Navigate to={to} />;
}

/**
 * Nome, iniziale e uscita. Per un ospite mostra invece l'invito a salvare
 * i progressi creando un account, e chiede conferma prima di uscire, perché
 * uscendo il profilo ospite non è più recuperabile.
 */
export function UserButton({ name }: { name?: string | null }) {
  const user = useCurrentUser();
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const label = name || user.displayName || user.primaryEmail || "Giocatore";

  function leave() {
    if (
      user?.isAnonymous &&
      !window.confirm(
        "Stai giocando come ospite: uscendo perderai partite e punteggio. Per tenerli, crea un account. Uscire comunque?",
      )
    ) {
      return;
    }
    setBusy(true);
    void signOut().catch(() => setBusy(false));
  }

  return (
    <div className="flex items-center gap-2">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-raised text-sm font-medium">
        {label.charAt(0).toUpperCase()}
      </span>
      <span className="hidden truncate text-sm font-medium sm:inline">{label}</span>
      {user.isAnonymous ? (
        <Link
          to="/login"
          search={{ modo: "registrati" }}
          className="rounded-full border border-primary/60 px-3 py-1 text-xs whitespace-nowrap text-primary hover:bg-primary/10"
        >
          Salva i progressi
        </Link>
      ) : null}
      <button
        type="button"
        disabled={busy}
        onClick={leave}
        className="text-sm whitespace-nowrap text-muted underline-offset-4 hover:underline disabled:cursor-wait"
      >
        {busy ? "Esco…" : "Esci"}
      </button>
    </div>
  );
}
