import { useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Shell, Splash } from "@/components/shell";
import { Btn, Field, Panel, TextInput } from "@/components/ui";
import { authClient } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { BOARD_THEMES } from "@/lib/chess/domain";
import {
  adminAccessLog,
  adminBackup,
  adminClearAccessLog,
  adminConnections,
  adminCreateUser,
  adminGameAction,
  adminGames,
  adminGetSettings,
  adminLog,
  adminOverview,
  adminRevokeSession,
  adminSaveSettings,
  adminStats,
  adminUserAction,
  adminUsers,
  type AdminUser,
} from "@/lib/server/admin";
import { adminReset, type ResetPart } from "@/lib/server/reset";
import type { SiteSettings } from "@/lib/server/settings";

type Tab =
  "plancia" | "accessi" | "connessioni" | "partite" | "statistiche" | "regolazioni" | "registro";

const TABS: { id: Tab; label: string }[] = [
  { id: "plancia", label: "Plancia" },
  { id: "accessi", label: "Accessi" },
  { id: "connessioni", label: "Connessioni" },
  { id: "partite", label: "Partite" },
  { id: "statistiche", label: "Statistiche" },
  { id: "regolazioni", label: "Regolazioni" },
  { id: "registro", label: "Registro" },
];

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): { scheda?: Tab } => ({
    scheda: TABS.some((t) => t.id === search.scheda) ? (search.scheda as Tab) : undefined,
  }),
  component: AdminPage,
});

