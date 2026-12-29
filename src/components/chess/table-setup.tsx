import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Btn, Chips, Field, FieldGroup, TextInput } from "@/components/ui";
import { getSeats, leaveSeat, takeSeat, type Seat } from "@/lib/server/table";

/** Come sta la scacchiera quando si gioca in due sullo stesso schermo. */
export type TableLayout = "fronte" | "gira" | "ferma";

const LAYOUTS = [
  ["fronte", "Faccia a faccia"],
  ["gira", "Gira a ogni mossa"],
  ["ferma", "Ferma"],
] as const satisfies readonly (readonly [TableLayout, string])[];

const LAYOUT_HELP: Record<TableLayout, string> = {
  fronte:
    "Dispositivo in mezzo al tavolo: ognuno vede diritti i propri pezzi e il proprio orologio.",
  gira: "Ci si passa il dispositivo: dopo ogni mossa la scacchiera si volta verso chi deve muovere.",
  ferma: "Seduti fianco a fianco: la scacchiera resta com'è.",
};

const LAYOUT_KEY = "tavolino:disposizione";

/** La disposizione scelta: è del dispositivo, non dell'account. */
export function useTableLayout(): [TableLayout, (next: TableLayout) => void] {
  const [layout, setLayout] = useState<TableLayout>("fronte");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_KEY);
      const known = LAYOUTS.find(([id]) => id === saved);
      if (known) setLayout(known[0]);
    } catch {
      /* memoria del browser non disponibile: resta quella di partenza */
    }
  }, []);
  return [
    layout,
    (next) => {
      setLayout(next);
      try {
        localStorage.setItem(LAYOUT_KEY, next);
      } catch {
        /* vale per questa visita */
      }
    },
  ];
}

export function LayoutPicker({
  value,
  onChange,
}: {
  value: TableLayout;
  onChange: (next: TableLayout) => void;
}) {
  return (
    <FieldGroup label="Scacchiera in due">
      <Chips label="Scacchiera in due" value={value} onChange={onChange} options={LAYOUTS} />
      <p className="text-xs text-muted">{LAYOUT_HELP[value]}</p>
    </FieldGroup>
  );
}

const SEATS = ["seats"];

/** Chi è seduto a questo dispositivo, oltre a chi ha fatto l'accesso. */
export function useSeats(enabled: boolean) {
  return useQuery({
    queryKey: SEATS,
    enabled,
    queryFn: async () => {
      const res = await getSeats();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}

/**
 * Il secondo giocatore scrive qui la sua password. Il campo non si riempie da solo: le
 * credenziali che il browser conosce sono quelle di chi ospita.
 */
export function SeatForm({ onSeated }: { onSeated?: (seat: Seat) => void }) {
  const qc = useQueryClient();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sit = useMutation({
    mutationFn: () => takeSeat({ data: { identifier, password } }),
    onError: () => setError("Il server non risponde: controlla la connessione e riprova."),
    onSuccess: (res) => {
      setPassword("");
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setIdentifier("");
      qc.setQueryData<Seat[]>(SEATS, (old) => [
        res.data,
        ...(old ?? []).filter((s) => s.userId !== res.data.userId),
      ]);
      onSeated?.(res.data);
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!sit.isPending) sit.mutate();
  }
  return (
    <form
      onSubmit={submit}
      autoComplete="off"
      className="space-y-3 rounded-xl border border-line bg-raised/50 p-3"
    >
      <Field label="Nome utente o email dell'altro giocatore">
        <TextInput
          name="avversario"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </Field>
      <Field label="La sua password">
        <TextInput
          type="password"
          name="password-avversario"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
      <Btn className="w-full" type="submit" disabled={sit.isPending || !identifier || !password}>
        {sit.isPending ? "Controllo…" : "Siediti"}
      </Btn>
      <p className="text-xs text-muted">
        Serve solo a dire «gioco io»: il suo account non si apre su questo dispositivo. Se il
        browser propone di salvare la password, rifiuta.
      </p>
    </form>
  );
}

/** Nella preparazione della partita: chi si siede dall'altra parte. */
export function SeatPicker({
  seats,
  rivalId,
  onRival,
}: {
  seats: Seat[];
  rivalId: string | null;
  onRival: (userId: string | null) => void;
}) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const stand = useMutation({
    mutationFn: (userId: string) => leaveSeat({ data: { userId } }),
    onSettled: () => qc.invalidateQueries({ queryKey: SEATS }),
  });
  return (
    <FieldGroup label="Dall'altra parte">
      {seats.map((seat) => {
        const on = seat.userId === rivalId;
        return (
          <div
            key={seat.userId}
            className={`flex items-center gap-2 rounded-xl border pr-3 ${on ? "border-primary bg-primary/10" : "border-line"}`}
          >
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onRival(seat.userId)}
              className="flex h-11 min-w-0 flex-1 items-baseline gap-2 px-3 text-left text-sm"
            >
              <span className={`truncate leading-[2.75rem] ${on ? "text-primary" : ""}`}>
                {seat.name}
              </span>
              <span className="text-xs text-muted tabular-nums">{seat.rating}</span>
            </button>
            <button
              type="button"
              className="text-xs text-muted hover:text-fg"
              disabled={stand.isPending}
              onClick={() => {
                if (on) onRival(null);
                stand.mutate(seat.userId);
              }}
            >
              Alzati
            </button>
          </div>
        );
      })}
      {!seats.length || adding ? (
        <SeatForm
          onSeated={(seat) => {
            setAdding(false);
            onRival(seat.userId);
          }}
        />
      ) : (
        <button
          type="button"
          className="text-sm text-muted underline-offset-4 hover:underline"
          onClick={() => setAdding(true)}
        >
          Gioca un'altra persona
        </button>
      )}
    </FieldGroup>
  );
}
