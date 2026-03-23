import { DiscardPreview } from "@/components/cards/discard-preview";
import type { GameCardSnapshot } from "@/components/cards/types";

export function DrawPileStack({
  count,
  disabled,
  isDrawing,
  onClick,
}: {
  count: number;
  disabled: boolean;
  isDrawing: boolean;
  onClick: () => void;
}) {
  return (
    <div className="rounded-[1.6rem] border border-brass/25 bg-[linear-gradient(180deg,rgba(19,24,20,0.5),rgba(7,10,8,0.36))] p-4 shadow-card">
      <div className="text-[11px] uppercase tracking-[0.2em] text-brass/88">Draw Pile</div>
      <div className="mt-4 flex flex-col items-center text-center">
        <button
          className={`card-back relative h-24 w-20 rounded-[1.2rem] border text-center transition ${
            disabled
              ? "cursor-not-allowed border-brass/25 opacity-60"
              : "border-brass/40 hover:-translate-y-1 hover:shadow-[0_12px_26px_rgba(0,0,0,0.28)]"
          }`}
          disabled={disabled}
          onClick={onClick}
          type="button"
        >
          <div className="absolute inset-0 flex items-center justify-center text-center">
            <div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-brass">
                {isDrawing ? "Drawing" : "Deck"}
              </div>
              <div className="mt-2 text-xl font-semibold text-cream">{count}</div>
            </div>
          </div>
        </button>
        <div className="mt-4 text-[11px] uppercase tracking-[0.22em] text-brass/78">
          {isDrawing ? "Drawing..." : "Tap Deck To Draw"}
        </div>
        <div className="mt-2 max-w-[12rem] text-xs leading-5 text-cream/58">
          Start your turn here unless you legally pick up discard.
        </div>
      </div>
    </div>
  );
}

export function DiscardPileStack({
  count,
  cards,
  disabled,
  isPickingUp,
  isPickupLegal,
  onClick,
}: {
  count: number;
  cards: GameCardSnapshot[];
  disabled: boolean;
  isPickingUp: boolean;
  isPickupLegal: boolean;
  onClick: () => void;
}) {
  return (
    <div
      className={`rounded-[1.6rem] border p-4 shadow-card transition ${
        isPickupLegal
          ? "border-brass/55 bg-[linear-gradient(180deg,rgba(200,169,107,0.12),rgba(29,19,11,0.2))] shadow-[0_0_26px_rgba(200,169,107,0.16)]"
          : "border-white/12 bg-[linear-gradient(180deg,rgba(19,24,20,0.5),rgba(7,10,8,0.36))]"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-[0.2em] text-brass/88">Discard Pile</div>
        {isPickupLegal ? (
          <div className="rounded-full bg-brass/20 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-brass">
            Pickup Legal
          </div>
        ) : null}
      </div>
      <div className="mt-2 text-sm text-cream/65">{count} cards</div>
      <div className="mt-4 min-h-[130px]">
        <DiscardPreview
          cards={cards}
          disabled={disabled}
          isPickingUp={isPickingUp}
          onClick={onClick}
        />
      </div>
    </div>
  );
}
