import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { MoveList, StepButtons } from "./move-list";
import { LayoutPicker, SeatForm, type TableLayout } from "./table-setup";
import { Btn } from "@/components/ui";
import { sharedScreen } from "@/lib/chess/clock";
import { clockLabel, resultLabel, turnOf } from "@/lib/chess/domain";
import type { GameDTO } from "@/lib/server/chess";

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;

/** Su telefono e tablet la conferma può nascere sotto la barra in basso: si porta in vista. */
const intoView = (box: HTMLElement | null) => box?.scrollIntoView({ block: "nearest" });

/** Pannello accanto alla scacchiera mentre si gioca e a partita finita. */
export function GamePanel({
  game,
  uid,
  seated,
  error,
  thinking,
  onResign,
  onDraw,
  onUndo,
  onFlip,
  onNew,
  onRematch,
  onCopy,
  copied,
  look,
  onLook,
  onHint,
  hinting,
  layout,
  onLayout,
}: {
  game: GameDTO;
  uid: string | null;
  /** Partita fra due account: l'altro è seduto a questo dispositivo? null = non si sa ancora. */
  seated: boolean | null;
  error: string | null;
  thinking: boolean;
  onResign: (loser?: "w" | "b") => void;
  onDraw: () => void;
  onUndo: () => void;
  /** Assente quando la scacchiera si volta da sola. */
  onFlip?: () => void;
  onNew: () => void;
  onRematch?: () => void;
  onCopy: () => void;
  copied: boolean;
  look: number | null;
  onLook: (ply: number) => void;
  onHint?: () => void;
  hinting: boolean;
  layout: TableLayout;
  onLayout: (next: TableLayout) => void;
}) {
  const [asking, setAsking] = useState<"resign" | "draw" | null>(null);
  useEffect(() => setAsking(null), [game.id, game.moveCount, game.status]);

  const here = look ?? game.moves.length;
  const offset = turnOf(game.initialFen) === "b" ? 1 : 0;
  const playing = game.status === "playing";
  const host = game.ownerId === uid;
  const table = game.mode === "table";
  const shared = sharedScreen(game.mode);
  /** Chi ha il dispositivo agisce per tutti e due solo finché l'altro è seduto qui. */
  const both = shared && host && (!table || seated === true);
  const mine = game.whiteUserId === uid || game.blackUserId === uid;
  const rival = game.whiteUserId === uid ? game.blackName : game.whiteName;
  const delta = [
    game.whiteDelta != null ? `${game.whiteName} ${signed(game.whiteDelta)}` : null,
    game.blackDelta != null ? `${game.blackName} ${signed(game.blackDelta)}` : null,
  ].filter(Boolean);
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl">
          {game.status === "waiting"
            ? "Stanza aperta"
            : game.status === "finished"
              ? "Conclusa"
              : "In corso"}
        </h2>
        <span className="text-xs text-muted">{clockLabel(game.initialMs, game.incrementMs)}</span>
      </div>
      {game.opening ? <p className="text-sm text-muted">{game.opening}</p> : null}
      {game.status === "waiting" && game.roomCode ? (
        <div className="rounded-xl border border-line bg-raised p-3">
          <p className="text-xs text-muted">Codice per l'altro giocatore</p>
          <p className="font-display text-3xl tracking-[0.2em]">{game.roomCode}</p>
          <Btn kind="ghost" className="mt-2" onClick={onCopy}>
            {copied ? "Copiato" : "Copia codice"}
          </Btn>
        </div>
      ) : null}
      {game.status === "finished" ? (
        <div className="space-y-1">
          <p className="text-sm">{resultLabel(game.result, game.resultReason)}</p>
          {delta.length ? (
            <p className="text-sm tabular-nums text-primary">{delta.join(" · ")}</p>
          ) : null}
          {game.rated ? <p className="text-xs text-muted">Valutata</p> : null}
        </div>
      ) : null}
      {game.drawOffer && playing ? <p className="text-sm text-primary">Patta proposta.</p> : null}
      {table && playing && !host ? (
        <p className="text-sm text-muted">
          Si gioca sul dispositivo di {rival}: qui la segui mossa per mossa.
        </p>
      ) : null}
      {table && playing && host && seated === false ? (
        <div className="space-y-2">
          <p className="text-sm text-primary">
            Manca {rival}: per continuare serve la sua password su questo dispositivo.
          </p>
          <SeatForm />
        </div>
      ) : null}
      {table && playing && game.initialMs != null && game.clockAt == null ? (
        <p className="text-sm text-muted">L'orologio parte con la prima mossa.</p>
      ) : null}
      <MoveList
        sans={game.moves.map((m) => m.san)}
        offset={offset}
        here={here}
        onPick={onLook}
        className="max-h-56"
      />
      {game.moves.length ? (
        <StepButtons index={here} total={game.moves.length} onStep={onLook} />
      ) : null}
      {look != null && playing ? (
        <p className="text-xs text-primary">
          Stai riguardando una posizione passata: vai in fondo per continuare.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
      {asking && playing ? (
        <div
          ref={intoView}
          role="group"
          aria-label="Conferma"
          className="scroll-mb-24 space-y-2 rounded-xl border border-line p-3"
        >
          <p className="text-sm">
            {asking === "draw"
              ? "Patta: siete d'accordo tutti e due?"
              : both
                ? "Chi abbandona?"
                : "Abbandoni la partita?"}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {asking === "draw" ? (
              <Btn kind="danger" onClick={onDraw}>
                Patta
              </Btn>
            ) : both ? (
              (["w", "b"] as const).map((side) => (
                <Btn key={side} kind="danger" onClick={() => onResign(side)}>
                  <span className="truncate">{side === "w" ? game.whiteName : game.blackName}</span>
                </Btn>
              ))
            ) : (
              <Btn kind="danger" onClick={() => onResign()}>
                Abbandona
              </Btn>
            )}
            <Btn
              className={asking === "resign" && both ? "col-span-2" : ""}
              onClick={() => setAsking(null)}
            >
              Annulla
            </Btn>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {playing && host && game.mode !== "online" && !(table && (game.rated || !both)) ? (
            <Btn kind="ghost" onClick={onUndo} disabled={!game.moves.length || thinking}>
              Ritira
            </Btn>
          ) : null}
          {onHint ? (
            <Btn kind="ghost" onClick={onHint} disabled={hinting}>
              {hinting ? "Ci penso…" : "Suggerimento"}
            </Btn>
          ) : null}
          {playing && (mine || both) ? (
            <Btn kind="ghost" onClick={() => setAsking("resign")}>
              Abbandona
            </Btn>
          ) : null}
          {playing && both ? (
            <Btn kind="ghost" onClick={() => setAsking("draw")}>
              Patta d'accordo
            </Btn>
          ) : playing && mine && !shared ? (
            <Btn kind="ghost" onClick={onDraw}>
              Proponi patta
            </Btn>
          ) : null}
          {onFlip ? (
            <Btn kind="ghost" onClick={onFlip}>
              Gira
            </Btn>
          ) : null}
          {onRematch ? (
            <Btn kind="ghost" onClick={onRematch}>
              Rivincita
            </Btn>
          ) : null}
          {game.status === "finished" ? (
            <Link
              to="/partita/$id"
              params={{ id: String(game.id) }}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-ink"
            >
              Analizza
            </Link>
          ) : null}
          <Btn kind="primary" onClick={onNew}>
            Nuova
          </Btn>
        </div>
      )}
      {game.rated && playing && game.mode === "engine" ? (
        <p className="text-xs text-muted">
          Partita valutata: se ritiri una mossa smette di contare per il punteggio.
        </p>
      ) : null}
      {game.rated && playing && table ? (
        <p className="text-xs text-muted">
          Partita valutata: muove il punteggio di tutti e due e le mosse non si ritirano.
        </p>
      ) : null}
      {shared && host && playing ? <LayoutPicker value={layout} onChange={onLayout} /> : null}
    </div>
  );
}
