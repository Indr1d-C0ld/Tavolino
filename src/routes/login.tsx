import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Chess } from "chess.js";
import { Board } from "@/components/chess/board";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { BASE, authClient, signInAsGuest } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Btn, Field, Panel, TextInput } from "@/components/ui";
import { Splash, usePublicSettings } from "@/components/shell";

type Search = { modo?: "entra" | "registrati" };

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    modo:
      search.modo === "registrati" ? "registrati" : search.modo === "entra" ? "entra" : undefined,
  }),
  component: Login,
});

/** Traduce i codici d'errore di Better Auth che un giocatore può incontrare. */
function messageFor(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
): string {
  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_USERNAME_OR_PASSWORD":
      return "Credenziali non corrette.";
    case "USERNAME_IS_ALREADY_TAKEN":
    case "USERNAME_IS_ALREADY_TAKEN_PLEASE_TRY_ANOTHER":
      return "Questo nome utente è già in uso.";
    case "USERNAME_TOO_SHORT":
      return "Il nome utente deve avere almeno 3 caratteri.";
    case "INVALID_USERNAME":
      return "Il nome utente può contenere solo lettere, numeri, punto e trattino basso.";
    case "BANNED_USER":
      return "Questo account è stato escluso dall'amministratore.";
    case "MAINTENANCE":
    case "REGISTRATIONS_CLOSED":
    case "GUESTS_DISABLED":
      return error.message ?? fallback;
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "Esiste già un account con questa email. Prova a entrare.";
    case "PASSWORD_TOO_SHORT":
      return "La password deve avere almeno 6 caratteri.";
    case "PASSWORD_TOO_LONG":
      return "La password è troppo lunga.";
    case "INVALID_EMAIL":
      return "L'indirizzo email non è valido.";
    default:
      return fallback;
  }
}

