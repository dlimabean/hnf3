import type { Server as SocketIOServer } from "socket.io";

type RoomUpdatePayload = {
  roomCode: string;
  updatedAt: string;
};

declare global {
  var __hnf_io: SocketIOServer | undefined;
}

export function getSocketServer() {
  return globalThis.__hnf_io;
}

export function broadcastRoomUpdate(roomCode: string) {
  const io = getSocketServer();

  if (!io) {
    return;
  }

  const payload: RoomUpdatePayload = {
    roomCode,
    updatedAt: new Date().toISOString(),
  };

  io.to(roomCode).emit("room:updated", payload);
}
