import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Chess } from "chess.js";
import { themeById, type PieceSetId, type StoredMove } from "@/lib/chess/domain";
import { PieceDefs, PieceSvg } from "./pieces";
import { frameTexture, squareTexture } from "./textures";

type Promo = "q" | "r" | "b" | "n";

function squareName(file: number, rank: number) {
  return `${"abcdefgh"[file]}${rank + 1}`;
}

function visualOf(square: string, orientation: "white" | "black", size: number) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const f = orientation === "white" ? file : 7 - file;
  const r = orientation === "white" ? 7 - rank : rank;
  const cell = size / 8;
  return { x: f * cell, y: r * cell, cell };
}

function squareFromPoint(px: number, py: number, rect: DOMRect, orientation: "white" | "black") {
  const cell = rect.width / 8;
  const f = Math.floor((px - rect.left) / cell);
  const r = Math.floor((py - rect.top) / cell);
  if (f < 0 || r < 0 || f > 7 || r > 7) return null;
  const file = orientation === "white" ? f : 7 - f;
  const rank = orientation === "white" ? 7 - r : r;
  return squareName(file, rank);
}

/** Colori delle frecce e delle case evidenziate. */
const TONES = { good: "#7fb069", bad: "#d4785a", hint: "#e0b15a", info: "#6fa8dc" } as const;
export type Tone = keyof typeof TONES;
export type Arrow = { from: string; to: string; tone?: Tone };

type Tracked = { id: number; square: string; code: string };

/**
 * Dà ai pezzi un'identità che sopravvive alla mossa, così il pezzo scivola da una casa
 * all'altra invece di sparire e ricomparire. Chi è rimasto fermo tiene il suo numero; chi
 * è arrivato prende quello del pezzo uguale più vicino fra quelli partiti.
 */
function track(prev: Tracked[], next: { square: string; code: string }[]): Tracked[] {
  const left = new Map(prev.map((p) => [p.square, p]));
  const out: Tracked[] = [];
  const arrived: { square: string; code: string }[] = [];
  for (const n of next) {
    const same = left.get(n.square);
    if (same && same.code === n.code) {
      out.push(same);
      left.delete(n.square);
    } else arrived.push(n);
  }
  let id = prev.reduce((a, p) => Math.max(a, p.id), 0);
  for (const n of arrived) {
    let best: Tracked | null = null;
    let far = 99;
    for (const p of left.values()) {
      if (p.code !== n.code) continue;
      const d = Math.hypot(
        p.square.charCodeAt(0) - n.square.charCodeAt(0),
        p.square.charCodeAt(1) - n.square.charCodeAt(1),
      );
      if (d < far) {
        far = d;
        best = p;
      }
    }
    if (best) left.delete(best.square);
    out.push({ ...n, id: best ? best.id : ++id });
  }
  return out.sort((a, b) => a.id - b.id);
}

const NAMES: Record<string, string> = {
  p: "pedone",
  n: "cavallo",
  b: "alfiere",
  r: "torre",
  q: "donna",
  k: "re",
};

