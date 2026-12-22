import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function Btn({
  kind = "ghost",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "ghost" | "danger" }) {
  const look =
    kind === "primary"
      ? "bg-primary text-primary-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_16px_-8px_rgba(224,177,90,0.7)] hover:brightness-105"
      : kind === "danger"
        ? "border border-line bg-raised text-bad hover:bg-surface"
        : "border border-line bg-raised text-fg hover:bg-surface";
  return (
    <button
      {...props}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${look} ${className}`}
    />
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`panel rounded-2xl border border-line bg-surface ${className}`}>
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-xs tracking-wide text-muted uppercase">{label}</span>
      {children}
    </label>
  );
}

/** Come Field, ma per un gruppo di pulsanti: una label li premerebbe con un clic sul titolo. */
export function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <span aria-hidden="true" className="block text-xs tracking-wide text-muted uppercase">
        {label}
      </span>
      {children}
    </div>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-11 w-full rounded-xl border border-line bg-raised px-3 text-fg outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:outline-primary ${props.className ?? ""}`}
    />
  );
}

/** Scelta a pillole: un gruppo di opzioni, una sola attiva. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`h-10 rounded-full border px-3.5 text-sm transition ${
            value === id
              ? "border-primary bg-primary/10 text-primary"
              : "border-line text-muted hover:border-muted hover:text-fg"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Titolo di pagina con una riga di spiegazione. */
export function PageHead({
  title,
  children,
  aside,
}: {
  title: string;
  children?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl">{title}</h1>
        {children ? <p className="mt-1 max-w-prose text-sm text-muted">{children}</p> : null}
      </div>
      {aside}
    </header>
  );
}

export function Meter({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-line"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <div
        className="h-full rounded-full bg-primary transition-[width]"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
