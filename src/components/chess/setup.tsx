import { LayoutPicker, SeatPicker, type TableLayout } from "./table-setup";
import { Btn, Chips, Field, FieldGroup, TextInput } from "@/components/ui";
import { sharedScreen } from "@/lib/chess/clock";
import { LEVELS, TIME_PRESETS, bucketLabel, bucketOf, levelById } from "@/lib/chess/domain";
import type { Seat } from "@/lib/server/table";

/** Modalità che si possono scegliere per una partita nuova. */
export type PlayMode = "engine" | "local" | "table" | "online";

/** Preparazione di una partita nuova. */
export function Setup(props: {
  mode: PlayMode;
  setMode: (m: PlayMode) => void;
  /** Nome di chi ha fatto l'accesso: in due il colore è il suo. */
  name: string;
  /** Un profilo ospite non ha password: può giocare in due solo con un nome scritto a mano. */
  anonymous: boolean;
  seats: Seat[];
  rivalId: string | null;
  setRivalId: (userId: string | null) => void;
  layout: TableLayout;
  setLayout: (next: TableLayout) => void;
  color: "white" | "black" | "random";
  setColor: (c: "white" | "black" | "random") => void;
  preset: string;
  setPreset: (id: string) => void;
  useCustom: boolean;
  setUseCustom: (v: boolean) => void;
  customMin: number;
  setCustomMin: (n: number) => void;
  customInc: number;
  setCustomInc: (n: number) => void;
  level: number;
  setLevel: (n: number) => void;
  rated: boolean;
  setRated: (v: boolean) => void;
  guest: string;
  setGuest: (v: string) => void;
  fen: string;
  setFen: (v: string) => void;
  code: string;
  setCode: (v: string) => void;
  busy: boolean;
  error: string | null;
  onStart: () => void;
  onJoin: () => void;
  onSettings: () => void;
}) {
  const shared = sharedScreen(props.mode);
  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl">Nuova partita</h2>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["engine", "Motore", props.mode === "engine"],
            [props.anonymous ? "local" : "table", "In due", shared],
            ["online", "Stanza", props.mode === "online"],
          ] as const
        ).map(([id, label, on]) => (
          <button
            key={label}
            type="button"
            onClick={() => (on ? undefined : props.setMode(id))}
            aria-pressed={on}
            className={`h-11 rounded-xl border text-sm ${on ? "border-primary bg-primary text-primary-ink" : "border-line bg-raised text-fg"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {shared ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Di persona, sullo stesso tablet o telefono: la scacchiera è una sola, in mezzo a voi.
          </p>
          <Chips
            label="Chi gioca con te"
            value={props.mode === "table" ? "table" : "local"}
            onChange={(id) => props.setMode(id)}
            options={
              props.anonymous
                ? ([["local", "Un ospite"]] as const)
                : ([
                    ["table", "Un giocatore registrato"],
                    ["local", "Un ospite"],
                  ] as const)
            }
          />
          {props.mode === "table" ? (
            <SeatPicker seats={props.seats} rivalId={props.rivalId} onRival={props.setRivalId} />
          ) : (
            <Field label="Nome dell'ospite">
              <TextInput value={props.guest} onChange={(e) => props.setGuest(e.target.value)} />
            </Field>
          )}
          {props.anonymous ? (
            <p className="text-xs text-muted">
              Con un giocatore registrato si gioca dopo essere entrati con il proprio account.
            </p>
          ) : null}
        </div>
      ) : null}
      <FieldGroup label={shared ? `Colore di ${props.name}` : "Colore"}>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["white", "Bianco"],
              ["black", "Nero"],
              ["random", "Caso"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => props.setColor(id)}
              aria-pressed={props.color === id}
              className={`h-11 rounded-xl border text-sm ${props.color === id ? "border-primary text-primary" : "border-line text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </FieldGroup>
      <FieldGroup label="Tempo">
        <div className="flex flex-wrap gap-2">
          {TIME_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => props.setPreset(p.id)}
              className={`h-10 rounded-full border px-3 text-sm ${!props.useCustom && props.preset === p.id ? "border-primary text-primary" : "border-line text-muted"}`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => props.setUseCustom(true)}
            className={`h-10 rounded-full border px-3 text-sm ${props.useCustom ? "border-primary text-primary" : "border-line text-muted"}`}
          >
            Altro
          </button>
        </div>
        {props.useCustom ? (
          <div className="grid grid-cols-2 gap-2">
            <TextInput
              type="number"
              min={1}
              max={180}
              value={props.customMin}
              onChange={(e) => props.setCustomMin(Number(e.target.value))}
              aria-label="Minuti"
            />
            <TextInput
              type="number"
              min={0}
              max={180}
              value={props.customInc}
              onChange={(e) => props.setCustomInc(Number(e.target.value))}
              aria-label="Incremento in secondi"
            />
          </div>
        ) : (
          <p className="text-xs text-muted">
            {(() => {
              const p = TIME_PRESETS.find((t) => t.id === props.preset) ?? TIME_PRESETS[0];
              return bucketLabel(bucketOf(p.initialMs, p.incrementMs));
            })()}
          </p>
        )}
      </FieldGroup>
      {props.mode === "engine" ? (
        <div className="space-y-2">
          <span className="text-xs tracking-wide text-muted uppercase">Avversario</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Forza del motore">
            {LEVELS.map((l) => (
              <button
                key={l.level}
                type="button"
                aria-pressed={props.level === l.level}
                onClick={() => props.setLevel(l.level)}
                className={`flex h-10 items-center justify-between gap-1 rounded-xl border px-2.5 text-[13px] transition ${
                  props.level === l.level
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-line text-muted hover:border-muted hover:text-fg"
                }`}
              >
                <span className="truncate">{l.name}</span>
                <span className="text-xs tabular-nums">{l.rating}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">{levelById(props.level).blurb}</p>
        </div>
      ) : null}
      {props.mode !== "local" ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            disabled={Boolean(props.fen.trim())}
            checked={props.rated && !props.fen.trim()}
            onChange={(e) => props.setRated(e.target.checked)}
          />
          {props.fen.trim() ? "Da una posizione scelta: non valutata" : "Partita valutata"}
        </label>
      ) : (
        <p className="text-xs text-muted">Contro un ospite il punteggio non si muove.</p>
      )}
      {shared ? <LayoutPicker value={props.layout} onChange={props.setLayout} /> : null}
      <details open={Boolean(props.fen.trim())}>
        <summary className="cursor-pointer text-sm text-muted hover:text-fg">
          Parti da un'altra posizione
        </summary>
        <div className="mt-2">
          <Field label="Posizione in formato FEN">
            <TextInput
              value={props.fen}
              placeholder="Vuoto: posizione di partenza"
              onChange={(e) => props.setFen(e.target.value)}
            />
          </Field>
        </div>
      </details>
      {props.error ? <p className="text-sm text-bad">{props.error}</p> : null}
      <Btn
        kind="primary"
        className="w-full"
        disabled={props.busy || (props.mode === "table" && !props.rivalId)}
        onClick={props.onStart}
      >
        {props.mode === "online" ? "Apri stanza" : "Inizia"}
      </Btn>
      <div className="border-t border-line pt-3">
        <Field label="Entra in una stanza">
          <div className="flex gap-2">
            <TextInput
              value={props.code}
              onChange={(e) => props.setCode(e.target.value.toUpperCase())}
              placeholder="Codice"
            />
            <Btn kind="ghost" onClick={props.onJoin}>
              Entra
            </Btn>
          </div>
        </Field>
      </div>
      <button
        type="button"
        className="text-sm text-muted underline-offset-4 hover:underline"
        onClick={props.onSettings}
      >
        Aspetto del tavolo
      </button>
    </div>
  );
}
