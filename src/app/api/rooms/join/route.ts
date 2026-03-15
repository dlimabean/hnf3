import { NextResponse } from "next/server";
import { broadcastRoomUpdate } from "@/server/realtime/socket";
import { joinRoomSchema } from "@/server/rooms/schemas";
import { joinRoom, RoomServiceError } from "@/server/rooms/service";

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const input = joinRoomSchema.parse(json);
    const result = await joinRoom(input);
    broadcastRoomUpdate(result.room.code);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof RoomServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json(
      { error: getErrorMessage(error) },
      { status: isValidationError(error) ? 400 : 500 },
    );
  }
}

function isValidationError(error: unknown): boolean {
  return !!error && typeof error === "object" && "issues" in error;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Unexpected error.";
}