/** Estrae i dati da una risposta `{ ok, data | error }` o lancia l'errore. */
async function unwrap<T>(
  p: Promise<{ ok: true; data: T } | { ok: false; error: string }>,
): Promise<T> {
  const res = await p;
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("it-IT", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

function ago(iso: string | null): string {
  if (!iso) return "mai";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "adesso";
  if (s < 3600) return `${Math.floor(s / 60)} min fa`;
  if (s < 86400) return `${Math.floor(s / 3600)} h fa`;
  return `${Math.floor(s / 86400)} g fa`;
}

function uptime(s: number): string {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d} g ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}

/** Riassume uno user agent in "Browser · Sistema". */
function device(ua: string | null): string {
  if (!ua) return "—";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Altro";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "—";
  return `${browser} · ${os}`;
}

function AdminPage() {
  const { user, isPending } = useCurrentUserState();
  const { scheda } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab = scheda ?? "plancia";
  if (isPending) return <Splash />;
  if (!user?.isAdmin) return <Navigate to="/" />;
  return (
    <Shell wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl">Pannello</h1>
            <p className="text-sm text-muted">
              Regolazioni, accessi e supervisione del tavolo. Visibile solo a te.
            </p>
          </div>
        </div>
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="flex w-max gap-1 rounded-xl border border-line bg-surface p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void navigate({ search: { scheda: t.id }, replace: true })}
                className={`h-9 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition ${
                  tab === t.id ? "bg-primary text-primary-ink" : "text-muted hover:text-fg"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {tab === "plancia" ? <Overview /> : null}
        {tab === "accessi" ? <Users meId={user.id} /> : null}
        {tab === "connessioni" ? <Connections /> : null}
        {tab === "partite" ? <Games /> : null}
        {tab === "statistiche" ? <Stats /> : null}
        {tab === "regolazioni" ? <Settings /> : null}
        {tab === "registro" ? <Logs /> : null}
      </div>
    </Shell>
  );
}

// ── Mattoni ───────────────────────────────────────────────────────────────

function Tile({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "good" | "bad";
}) {
  return (
    <Panel className="p-4">
      <p className="text-xs tracking-wide text-muted uppercase">{label}</p>
      <p
        className={`mt-1 font-display text-3xl tabular-nums ${tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : ""}`}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </Panel>
  );
}

function Section({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Panel className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl">{title}</h2>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </Panel>
  );
}

function Small({ children, ...props }: Parameters<typeof Btn>[0]) {
  return (
    <Btn {...props} className={`h-8 rounded-lg px-3 text-xs ${props.className ?? ""}`}>
      {children}
    </Btn>
  );
}

function Loading({ error }: { error?: unknown }) {
  return <p className="text-sm text-muted">{error instanceof Error ? error.message : "Carico…"}</p>;
}

function Bars({ rows, max }: { rows: { label: string; n: number }[]; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="text-sm text-muted">Ancora nessun dato.</p>;
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div
          key={r.label}
          className="grid grid-cols-[minmax(7rem,12rem)_1fr_3rem] items-center gap-2 text-sm"
        >
          <span className="truncate text-muted" title={r.label}>
            {r.label}
          </span>
          <span className="h-2 rounded-full bg-raised">
            <span
              className="block h-2 rounded-full bg-primary"
              style={{ width: `${(r.n / top) * 100}%` }}
            />
          </span>
          <span className="text-right tabular-nums">{r.n}</span>
        </div>
      ))}
    </div>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs tracking-wide text-muted uppercase">
            {head.map((h) => (
              <th key={h} className="px-2 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Badge({ children, tone }: { children: ReactNode; tone?: "good" | "bad" | "primary" }) {
  const look =
    tone === "bad"
      ? "border-bad/60 text-bad"
      : tone === "good"
        ? "border-good/60 text-good"
        : tone === "primary"
          ? "border-primary/60 text-primary"
          : "border-line text-muted";
  return (
    <span
      className={`inline-block rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap ${look}`}
    >
      {children}
    </span>
  );
}

// ── Plancia ──────────────────────────────────────────────────────────────

function Overview() {
  const q = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => unwrap(adminOverview()),
    refetchInterval: 15_000,
  });
  if (!q.data) return <Loading error={q.error} />;
  const o = q.data;
  const top = Math.max(1, ...o.perDay.map((d) => Math.max(d.games, d.logins)));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile
          label="Collegati ora"
          value={o.onlineNow}
          hint={`${o.activeSessions} sessioni aperte`}
          tone="good"
        />
        <Tile label="Account" value={o.accounts} hint={`${o.admins} admin · ${o.banned} esclusi`} />
        <Tile label="Ospiti" value={o.guests} />
        <Tile
          label="Partite"
          value={o.games}
          hint={`${o.gamesToday} oggi · ${o.gamesLive} in corso`}
        />
        <Tile label="Accessi 24 h" value={o.logins24h} />
        <Tile
          label="Tentativi falliti 24 h"
          value={o.failed24h}
          tone={o.failed24h > 10 ? "bad" : undefined}
        />
        <Tile
          label="Attivo da"
          value={uptime(o.system.uptimeS)}
          hint={`avvio ${when(o.system.startedAt)}`}
        />
        <Tile
          label="Memoria"
          value={`${o.system.rssMb} MB`}
          hint={`heap ${o.system.heapMb} MB · ${o.system.node}`}
        />
      </div>
      <Section title="Ultimi 30 giorni">
        <div className="flex h-36 items-end gap-[3px]">
          {o.perDay.map((d) => (
            <div
              key={d.day}
              className="flex h-full flex-1 items-end gap-px"
              title={`${d.day}: ${d.games} partite, ${d.logins} accessi`}
            >
              <span
                className="flex-1 rounded-t bg-primary"
                style={{ height: `${(d.games / top) * 100}%` }}
              />
              <span
                className="flex-1 rounded-t bg-good/70"
                style={{ height: `${(d.logins / top) * 100}%` }}
              />
            </div>
          ))}
        </div>
        <p className="flex gap-4 text-xs text-muted">
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" />
            partite
          </span>
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-good/70" />
            accessi
          </span>
        </p>
      </Section>
      <Section title="Sistema">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-2">
            <dt className="text-muted">Database</dt>
            <dd>
              {o.system.db === "postgres" ? "PostgreSQL" : "PGlite (file locale)"}
              {o.system.dbSizeMb != null ? ` · ${o.system.dbSizeMb} MB` : ""}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted">Node.js</dt>
            <dd>{o.system.node}</dd>
          </div>
        </dl>
      </Section>
    </div>
  );
}

// ── Accessi ──────────────────────────────────────────────────────────────

function Users({ meId }: { meId: string }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"tutti" | "account" | "ospiti" | "esclusi">("account");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [resetting, setResetting] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => unwrap(adminUsers()),
    refetchInterval: 20_000,
  });
  const act = useMutation({
    mutationFn: (input: Parameters<typeof adminUserAction>[0]["data"]) =>
      unwrap(adminUserAction({ data: input })),
    onSuccess: () => {
      setMessage("Fatto.");
      void qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (err) => setMessage(err instanceof Error ? err.message : "Operazione non riuscita."),
  });

  function run(u: AdminUser, kind: string) {
    setMessage(null);
    const who = u.username ?? u.name;
    switch (kind) {
      case "ban": {
        const reason = window.prompt(
          `Motivo dell'esclusione di ${who}:`,
          "Escluso dall'amministratore",
        );
        if (reason == null) return;
        const days = window.prompt("Per quanti giorni? (0 = finché non lo riammetti)", "0");
        if (days == null) return;
        act.mutate({ action: "ban", userId: u.id, reason, days: Number(days) || 0 });
        return;
      }
      case "unban":
        act.mutate({ action: "unban", userId: u.id });
        return;
      case "role":
        if (
          window.confirm(
            u.role === "admin"
              ? `Togliere il ruolo admin a ${who}?`
              : `Rendere ${who} amministratore?`,
          )
        ) {
          act.mutate({ action: "role", userId: u.id, role: u.role === "admin" ? "user" : "admin" });
        }
        return;
      case "password": {
        const pw = window.prompt(`Nuova password per ${who} (almeno 6 caratteri):`);
        if (pw) act.mutate({ action: "password", userId: u.id, password: pw });
        return;
      }
      case "disconnect":
        if (window.confirm(`Chiudere tutte le sessioni di ${who}? Dovrà rientrare.`))
          act.mutate({ action: "disconnect", userId: u.id });
        return;
      case "rename": {
        const name = window.prompt(`Nome al tavolo di ${who}:`, u.name);
        if (name) act.mutate({ action: "rename", userId: u.id, name });
        return;
      }
      case "note": {
        const note = window.prompt(`Nota privata su ${who}:`, u.note ?? "");
        if (note != null) act.mutate({ action: "note", userId: u.id, note });
        return;
      }
      case "remove":
        if (
          window.confirm(
            `Eliminare definitivamente ${who}? Profilo, punteggio e traguardi vengono cancellati; le partite restano in archivio. Non si può annullare.`,
          )
        ) {
          act.mutate({ action: "remove", userId: u.id });
        }
        return;
    }
  }

  const rows = (q.data ?? []).filter((u) => {
    if (filter === "account" && u.isAnonymous) return false;
    if (filter === "ospiti" && !u.isAnonymous) return false;
    if (filter === "esclusi" && !u.banned) return false;
    const s = search.trim().toLowerCase();
    return !s || [u.name, u.username, u.email, u.lastIp].some((v) => v?.toLowerCase().includes(s));
  });

  return (
    <div className="space-y-4">
      <NewUser onDone={() => void qc.invalidateQueries({ queryKey: ["admin"] })} />
      <Section
        title="Giocatori"
        actions={
          <>
            {(["account", "ospiti", "esclusi", "tutti"] as const).map((f) => (
              <Small key={f} kind={filter === f ? "primary" : "ghost"} onClick={() => setFilter(f)}>
                {f[0].toUpperCase() + f.slice(1)}
              </Small>
            ))}
          </>
        }
      >
        <TextInput
          placeholder="Cerca per nome, utente, email o indirizzo IP"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {message ? <p className="text-sm text-primary">{message}</p> : null}
        {!q.data ? (
          <Loading error={q.error} />
        ) : (
          <div className="space-y-2">
            {rows.length === 0 ? <p className="text-sm text-muted">Nessuno.</p> : null}
            {rows.map((u) => {
              const online = u.lastSeen && Date.now() - new Date(u.lastSeen).getTime() < 5 * 60_000;
              return (
                <div
                  key={u.id}
                  className="space-y-2 rounded-xl border border-line bg-raised/50 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${online ? "bg-good" : "bg-line"}`}
                      title={online ? "Collegato" : "Non collegato"}
                    />
                    <span className="font-medium">{u.name}</span>
                    {u.username ? <span className="text-sm text-muted">@{u.username}</span> : null}
                    {u.role === "admin" ? <Badge tone="primary">admin</Badge> : null}
                    {u.isAnonymous ? <Badge>ospite</Badge> : null}
                    {u.banned ? (
                      <Badge tone="bad">
                        escluso{u.banExpires ? ` fino al ${when(u.banExpires)}` : ""}
                      </Badge>
                    ) : null}
                    {u.id === meId ? <Badge tone="good">sei tu</Badge> : null}
                  </div>
                  <div className="grid gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-2 lg:grid-cols-4">
                    <span>Email: {u.email ?? "—"}</span>
                    <span>
                      Punteggio: {u.rating ?? "—"} · partite {u.games}
                    </span>
                    <span>
                      Ultima attività: {ago(u.lastSeen)}
                      {u.lastIp ? ` · ${u.lastIp}` : ""}
                    </span>
                    <span>
                      Iscritto: {when(u.createdAt)} · sessioni {u.sessions}
                    </span>
                    {u.banReason && u.banned ? (
                      <span className="text-bad sm:col-span-2">Motivo: {u.banReason}</span>
                    ) : null}
                    {u.note ? (
                      <span className="sm:col-span-2 lg:col-span-4">Nota: {u.note}</span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Small onClick={() => run(u, "rename")}>Nome</Small>
                    <Small onClick={() => run(u, "note")}>Nota</Small>
                    {!u.isAnonymous ? (
                      <Small onClick={() => run(u, "password")}>Password</Small>
                    ) : null}
                    <Small onClick={() => run(u, "disconnect")} disabled={!u.sessions}>
                      Scollega
                    </Small>
                    <Small
                      aria-expanded={resetting === u.id}
                      onClick={() => setResetting(resetting === u.id ? null : u.id)}
                    >
                      Azzera…
                    </Small>
                    {u.id !== meId ? (
                      <>
                        {!u.isAnonymous ? (
                          <Small onClick={() => run(u, "role")}>
                            {u.role === "admin" ? "Togli admin" : "Rendi admin"}
                          </Small>
                        ) : null}
                        {u.banned ? (
                          <Small kind="ghost" className="text-good" onClick={() => run(u, "unban")}>
                            Riammetti
                          </Small>
                        ) : (
                          <Small kind="danger" onClick={() => run(u, "ban")}>
                            Escludi
                          </Small>
                        )}
                        <Small kind="danger" onClick={() => run(u, "remove")}>
                          Elimina
                        </Small>
                      </>
                    ) : null}
                  </div>
                  {resetting === u.id ? (
                    <ResetForm
                      userId={u.id}
                      who={u.username ?? u.name}
                      onClose={() => setResetting(null)}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Section>
      <OwnPassword />
    </div>
  );
}

const RESET_PARTS: { id: ResetPart; label: string; hint: string }[] = [
  {
    id: "punteggio",
    label: "Punteggio e statistiche",
    hint: "Elo a 1200, grafico, vittorie e sconfitte, serie, giorni e traguardi di gioco. Le partite restano in archivio.",
  },
  { id: "enigmi", label: "Enigmi", hint: "Punteggio, serie, enigmi risolti e relativi traguardi." },
  { id: "aperture", label: "Aperture", hint: "Linee imparate, ripassi e relativi traguardi." },
  {
    id: "partite",
    label: "Archivio delle partite",
    hint: "Cancella le partite, anche quelle in corso, con le loro analisi. Azzera anche le statistiche.",
  },
];

/** Azzeramento per un giocatore (`userId`) o per tutti (`null`). */
function ResetForm({
  userId,
  who,
  onClose,
}: {
  userId: string | null;
  who: string;
  onClose?: () => void;
}) {
  const qc = useQueryClient();
  const [parts, setParts] = useState<ResetPart[]>([]);
  const [word, setWord] = useState("");
  const everyone = userId === null;
  const run = useMutation({
    mutationFn: () =>
      unwrap(adminReset({ data: { userId, parts, confirm: word.trim().toUpperCase() } })),
    onSuccess: () => {
      setParts([]);
      setWord("");
      void qc.invalidateQueries();
    },
  });
  const chosen = (id: ResetPart) =>
    parts.includes(id) || (id === "punteggio" && parts.includes("partite"));
  const ready = parts.length > 0 && word.trim().toUpperCase() === "AZZERA";
  return (
    <form
      className="space-y-3 rounded-xl border border-bad/40 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) run.mutate();
      }}
    >
      <div
        role="group"
        aria-label={`Che cosa azzerare: ${who}`}
        className="grid gap-2 sm:grid-cols-2"
      >
        {RESET_PARTS.map((p) => (
          <label
            key={p.id}
            className="flex cursor-pointer items-start gap-3 rounded-lg bg-raised/50 p-3"
          >
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-primary)]"
              checked={chosen(p.id)}
              disabled={p.id === "punteggio" && parts.includes("partite")}
              onChange={(e) => {
                run.reset();
                setParts(e.target.checked ? [...parts, p.id] : parts.filter((x) => x !== p.id));
              }}
            />
            <span>
              <span className="block text-sm font-medium">{p.label}</span>
              <span className="block text-xs text-muted">{p.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {!everyone && parts.includes("partite") ? (
        <p className="text-xs text-muted">
          Le partite giocate contro un altro giocatore restano in archivio: sono anche sue.
        </p>
      ) : null}
      <p className="text-xs text-muted">
        Dal pannello non si può annullare. Prima di azzerare, il server salva da solo una copia dei
        dati.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <TextInput
          aria-label="Scrivi AZZERA per confermare"
          placeholder="Scrivi AZZERA"
          autoComplete="off"
          className="max-w-44"
          value={word}
          onChange={(e) => setWord(e.target.value)}
        />
        <Btn type="submit" kind="danger" disabled={!ready || run.isPending}>
          {run.isPending ? "Azzero…" : everyone ? "Azzera per tutti" : `Azzera ${who}`}
        </Btn>
        {onClose ? (
          <Btn type="button" kind="ghost" onClick={onClose}>
            Chiudi
          </Btn>
        ) : null}
      </div>
      <p role="status" className="text-sm">
        {run.isSuccess ? (
          <span className="text-good">Azzerato. Copia salvata: {run.data.copy}</span>
        ) : run.error ? (
          <span className="text-bad">{run.error.message}</span>
        ) : null}
      </p>
    </form>
  );
}

function NewUser({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [msg, setMsg] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => unwrap(adminCreateUser({ data: { username, name, password, role } })),
    onSuccess: () => {
      setMsg(`Account ${username} creato.`);
      setUsername("");
      setName("");
      setPassword("");
      setRole("user");
      onDone();
    },
    onError: (err) => setMsg(err instanceof Error ? err.message : "Creazione non riuscita."),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    create.mutate();
  }
  return (
    <Section
      title="Nuovo account"
      actions={
        <Small onClick={() => setOpen(!open)} kind={open ? "ghost" : "primary"}>
          {open ? "Chiudi" : "Crea un account"}
        </Small>
      }
    >
      {open ? (
        <form className="grid gap-3 md:grid-cols-4" onSubmit={submit}>
          <Field label="Nome utente">
            <TextInput
              required
              minLength={3}
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
            />
          </Field>
          <Field label="Nome al tavolo">
            <TextInput
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="come il nome utente"
            />
          </Field>
          <Field label="Password">
            <TextInput
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Ruolo">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value === "admin" ? "admin" : "user")}
              className="h-11 w-full rounded-xl border border-line bg-raised px-3 text-fg"
            >
              <option value="user">Giocatore</option>
              <option value="admin">Amministratore</option>
            </select>
          </Field>
          <div className="flex items-center gap-3 md:col-span-4">
            <Btn kind="primary" type="submit" disabled={create.isPending}>
              Crea
            </Btn>
            {msg ? <p className="text-sm text-primary">{msg}</p> : null}
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted">
          Per familiari e amici: accedono con nome utente e password, senza email.
        </p>
      )}
    </Section>
  );
}

function OwnPassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    if (res.error) {
      setMsg(
        res.error.code === "INVALID_PASSWORD"
          ? "La password attuale non è corretta."
          : (res.error.message ?? "Cambio non riuscito."),
      );
      return;
    }
    setCurrent("");
    setNext("");
    setMsg("Password cambiata. Le tue altre sessioni sono state chiuse.");
  }
  return (
    <Section title="La tua password">
      <form className="grid gap-3 md:grid-cols-3" onSubmit={(e) => void submit(e)}>
        <Field label="Password attuale">
          <TextInput
            type="password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </Field>
        <Field label="Nuova password">
          <TextInput
            type="password"
            required
            minLength={6}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
        <div className="flex items-end">
          <Btn kind="primary" type="submit" className="w-full">
            Cambia password
          </Btn>
        </div>
      </form>
      {msg ? <p className="text-sm text-primary">{msg}</p> : null}
    </Section>
  );
}

// ── Connessioni ──────────────────────────────────────────────────────────

function Connections() {
  const qc = useQueryClient();
  const [kind, setKind] = useState("tutti");
  const sessions = useQuery({
    queryKey: ["admin", "connections"],
    queryFn: () => unwrap(adminConnections()),
    refetchInterval: 10_000,
  });
  const log = useQuery({
    queryKey: ["admin", "access", kind],
    queryFn: () => unwrap(adminAccessLog({ data: { kind } })),
    refetchInterval: 15_000,
  });
  const revoke = useMutation({
    mutationFn: (input: { sessionId?: string; all?: boolean }) =>
      unwrap(adminRevokeSession({ data: input })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }),
  });
  const clear = useMutation({
    mutationFn: () => unwrap(adminClearAccessLog()),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "access"] }),
  });
  return (
    <div className="space-y-4">
      <Section
        title="Sessioni aperte"
        actions={
          <Small
            kind="danger"
            onClick={() => {
              if (
                window.confirm(
                  "Chiudere tutte le sessioni tranne la tua? Tutti dovranno rientrare.",
                )
              )
                revoke.mutate({ all: true });
            }}
          >
            Chiudi tutte le altre
          </Small>
        }
      >
        <p className="text-xs text-muted">
          Una sessione chiusa smette di funzionare entro un minuto. Gli ospiti scollegati perdono il
          loro profilo.
        </p>
        {!sessions.data ? (
          <Loading error={sessions.error} />
        ) : (
          <Table head={["", "Giocatore", "Indirizzo", "Dispositivo", "Aperta", "Attività", ""]}>
            {sessions.data.map((s) => (
              <tr key={s.id} className="border-b border-line/60">
                <td className="px-2 py-2">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${s.online ? "bg-good" : "bg-line"}`}
                  />
                </td>
                <td className="px-2 py-2">
                  {s.name} {s.isAnonymous ? <Badge>ospite</Badge> : null}{" "}
                  {s.mine ? <Badge tone="good">questa</Badge> : null}
                </td>
                <td className="px-2 py-2 font-mono text-xs">{s.ip ?? "—"}</td>
                <td className="px-2 py-2 text-xs" title={s.userAgent ?? ""}>
                  {device(s.userAgent)}
                </td>
                <td className="px-2 py-2 text-xs">{when(s.createdAt)}</td>
                <td className="px-2 py-2 text-xs">{ago(s.lastSeen)}</td>
                <td className="px-2 py-2 text-right">
                  {!s.mine ? (
                    <Small
                      onClick={() => revoke.mutate({ sessionId: s.id })}
                      disabled={revoke.isPending}
                    >
                      Chiudi
                    </Small>
                  ) : null}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
      <Section
        title="Registro accessi"
        actions={
          <>
            {(
              [
                ["tutti", "Tutti"],
                ["accesso", "Riusciti"],
                ["fallito", "Falliti"],
              ] as const
            ).map(([id, label]) => (
              <Small key={id} kind={kind === id ? "primary" : "ghost"} onClick={() => setKind(id)}>
                {label}
              </Small>
            ))}
            <Small
              onClick={() => {
                if (window.confirm("Eliminare le voci del registro più vecchie di 30 giorni?"))
                  clear.mutate();
              }}
            >
              Sfoltisci
            </Small>
          </>
        }
      >
        {!log.data ? (
          <Loading error={log.error} />
        ) : log.data.length === 0 ? (
          <p className="text-sm text-muted">Registro vuoto.</p>
        ) : (
          <Table head={["Quando", "Esito", "Chi", "Indirizzo", "Dispositivo"]}>
            {log.data.map((e) => (
              <tr key={e.id} className="border-b border-line/60">
                <td className="px-2 py-2 text-xs whitespace-nowrap">{when(e.at)}</td>
                <td className="px-2 py-2">
                  {/fallito|bloccato/.test(e.kind) ? (
                    <Badge tone="bad">{e.kind}</Badge>
                  ) : (
                    <Badge tone="good">{e.kind}</Badge>
                  )}
                </td>
                <td className="px-2 py-2">
                  {e.name ?? (e.identifier ? `«${e.identifier}»` : "—")}
                  {e.name && e.identifier ? (
                    <span className="text-muted"> · posto di «{e.identifier}»</span>
                  ) : null}
                </td>
                <td className="px-2 py-2 font-mono text-xs">{e.ip ?? "—"}</td>
                <td className="px-2 py-2 text-xs" title={e.userAgent ?? ""}>
                  {device(e.userAgent)}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}

// ── Partite ──────────────────────────────────────────────────────────────

const MODE_LABEL: Record<string, string> = {
  engine: "Motore",
  local: "In due, con ospite",
  table: "In due, due account",
  online: "Stanza",
  import: "Importata",
};

function Games() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin", "games"],
    queryFn: () => unwrap(adminGames()),
    refetchInterval: 15_000,
  });
  const act = useMutation({
    mutationFn: (input: { gameId: number; action: "annulla" | "elimina" }) =>
      unwrap(adminGameAction({ data: input })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }),
    onError: (err) => window.alert(err instanceof Error ? err.message : "Operazione non riuscita."),
  });
  return (
    <Section title="Partite">
      <p className="text-xs text-muted">Prima quelle in corso, poi le ultime 200 concluse.</p>
      {!q.data ? (
        <Loading error={q.error} />
      ) : (
        <Table head={["#", "Bianco", "Nero", "Tipo", "Stato", "Mosse", "Apertura", "Inizio", ""]}>
          {q.data.map((g) => (
            <tr key={g.id} className="border-b border-line/60">
              <td className="px-2 py-2 text-xs text-muted">{g.id}</td>
              <td className="px-2 py-2">{g.white}</td>
              <td className="px-2 py-2">{g.black}</td>
              <td className="px-2 py-2 text-xs">
                {MODE_LABEL[g.mode] ?? g.mode}
                {g.rated ? " · valutata" : ""}
                {g.room ? ` · ${g.room}` : ""}
              </td>
              <td className="px-2 py-2 text-xs">
                {g.status === "finished" ? (
                  <span>
                    {g.result ?? "—"} <span className="text-muted">{g.reason ?? ""}</span>
                  </span>
                ) : (
                  <Badge tone="good">{g.status === "waiting" ? "in attesa" : "in corso"}</Badge>
                )}
              </td>
              <td className="px-2 py-2 text-xs tabular-nums">{g.moves}</td>
              <td className="px-2 py-2 text-xs">{g.opening ?? "—"}</td>
              <td className="px-2 py-2 text-xs whitespace-nowrap">{when(g.createdAt)}</td>
              <td className="px-2 py-2 text-right whitespace-nowrap">
                <Link
                  to="/partita/$id"
                  params={{ id: String(g.id) }}
                  className="mr-2 text-xs text-primary hover:underline"
                >
                  Apri
                </Link>
                {g.status !== "finished" ? (
                  <Small
                    onClick={() => {
                      if (
                        window.confirm(
                          `Annullare la partita #${g.id}? Nessun punto verrà assegnato.`,
                        )
                      )
                        act.mutate({ gameId: g.id, action: "annulla" });
                    }}
                  >
                    Annulla
                  </Small>
                ) : null}{" "}
                <Small
                  kind="danger"
                  onClick={() => {
                    if (window.confirm(`Eliminare la partita #${g.id}? Non si può annullare.`))
                      act.mutate({ gameId: g.id, action: "elimina" });
                  }}
                >
                  Elimina
                </Small>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Section>
  );
}

// ── Statistiche ──────────────────────────────────────────────────────────

const BUCKET_LABEL: Record<string, string> = {
  none: "Senza orologio",
  bullet: "Bullet",
  blitz: "Blitz",
  rapid: "Rapid",
  classical: "Classica",
};

function Stats() {
  const q = useQuery({ queryKey: ["admin", "stats"], queryFn: () => unwrap(adminStats()) });
  if (!q.data) return <Loading error={q.error} />;
  const s = q.data;
  const hourTop = Math.max(1, ...s.hours);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile label="Partite analizzate" value={s.analyzed} />
        <Tile label="Accuratezza media" value={s.avgAccuracy == null ? "—" : `${s.avgAccuracy}%`} />
        <Tile label="Mosse per partita" value={s.avgMoves ?? "—"} />
        <Tile label="Enigmi risolti" value={s.training.solved} />
        <Tile label="Aperture imparate" value={s.training.lines} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Tipo di partita">
          <Bars rows={s.modes.map((r) => ({ ...r, label: MODE_LABEL[r.label] ?? r.label }))} />
        </Section>
        <Section title="Cadenza">
          <Bars rows={s.buckets.map((r) => ({ ...r, label: BUCKET_LABEL[r.label] ?? r.label }))} />
        </Section>
        <Section title="Come finiscono">
          <Bars rows={s.results} />
        </Section>
        <Section title="Aperture più giocate">
          <Bars rows={s.openings} />
        </Section>
        <Section title="Punteggi dei giocatori">
          <Bars rows={s.ratings} />
        </Section>
        <Section title="I più assidui">
          <Bars
            rows={s.topPlayers.map((p) => ({ label: `${p.name} (${p.rating})`, n: p.games }))}
          />
        </Section>
      </div>
      <Section title="Contro il motore">
        {s.engine.length === 0 ? (
          <p className="text-sm text-muted">Ancora nessuna partita conclusa contro il motore.</p>
        ) : (
          <Table head={["Livello", "Partite", "Vinte", "Patte", "Perse"]}>
            {s.engine.map((e) => (
              <tr key={e.level} className="border-b border-line/60 tabular-nums">
                <td className="px-2 py-2">{e.level}</td>
                <td className="px-2 py-2">{e.games}</td>
                <td className="px-2 py-2 text-good">{e.wins}</td>
                <td className="px-2 py-2">{e.draws}</td>
                <td className="px-2 py-2 text-bad">{e.losses}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
      <Section title="Orari di gioco">
        <div className="flex h-28 items-end gap-1">
          {s.hours.map((n, h) => (
            <div
              key={h}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
              title={`${h}:00 — ${n} partite`}
            >
              <span
                className="w-full rounded-t bg-primary"
                style={{ height: `${(n / hourTop) * 100}%` }}
              />
              <span className="text-[10px] text-muted">{h % 3 === 0 ? h : ""}</span>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

// ── Regolazioni ──────────────────────────────────────────────────────────

function Settings() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => unwrap(adminGetSettings()),
  });
  const [draft, setDraft] = useState<SiteSettings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (s: SiteSettings) => unwrap(adminSaveSettings({ data: s })),
    onSuccess: (s) => {
      setDraft(s);
      setMsg("Regolazioni salvate.");
      void qc.invalidateQueries({ queryKey: ["public-settings"] });
      void qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (err) => setMsg(err instanceof Error ? err.message : "Salvataggio non riuscito."),
  });
  const backup = useMutation({
    mutationFn: () => unwrap(adminBackup()),
    onSuccess: (json) => {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tavolino-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });
  const s = draft ?? q.data;
  if (!s) return <Loading error={q.error} />;
  const set = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
    setMsg(null);
    setDraft({ ...s, [key]: value });
  };
  const toggles: {
    key: "registrations" | "guests" | "guestsInLeaderboard" | "maintenance";
    label: string;
    hint: string;
  }[] = [
    {
      key: "registrations",
      label: "Registrazioni aperte",
      hint: "Chi non ha un account può crearne uno dalla pagina di accesso.",
    },
    { key: "guests", label: "Accesso come ospite", hint: "Mostra «Gioca subito come ospite»." },
    {
      key: "guestsInLeaderboard",
      label: "Ospiti in classifica",
      hint: "Se spento, la classifica mostra solo gli account.",
    },
    {
      key: "maintenance",
      label: "Manutenzione",
      hint: "Solo gli amministratori possono usare il sito; gli altri vedono un avviso.",
    },
  ];
  return (
    <div className="space-y-4">
      <Section title="Accesso e funzioni">
        <div className="space-y-3">
          {toggles.map((t) => (
            <label
              key={t.key}
              className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line bg-raised/50 p-3"
            >
              <span>
                <span className="block font-medium">{t.label}</span>
                <span className="block text-xs text-muted">{t.hint}</span>
              </span>
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 accent-[var(--color-primary)]"
                checked={s[t.key]}
                onChange={(e) => set(t.key, e.target.checked)}
              />
            </label>
          ))}
        </div>
      </Section>
      <Section title="Personalizzazione">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Avviso in cima a ogni pagina">
            <TextInput
              value={s.banner}
              maxLength={240}
              placeholder="Vuoto = nessun avviso"
              onChange={(e) => set("banner", e.target.value)}
            />
          </Field>
          <Field label="Messaggio nella pagina di accesso">
            <TextInput
              value={s.welcome}
              maxLength={240}
              onChange={(e) => set("welcome", e.target.value)}
            />
          </Field>
          <Field label="Scacchiera per i nuovi giocatori">
            <select
              value={s.defaultBoard}
              onChange={(e) => set("defaultBoard", e.target.value)}
              className="h-11 w-full rounded-xl border border-line bg-raised px-3 text-fg"
            >
              {BOARD_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Section>
      <div className="flex flex-wrap items-center gap-3">
        <Btn
          kind="primary"
          disabled={!draft || save.isPending}
          onClick={() => draft && save.mutate(draft)}
        >
          Salva regolazioni
        </Btn>
        {draft ? (
          <Btn kind="ghost" onClick={() => setDraft(null)}>
            Annulla modifiche
          </Btn>
        ) : null}
        {msg ? <p className="text-sm text-primary">{msg}</p> : null}
      </div>
      <Section title="Manutenzione dei dati">
        <p className="text-sm text-muted">
          Scarica una copia di account, profili, punteggi, partite, traguardi, enigmi e aperture in
          JSON. Password e sessioni non sono incluse.
        </p>
        <Btn kind="ghost" disabled={backup.isPending} onClick={() => backup.mutate()}>
          {backup.isPending ? "Preparo la copia…" : "Copia di sicurezza"}
        </Btn>
      </Section>
      <Section title="Azzera tutta la piattaforma">
        <p className="text-sm text-muted">
          Vale per tutti, ospiti compresi. Account, password e aspetto del tavolo restano. Per un
          solo giocatore c’è «Azzera…» nella scheda Accessi.
        </p>
        <ResetForm userId={null} who="tutti" />
      </Section>
    </div>
  );
}

// ── Registro ─────────────────────────────────────────────────────────────

function Logs() {
  const q = useQuery({
    queryKey: ["admin", "log"],
    queryFn: () => unwrap(adminLog()),
    refetchInterval: 20_000,
  });
  return (
    <Section title="Azioni dal pannello">
      {!q.data ? (
        <Loading error={q.error} />
      ) : q.data.length === 0 ? (
        <p className="text-sm text-muted">Ancora nessuna azione registrata.</p>
      ) : (
        <Table head={["Quando", "Chi", "Azione", "Su", "Dettagli"]}>
          {q.data.map((e) => (
            <tr key={e.id} className="border-b border-line/60">
              <td className="px-2 py-2 text-xs whitespace-nowrap">{when(e.at)}</td>
              <td className="px-2 py-2">{e.admin}</td>
              <td className="px-2 py-2">{e.action}</td>
              <td className="px-2 py-2">{e.target ?? "—"}</td>
              <td className="px-2 py-2 text-xs text-muted">{e.detail ?? ""}</td>
            </tr>
          ))}
        </Table>
      )}
    </Section>
  );
}
