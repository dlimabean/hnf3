import { FaceDownCard } from "@/components/cards/card-back";
import { HandCard } from "@/components/cards/hand-card";
import type { GameCardSnapshot, MeldSnapshot } from "@/components/cards/types";
import { ActionButton, StatusPill } from "@/components/table/table-ui-primitives";

export function LocalHandArea({
  activeStack,
  availableMeldTargets,
  canDiscard,
  canMeld,
  canUndoMeld,
  canUndoPickup,
  displayName,
  footCount,
  inferredTargetMeldRank,
  isDiscarding,
  isMelding,
  isMyTurn,
  isUndoing,
  isUndoingPickup,
  lastDrawnCardId,
  localPlayerIsFloating,
  onDiscard,
  onMeld,
  onToggleCard,
  onToggleTargetMeldRank,
  onUndoMeld,
  onUndoPickup,
  resolvedTargetMeldRank,
  selectedCardIds,
  selectedNaturalCount,
  sortedVisibleCards,
  wildOnlySelection,
}: {
  activeStack: string;
  availableMeldTargets: MeldSnapshot[];
  canDiscard: boolean;
  canMeld: boolean;
  canUndoMeld: boolean;
  canUndoPickup: boolean;
  displayName: string;
  footCount: number;
  inferredTargetMeldRank: string | null;
  isDiscarding: boolean;
  isMelding: boolean;
  isMyTurn: boolean;
  isUndoing: boolean;
  isUndoingPickup: boolean;
  lastDrawnCardId: string | null;
  localPlayerIsFloating: boolean;
  onDiscard: () => void;
  onMeld: () => void;
  onToggleCard: (cardId: string) => void;
  onToggleTargetMeldRank: (rank: string) => void;
  onUndoMeld: () => void;
  onUndoPickup: () => void;
  resolvedTargetMeldRank: string | null;
  selectedCardIds: string[];
  selectedNaturalCount: number;
  sortedVisibleCards: GameCardSnapshot[];
  wildOnlySelection: boolean;
}) {
  return (
    <section className="table-panel rounded-[2rem] p-5 backdrop-blur shadow-[0_18px_42px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-3xl font-semibold text-cream">{displayName}</h3>
          {isMyTurn ? <StatusPill active>Your Turn</StatusPill> : null}
          <div className="flex flex-wrap gap-2">
            <ActionButton compact disabled={!canMeld || isUndoing || isUndoingPickup || isDiscarding || isMelding} tone="secondary" onClick={onMeld} type="button">
              {isMelding ? "Playing..." : "Play Selected Meld"}
            </ActionButton>
            <ActionButton compact disabled={!canUndoMeld || isUndoing || isUndoingPickup || isDiscarding || isMelding} tone="ghost" onClick={onUndoMeld} type="button">
              {isUndoing ? "Undoing..." : "Undo Last Meld"}
            </ActionButton>
            {canUndoPickup || isUndoingPickup ? (
              <ActionButton compact disabled={!canUndoPickup || isUndoing || isUndoingPickup || isDiscarding || isMelding} tone="ghost" onClick={onUndoPickup} type="button">
                {isUndoingPickup ? "Undoing..." : "Undo Pickup"}
              </ActionButton>
            ) : null}
            <ActionButton compact disabled={!canDiscard || isUndoing || isUndoingPickup || isDiscarding || isMelding} tone="ghost" onClick={onDiscard} type="button">
              {isDiscarding ? "Discarding..." : "Discard Selected Card"}
            </ActionButton>
          </div>
          {localPlayerIsFloating ? (
            <div className="text-sm text-cream/62">Floating</div>
          ) : activeStack === "FOOT" ? (
            <div className="text-sm text-cream/62">Foot active</div>
          ) : null}
        </div>

        {footCount > 0 && activeStack !== "FOOT" ? (
          <div className="rounded-[1.2rem] border border-white/10 bg-white/5 px-3 py-2">
            <div className="flex items-center gap-3">
              <FaceDownCard compact label="Foot" count={footCount} />
            </div>
          </div>
        ) : null}
      </div>

      {availableMeldTargets.length > 0 ? (
        <div className="mt-4 flex flex-col gap-2 rounded-[1.2rem] border border-white/10 bg-white/[0.04] px-4 py-3">
          <div className="text-[11px] uppercase tracking-[0.2em] text-brass/80">Add To Meld</div>
          <div className="flex flex-wrap gap-2">
            {availableMeldTargets.map((meld) => {
              const isSelectedTarget = resolvedTargetMeldRank === meld.rank;
              const isLockedByNaturals =
                inferredTargetMeldRank === meld.rank && selectedNaturalCount > 0;

              return (
                <button
                  key={meld.rank}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                    isSelectedTarget
                      ? "border-brass/70 bg-brass text-ink"
                      : "border-white/12 bg-black/10 text-cream/72 hover:border-brass/35 hover:text-cream"
                  } ${isLockedByNaturals ? "cursor-default" : ""}`}
                  disabled={isLockedByNaturals}
                  onClick={() => onToggleTargetMeldRank(meld.rank)}
                  type="button"
                >
                  {meld.rank}
                  {meld.wildCount > 0 ? ` (${meld.wildCount} wild)` : ""}
                </button>
              );
            })}
          </div>
          <div className="text-xs text-cream/50">
            {wildOnlySelection
              ? resolvedTargetMeldRank
                ? `Wild cards will be added to the ${resolvedTargetMeldRank} meld.`
                : "Select a meld before adding only wild cards."
              : inferredTargetMeldRank
                ? `Selected naturals will play to the ${inferredTargetMeldRank} meld if it exists, or start that rank if it does not.`
                : "Choose a target meld only when you want to add wild cards without naturals."}
          </div>
        </div>
      ) : null}

      <div className="mt-5 rounded-[1.75rem] border border-brass/18 bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.01))] px-4 py-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="text-[11px] uppercase tracking-[0.24em] text-brass/85">Active Hand</div>
          <div className="text-xs text-cream/45">{sortedVisibleCards.length} cards visible</div>
        </div>
        <div className="overflow-x-auto overflow-y-visible pb-2">
          {sortedVisibleCards.length > 0 ? (
            <div className="flex min-w-max items-end px-1 py-2">
              {sortedVisibleCards.map((card, index) => {
                const isSelected = selectedCardIds.includes(card.id);

                return (
                  <div
                    key={card.id}
                    className={index === 0 ? "" : "-ml-10 sm:-ml-12"}
                    style={{ zIndex: index + 1 }}
                  >
                    <HandCard
                      card={card}
                      isNewlyDrawn={card.id === lastDrawnCardId}
                      isSelected={isSelected}
                      onClick={() => onToggleCard(card.id)}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="w-full rounded-[1.5rem] border border-dashed border-white/15 px-5 py-8 text-center text-sm text-cream/60">
              {localPlayerIsFloating
                ? "Floating with no cards in hand. When your turn returns, draw and try to complete a red book."
                : "No visible cards in the active stack right now."}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
