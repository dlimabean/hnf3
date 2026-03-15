import { NextResponse } from "next/server";
import { broadcastRoomUpdate } from "@/server/realtime/socket";
import {
  RoomServiceError,
  seedDiscardPickupScenarioByRoomCode,
} from "@/server/rooms/service";

type RouteContext = {
  params: Promise<{
    code: string;
  }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const result = await seedDiscardPickupScenarioByRoomCode(code);
    broadcastRoomUpdate(result.room.code);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof RoomServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unexpected error." },
      { status: 500 },
    );
  }
}