function Login() {
  const { user, isPending } = useCurrentUserState();
  const { modo } = Route.useSearch();
  const [mode, setMode] = useState<"in" | "up">(modo === "registrati" ? "up" : "in");
  const settings = usePublicSettings();
  const [username, setUsername] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (isPending) return <Splash />;
  // Un ospite resta su questa pagina: è qui che trasforma il profilo in account.
  if (user && !user.isAnonymous) return <Navigate to="/" />;
  const guest = Boolean(user?.isAnonymous);
  const canRegister = settings.data?.registrations !== false && !settings.data?.maintenance;
  const canGuest = settings.data?.guests !== false && !settings.data?.maintenance;
  const effectiveMode = canRegister ? mode : "in";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (effectiveMode === "up") {
        if (password.length < 6) {
          setError("La password deve avere almeno 6 caratteri.");
          return;
        }
        const handle = username.trim();
        const res = await authClient.signUp.email({
          email,
          password,
          name: handle,
          username: handle,
          displayUsername: handle,
        });
        if (res.error) {
          setError(messageFor(res.error, "Registrazione non riuscita."));
          return;
        }
      } else {
        const id = identifier.trim();
        const res = id.includes("@")
          ? await authClient.signIn.email({ email: id, password })
          : await authClient.signIn.username({ username: id, password });
        if (res.error) {
          setError(messageFor(res.error, "Accesso non riuscito."));
          return;
        }
      }
      window.location.assign(BASE);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Accesso non riuscito.");
    } finally {
      setBusy(false);
    }
  }

  async function playAsGuest() {
    setBusy(true);
    setError(null);
    try {
      await signInAsGuest();
      window.location.assign(BASE);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Non riesco a creare il profilo ospite.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl items-center justify-items-center gap-10 px-4 py-10 text-fg lg:grid-cols-[1.1fr_1fr]">
      <Showcase />
      <Panel className="w-full max-w-md space-y-5 p-6">
        <div>
          <p className="font-display text-4xl">Tavolino</p>
          <p className="mt-2 text-sm text-muted">
            {guest
              ? canRegister
                ? "Stai giocando come ospite. Crea un account per tenere partite e punteggio su ogni dispositivo."
                : "Stai giocando come ospite. Se hai un account di casa, entra: le partite da ospite passano nel suo archivio."
              : settings.data?.welcome || "Scacchi di casa. Il tuo punteggio, la tua crescita."}
          </p>
        </div>

        {settings.data?.maintenance ? (
          <p className="rounded-xl border border-primary/50 bg-primary/10 px-3 py-2 text-sm text-primary">
            Tavolino è in manutenzione: per ora può entrare solo l'amministratore.
          </p>
        ) : null}

        {canRegister ? (
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-raised p-1"
            role="tablist"
          >
            {(
              [
                ["in", "Entra"],
                ["up", "Crea account"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={effectiveMode === id}
                onClick={() => {
                  setMode(id);
                  setError(null);
                }}
                className={`h-9 rounded-lg text-sm font-medium transition ${
                  effectiveMode === id ? "bg-primary text-primary-ink" : "text-muted hover:text-fg"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <form className="space-y-3" onSubmit={(e) => void submit(e)}>
          {effectiveMode === "up" ? (
            <>
              <Field label="Nome utente">
                <TextInput
                  required
                  minLength={3}
                  maxLength={24}
                  pattern="[A-Za-z0-9_.]+"
                  title="Lettere, numeri, punto e trattino basso"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                />
              </Field>
              <Field label="Email">
                <TextInput
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </Field>
            </>
          ) : (
            <Field label="Nome utente o email">
              <TextInput
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
              />
            </Field>
          )}
          <Field label="Password">
            <TextInput
              type="password"
              required
              minLength={effectiveMode === "up" ? 6 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={effectiveMode === "up" ? "new-password" : "current-password"}
            />
          </Field>
          {guest ? (
            <p className="text-xs text-muted">
              {effectiveMode === "up"
                ? "Le partite e il punteggio da ospite passano al nuovo account."
                : "Entrando in un account esistente, le partite da ospite finiscono nel suo archivio; il punteggio resta quello dell'account."}
            </p>
          ) : null}
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Btn kind="primary" className="w-full" type="submit" disabled={busy}>
            {effectiveMode === "up" ? "Crea account" : "Entra"}
          </Btn>
        </form>

        <div className={guest || canGuest ? "border-t border-line pt-4" : "hidden"}>
          {guest ? (
            <Btn kind="ghost" className="w-full" onClick={() => window.location.assign(BASE)}>
              Torna al tavolo come ospite
            </Btn>
          ) : canGuest ? (
            <>
              <Btn
                kind="ghost"
                className="w-full"
                disabled={busy}
                onClick={() => void playAsGuest()}
              >
                Gioca subito come ospite
              </Btn>
              <p className="mt-2 text-center text-xs text-muted">
                {canRegister
                  ? "Senza registrazione. Potrai salvare i progressi in un account quando vuoi."
                  : "Senza registrazione: partite e punteggio restano su questo dispositivo finché non esci."}
              </p>
            </>
          ) : null}
        </div>
      </Panel>
    </main>
  );
}

// Morphy contro il duca di Brunswick e il conte Isouard, Opera di Parigi, 1858.
const OPERA =
  "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#";

/** Accanto all'accesso, sugli schermi larghi: una partita celebre che si gioca da sola. */
function Showcase() {
  const moves = useMemo(() => {
    const chess = new Chess();
    return OPERA.split(" ").map((san) => chess.move(san));
  }, []);
  // Si parte da metà partita: è lì che comincia lo spettacolo.
  const [ply, setPly] = useState(16);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPly(moves.length);
      return;
    }
    const t = window.setTimeout(
      () => setPly((p) => (p >= moves.length ? 16 : p + 1)),
      ply >= moves.length ? 6000 : 1500,
    );
    return () => window.clearTimeout(t);
  }, [ply, moves.length]);
  const last = moves[ply - 1];
  return (
    <figure className="hidden w-full max-w-lg lg:block" aria-hidden="true">
      <Board
        fen={last.after}
        orientation="white"
        themeId="intarsio"
        pieceSet="legno"
        coords
        dots={false}
        lastMove={last}
        movable={false}
        onMove={() => undefined}
      />
      <figcaption className="mt-4 text-center text-sm text-muted">
        Morphy all'Opera di Parigi, 1858
      </figcaption>
    </figure>
  );
}
