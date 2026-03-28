import { DiscardPileStack, DrawPileStack } from "@/components/cards/pile-stacks";
import type { GameCardSnapshot, MeldSnapshot } from "@/components/cards/types";
import { TeamZone } from "@/components/table/team-zone";

export function TableCenter({
  canDraw,
  canPickupDiscard,
  discardPileCount,
  discardPreview,
  drawPileCount,
  isDrawing,
  isPickingUp,
  northEastTeamZone,
  onDraw,
  onPickupDiscard,
  southWestTeamZone,
}: {
  canDraw: boolean;
  canPickupDiscard: boolean;
  discardPileCount: number;
  discardPreview: GameCardSnapshot[];
  drawPileCount: number;
  isDrawing: boolean;
  isPickingUp: boolean;
  northEastTeamZone: {
    label: string;
    members: string[];
    melds: MeldSnapshot[];
    redBooks: string[];
    isActive: boolean;
  };
  onDraw: () => void;
  onPickupDiscard: () => void;
  southWestTeamZone: {
    label: string;
    members: string[];
    melds: MeldSnapshot[];
    redBooks: string[];
    isActive: boolean;
  };
}) {
  return (
    <section className="felt-table rounded-[2.25rem] border border-white/10 p-5">
      <div className="grid gap-5">
        <TeamZone
          label={northEastTeamZone.label}
          members={northEastTeamZone.members}
          melds={northEastTeamZone.melds}
          redBooks={northEastTeamZone.redBooks}
          highlight={northEastTeamZone.isActive}
        />

        <div className="grid gap-4 sm:grid-cols-[0.9fr_1.35fr]">
          <DrawPileStack
            count={drawPileCount}
            disabled={!canDraw || isDrawing || isPickingUp}
            isDrawing={isDrawing}
            onClick={onDraw}
          />
          <DiscardPileStack
            count={discardPileCount}
            cards={discardPreview}
            disabled={!canPickupDiscard || isDrawing || isPickingUp}
            isPickingUp={isPickingUp}
            isPickupLegal={canPickupDiscard}
            onClick={onPickupDiscard}
          />
        </div>

        <TeamZone
          label={southWestTeamZone.label}
          members={southWestTeamZone.members}
          melds={southWestTeamZone.melds}
          redBooks={southWestTeamZone.redBooks}
          highlight={southWestTeamZone.isActive}
        />
      </div>
    </section>
  );
}
