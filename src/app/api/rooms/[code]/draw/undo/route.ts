import { NextResponse } from "next/server";
import { broadcastRoomUpdate } from "@/server/realtime/socket";
import { undoDiscardPickupSchema } from "@/server/rooms/schemas";
import { RoomServiceError, undoDiscardPickupByRoomCode } from "@/server/rooms/service";

type RouteContext = {
  params: Promise<{
    code: string;
  }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const json = await request.json();
    const input = undoDiscardPickupSchema.parse(json);
    const result = await undoDiscardPickupByRoomCode(code, input);
    broadcastRoomUpdate(result.room.code);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof RoomServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unexpected error." },
      { status: isValidationError(error) ? 400 : 500 },
    );
  }
}

function isValidationError(error: unknown): boolean {
  return !!error && typeof error === "object" && "issues" in error;
}
