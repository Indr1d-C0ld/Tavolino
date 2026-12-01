import { useMemo, useRef, useState, type PointerEvent } from "react";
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
}: {
  fen: string;
  orientation: "white" | "black";
  themeId: string;
  pieceSet: PieceSetId;
  coords: boolean;
  dots: boolean;
  lastMove: StoredMove | null;
  movable: boolean;
  onMove: (from: string, to: string, promotion?: Promo) => void;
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
  const king = chess.isCheck()
    ? (pieces.find((p) => p.code === `${chess.turn()}k`)?.square ?? null)
    : null;

  function tryMove(from: string, to: string) {
    const move = chess.moves({ square: from as "a1", verbose: true }).find((m) => m.to === to);
    if (!move) {
      setSelected(null);
      return;
    }
    if (
      move.promotion ||
      (move.piece === "p" && (to[1] === "8" || to[1] === "1") && !move.promotion)
    ) {
      const needs = chess
        .moves({ square: from as "a1", verbose: true })
        .some((m) => m.to === to && (m.promotion || to[1] === "8" || to[1] === "1"));
      if (needs && (to[1] === "8" || to[1] === "1") && move.piece === "p") {
        setPromo({ from, to });
        setSelected(null);
        return;
      }
    }
    setSelected(null);
    onMove(from, to, move.promotion as Promo | undefined);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!movable || !wrap.current) return;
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
    if (square && square !== from && dests.has(square) && (moved || true)) {
      tryMove(from, square);
      return;
    }
    if (!moved) setSelected(from);
  }

  const framed = Boolean(theme.frame);
  /** Spessore della cornice, in % del lato. */
  const rim = framed ? 4.2 : 0;
  const coordsInSquares = coords && !framed;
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
      >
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
        {pieces.map((p) => {
          if (drag?.from === p.square) return null;
          const pos = visualOf(p.square, orientation, 100);
          return (
            <div
              key={p.square}
              className="pointer-events-none absolute grid place-items-center"
              style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: "12.5%", height: "12.5%" }}
            >
              <PieceSvg code={p.code} set={pieceSet} />
            </div>
          );
        })}
        {drag && wrap.current
          ? (() => {
              const rect = wrap.current!.getBoundingClientRect();
              const piece = pieces.find((p) => p.square === drag.from);
              if (!piece) return null;
              return (
                <div
                  className="pointer-events-none absolute z-10 grid place-items-center"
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
        <div className="absolute inset-0 z-20 grid place-items-center bg-bg/70">
          <div className="flex gap-2 rounded-2xl border border-line bg-surface p-3">
            {(["q", "r", "b", "n"] as Promo[]).map((p) => (
              <button
                key={p}
                type="button"
                className="grid h-14 w-14 place-items-center rounded-xl border border-line bg-raised"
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
