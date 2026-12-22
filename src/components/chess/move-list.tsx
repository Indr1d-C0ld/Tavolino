import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Btn } from "@/components/ui";
import { itSan } from "@/lib/chess/domain";

export type MoveMark = { glyph: string; tone: string };

/** Elenco delle mosse a coppie: un clic porta la scacchiera a quel punto. */
export function MoveList({
  sans,
  offset = 0,
  firstNumber = 1,
  here,
  onPick,
  marks,
  className = "",
}: {
  sans: string[];
  /** 1 se comincia il Nero. */
  offset?: number;
  firstNumber?: number;
  /** Semimosse giocate nella posizione mostrata. */
  here: number;
  onPick?: (ply: number) => void;
  marks?: (MoveMark | null)[];
  className?: string;
}) {
  const list = useRef<HTMLOListElement>(null);
  // La mossa corrente resta in vista scorrendo solo l'elenco, mai la pagina.
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>("[data-here=true]");
    if (!box || !item) return;
    const top = item.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + item.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = top - box.clientHeight / 2;
  }, [here, sans.length]);
  if (!sans.length) return <p className="text-sm text-muted">Nessuna mossa.</p>;
  const rows = Math.ceil((sans.length + offset) / 2);
  const cell = (slot: number) => {
    const i = slot - offset;
    if (i < 0) return <span className="px-2 text-muted">…</span>;
    if (i >= sans.length) return <span />;
    const on = here === i + 1;
    const mark = marks?.[i];
    return (
      <button
        type="button"
        data-here={on}
        aria-current={on ? "step" : undefined}
        disabled={!onPick}
        onClick={() => onPick?.(i + 1)}
        className={`rounded-md px-2 py-0.5 text-left transition ${
          on ? "bg-primary/15 text-primary" : onPick ? "hover:bg-raised" : ""
        }`}
      >
        {itSan(sans[i])}
        {mark?.glyph ? (
          <span className={`ml-1 text-xs font-semibold ${mark.tone}`}>{mark.glyph}</span>
        ) : null}
      </button>
    );
  };
  return (
    <ol ref={list} className={`space-y-0.5 overflow-auto pr-1 text-sm tabular-nums ${className}`}>
      {Array.from({ length: rows }, (_, r) => (
        <li key={r} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1">
          <span className="text-muted">{firstNumber + r}.</span>
          {cell(r * 2)}
          {cell(r * 2 + 1)}
        </li>
      ))}
    </ol>
  );
}

/** Inizio / indietro / avanti / fine, anche con le frecce della tastiera. */
export function StepButtons({
  index,
  total,
  onStep,
}: {
  index: number;
  total: number;
  onStep: (n: number) => void;
}) {
  const latest = useRef({ index, total, onStep });
  latest.current = { index, total, onStep };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      // Nei campi di testo e sulla scacchiera le frecce servono ad altro.
      if (e.defaultPrevented || t?.closest("input, textarea, select, [role=group][tabindex='0']"))
        return;
      const { index: i, total: n, onStep: go } = latest.current;
      if (e.key === "ArrowLeft") go(Math.max(0, i - 1));
      else if (e.key === "ArrowRight") go(Math.min(n, i + 1));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const b = "flex-1 px-0";
  return (
    <div className="flex gap-2">
      <Btn className={b} aria-label="Inizio" disabled={index <= 0} onClick={() => onStep(0)}>
        <ChevronsLeft className="size-4" />
      </Btn>
      <Btn
        className={b}
        aria-label="Mossa precedente"
        disabled={index <= 0}
        onClick={() => onStep(index - 1)}
      >
        <ChevronLeft className="size-4" />
      </Btn>
      <Btn
        className={b}
        aria-label="Mossa successiva"
        disabled={index >= total}
        onClick={() => onStep(index + 1)}
      >
        <ChevronRight className="size-4" />
      </Btn>
      <Btn className={b} aria-label="Fine" disabled={index >= total} onClick={() => onStep(total)}>
        <ChevronsRight className="size-4" />
      </Btn>
    </div>
  );
}