export function Board({
  fen,
  orientation,
  themeId,
  pieceSet,
  coords,
  dots,
  lastMove,
  movable,
  onMove,
  arrows = [],
  marks = {},
  turned = null,
}: {
  fen: string;
  orientation: "white" | "black";
  themeId: string;
  pieceSet: PieceSetId;
  coords: boolean;
  dots: boolean;
  lastMove: Pick<StoredMove, "from" | "to"> | null;
  movable: boolean;
  onMove: (from: string, to: string, promotion?: Promo) => void;
  arrows?: Arrow[];
  /** Case da evidenziare: casa → tono. */
  marks?: Record<string, Tone>;
  /** Colore di chi siede dall'altra parte dello schermo: i suoi pezzi si disegnano capovolti. */
  turned?: "w" | "b" | null;
}) {
  const theme = themeById(themeId);
  const wrap = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);
  const legal = useMemo(() => {
    if (!selected) return [];
    return chess.moves({ square: selected as "a1", verbose: true });
  }, [chess, selected]);
  const dests = new Set<string>(legal.map((m) => m.to));
  const captures = new Set<string>(
    legal.filter((m) => m.isCapture() || m.isEnPassant()).map((m) => m.to),
  );
  const pieces: { square: string; code: string }[] = [];
  chess.board().forEach((row, r) => {
    row.forEach((p, f) => {
      if (!p) return;
      pieces.push({ square: squareName(f, 7 - r), code: `${p.color}${p.type}` });
    });
  });
  const [tracked, setTracked] = useState(() => ({ fen, items: track([], pieces) }));
  if (tracked.fen !== fen) {
    setTracked({ fen, items: track(tracked.items, pieces) });
    if (selected) setSelected(null);
    if (promo) setPromo(null);
  }
  /** Casa in cui il pezzo è stato appena posato a mano: lì non serve l'animazione. */
  const [dropped, setDropped] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const king = chess.isCheck()
    ? (pieces.find((p) => p.code === `${chess.turn()}k`)?.square ?? null)
    : null;

  function tryMove(from: string, to: string) {
    const move = chess.moves({ square: from as "a1", verbose: true }).find((m) => m.to === to);
    if (!move) {
      setSelected(null);
      return;
    }
    if (move.promotion) {
      setPromo({ from, to });
      setSelected(null);
      return;
    }
    setSelected(null);
    onMove(from, to);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!movable) return;
    const step: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    if (event.key === "Escape") {
      setSelected(null);
      setPromo(null);
      return;
    }
    if (step[event.key]) {
      event.preventDefault();
      const flip = orientation === "white" ? 1 : -1;
      const now = cursor ?? (orientation === "white" ? "e2" : "e7");
      const f = now.charCodeAt(0) - 97 + step[event.key][0] * flip;
      const r = Number(now[1]) - 1 + step[event.key][1] * flip;
      if (cursor) {
        if (f >= 0 && f < 8 && r >= 0 && r < 8) setCursor(squareName(f, r));
      } else setCursor(now);
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && cursor) {
      event.preventDefault();
      setDropped(null);
      if (selected && dests.has(cursor)) tryMove(selected, cursor);
      else {
        const piece = pieces.find((p) => p.square === cursor);
        setSelected(piece && piece.code[0] === chess.turn() ? cursor : null);
      }
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!movable || !wrap.current || event.button > 0) return;
    setDropped(null);
    setCursor(null);
    const square = squareFromPoint(
      event.clientX,
      event.clientY,
      wrap.current.getBoundingClientRect(),
      orientation,
    );
    if (!square) return;
    const piece = pieces.find((p) => p.square === square);
    const turn = chess.turn();
    if (piece && piece.code[0] === turn) {
      setSelected(square);
      setDrag({ from: square, x: event.clientX, y: event.clientY });
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (selected && dests.has(square)) {
      tryMove(selected, square);
    } else {
      setSelected(null);
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag) return;
    setDrag({ ...drag, x: event.clientX, y: event.clientY });
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!drag || !wrap.current) {
      setDrag(null);
      return;
    }
    const from = drag.from;
    const start = visualOf(from, orientation, wrap.current.clientWidth);
    const rect = wrap.current.getBoundingClientRect();
    const moved =
      Math.hypot(
        event.clientX - rect.left - start.x - start.cell / 2,
        event.clientY - rect.top - start.y - start.cell / 2,
      ) > 10;
    const square = squareFromPoint(event.clientX, event.clientY, rect, orientation);
    setDrag(null);
    if (square && square !== from && dests.has(square)) {
      setDropped(square);
      tryMove(from, square);
      return;
    }
    if (!moved) setSelected(from);
  }

  const at = cursor ? pieces.find((p) => p.square === cursor) : null;
  const spoken = cursor
    ? `${cursor}${at ? `, ${NAMES[at.code[1]]} ${at.code[0] === "w" ? "bianco" : "nero"}` : ", vuota"}${selected === cursor ? ", selezionata" : dests.has(cursor) ? ", mossa possibile" : ""}`
    : "";
  const framed = Boolean(theme.frame);
  /** Spessore della cornice, in % del lato. */
  const rim = framed ? 4.2 : 0;
  const coordsInSquares = coords && !framed;
  const turnedClass = (code: string) => (code[0] === turned ? "rotate-180" : "");
  return (
    <div
      className={`relative w-full ${framed ? "rounded-md shadow-2xl" : ""}`}
      style={{
        aspectRatio: "1",
        background:
          framed && theme.texture
            ? `${frameTexture(theme.texture)} center / cover, ${theme.frame!.base}`
            : undefined,
        boxShadow: framed
          ? "inset 0 0 0 1px rgba(255,255,255,0.08), inset 0 2px 6px rgba(0,0,0,0.5), 0 18px 40px -12px rgba(0,0,0,0.7)"
          : undefined,
      }}
    >
      <PieceDefs />
      {framed && coords
        ? Array.from({ length: 8 }, (_, i) => {
            const file = orientation === "white" ? i : 7 - i;
            const rank = orientation === "white" ? 7 - i : i;
            const step = (100 - 2 * rim) / 8;
            const style = { color: theme.frame!.ink, textShadow: "0 1px 0 rgba(0,0,0,0.45)" };
            return (
              <span key={i}>
                <span
                  className="absolute -translate-x-1/2 -translate-y-1/2 font-display text-[clamp(8px,1.6vw,12px)] leading-none"
                  style={{ ...style, left: `${rim + step * (i + 0.5)}%`, top: `${100 - rim / 2}%` }}
                >
                  {String.fromCharCode(97 + file)}
                </span>
                <span
                  className="absolute -translate-x-1/2 -translate-y-1/2 font-display text-[clamp(8px,1.6vw,12px)] leading-none"
                  style={{ ...style, left: `${rim / 2}%`, top: `${rim + step * (i + 0.5)}%` }}
                >
                  {rank + 1}
                </span>
              </span>
            );
          })
        : null}
      <div
        ref={wrap}
        className={`absolute touch-none overflow-hidden select-none ${framed ? "" : "rounded-sm shadow-xl"}`}
        style={{
          inset: `${rim}%`,
          boxShadow: framed
            ? "0 0 0 1.5px rgba(0,0,0,0.55), 0 0 0 3px rgba(255,255,255,0.10)"
            : undefined,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setCursor(null)}
        tabIndex={movable ? 0 : -1}
        role="group"
        aria-label={`Scacchiera. Muove il ${chess.turn() === "w" ? "Bianco" : "Nero"}. Frecce per spostarsi, Invio per scegliere.`}
      >
        <span className="sr-only" aria-live="polite">
          {spoken}
        </span>
        {Array.from({ length: 64 }, (_, i) => {
          const f = i % 8;
          const r = Math.floor(i / 8);
          const file = orientation === "white" ? f : 7 - f;
          const rank = orientation === "white" ? 7 - r : r;
          const name = squareName(file, rank);
          const light = (file + rank) % 2 === 1;
          const base = light ? theme.light : theme.dark;
          // Una sola immagine grande quanto la tavola: ogni casa ne mostra il suo pezzo.
          const background = theme.texture
            ? `${squareTexture(theme.texture, light)} ${(f / 7) * 100}% ${(r / 7) * 100}% / 800% 800%, ${base}`
            : base;
          let mark: string | null = null;
          if (lastMove && (lastMove.from === name || lastMove.to === name)) mark = theme.last;
          if (selected === name) mark = theme.last;
          if (king === name) mark = theme.check;
          const cellPct = 12.5;
          return (
            <div
              key={name}
              style={{
                position: "absolute",
                left: `${f * cellPct}%`,
                top: `${r * cellPct}%`,
                width: `${cellPct}%`,
                height: `${cellPct}%`,
                background,
                color: light ? theme.coordOnLight : theme.coordOnDark,
              }}
            >
              {mark ? (
                <span
                  className="absolute inset-0"
                  style={
                    king === name
                      ? {
                          background: `radial-gradient(circle, ${mark} 0%, ${mark} 35%, transparent 75%)`,
                        }
                      : { background: mark }
                  }
                />
              ) : null}
              {marks[name] ? (
                <span
                  className="absolute inset-0"
                  style={{ background: `${TONES[marks[name]]}99` }}
                />
              ) : null}
              {cursor === name ? (
                <span
                  className="absolute inset-0 z-10"
                  style={{ boxShadow: "inset 0 0 0 3px #f4ecdf, inset 0 0 0 5px #14110e" }}
                />
              ) : null}
              {coordsInSquares && f === 0 ? (
                <span className="absolute top-0.5 left-1 text-[10px] font-medium tabular-nums">
                  {rank + 1}
                </span>
              ) : null}
              {coordsInSquares && r === 7 ? (
                <span className="absolute right-1 bottom-0.5 text-[10px] font-medium">
                  {String.fromCharCode(97 + file)}
                </span>
              ) : null}
              {dots && dests.has(name) ? (
                <span
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    width: captures.has(name) ? "82%" : "24%",
                    height: captures.has(name) ? "82%" : "24%",
                    border: captures.has(name) ? "4px solid rgba(20,17,14,0.38)" : "none",
                    background: captures.has(name) ? "transparent" : "rgba(20,17,14,0.38)",
                    boxShadow: captures.has(name) ? undefined : "0 0 0 1px rgba(255,255,255,0.12)",
                  }}
                />
              ) : null}
            </div>
          );
        })}
        <div key={orientation} className="pointer-events-none absolute inset-0">
          {tracked.items.map((p) => {
            const pos = visualOf(p.square, orientation, 100);
            return (
              <div
                key={p.id}
                className={`absolute grid place-items-center ${turnedClass(p.code)}`}
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                  width: "12.5%",
                  height: "12.5%",
                  opacity: drag?.from === p.square ? 0 : 1,
                  transition:
                    dropped === p.square ? "none" : "left 170ms ease-out, top 170ms ease-out",
                }}
              >
                <PieceSvg code={p.code} set={pieceSet} />
              </div>
            );
          })}
        </div>
        {arrows.length ? (
          <svg
            viewBox="0 0 8 8"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {arrows.map((a) => (
              <ArrowShape key={`${a.from}${a.to}`} arrow={a} orientation={orientation} />
            ))}
          </svg>
        ) : null}
        {drag && wrap.current
          ? (() => {
              const rect = wrap.current!.getBoundingClientRect();
              const piece = pieces.find((p) => p.square === drag.from);
              if (!piece) return null;
              return (
                <div
                  className={`pointer-events-none absolute z-10 grid place-items-center ${turnedClass(piece.code)}`}
                  style={{
                    width: rect.width / 8,
                    height: rect.width / 8,
                    left: drag.x - rect.left - rect.width / 16,
                    top: drag.y - rect.top - rect.width / 16,
                  }}
                >
                  <PieceSvg code={piece.code} set={pieceSet} />
                </div>
              );
            })()
          : null}
      </div>
      {promo ? (
        <div
          className={`absolute inset-0 z-20 grid place-items-center bg-bg/70 ${turnedClass(chess.turn())}`}
        >
          <div className="flex gap-2 rounded-2xl border border-line bg-surface p-3">
            {(["q", "r", "b", "n"] as Promo[]).map((p) => (
              <button
                key={p}
                type="button"
                aria-label={`Promuovi a ${NAMES[p]}`}
                className="grid h-14 w-14 place-items-center rounded-xl border border-line bg-raised transition hover:border-primary"
                onClick={() => {
                  const choice = promo;
                  setPromo(null);
                  onMove(choice.from, choice.to, p);
                }}
              >
                <PieceSvg code={`${chess.turn()}${p}`} set={pieceSet} />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Freccia da casa a casa, in unità di casa (la scacchiera è 8×8). */
function ArrowShape({ arrow, orientation }: { arrow: Arrow; orientation: "white" | "black" }) {
  const a = visualOf(arrow.from, orientation, 8);
  const b = visualOf(arrow.to, orientation, 8);
  const [x1, y1, x2, y2] = [a.x + 0.5, a.y + 0.5, b.x + 0.5, b.y + 0.5];
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const color = TONES[arrow.tone ?? "hint"];
  const [bx, by] = [x2 - ux * 0.42, y2 - uy * 0.42];
  return (
    <g opacity={0.82}>
      <line
        x1={x1 + ux * 0.28}
        y1={y1 + uy * 0.28}
        x2={bx}
        y2={by}
        stroke={color}
        strokeWidth={0.17}
        strokeLinecap="round"
      />
      <polygon
        points={`${x2 - ux * 0.02},${y2 - uy * 0.02} ${bx - uy * 0.24},${by + ux * 0.24} ${bx + uy * 0.24},${by - ux * 0.24}`}
        fill={color}
      />
    </g>
  );
}
