import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function Btn({
  kind = "ghost",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "ghost" | "danger" }) {
  const look =
    kind === "primary"
      ? "bg-primary text-primary-ink hover:opacity-90"
      : kind === "danger"
        ? "border border-line bg-raised text-bad hover:bg-surface"
        : "border border-line bg-raised text-fg hover:bg-surface";
  return (
    <button
      {...props}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${look} ${className}`}
    />
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</section>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-xs tracking-wide text-muted uppercase">{label}</span>
      {children}
    </label>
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
