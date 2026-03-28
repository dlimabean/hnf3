import { createServer } from "node:http";
import { PrismaClient, GameEventType } from "@prisma/client";
import next from "next";
import { Server as SocketIOServer } from "socket.io";

const dev = process.argv.includes("--dev");
const host = process.env.HOSTNAME ?? "0.0.0.0";
const port = Number.parseInt(process.env.PORT ?? "3000", 10);

const app = next({ dev, hostname: host, port });
const handle = app.getRequestHandler();
const prisma =
  globalThis.__hnf_prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__hnf_prisma = prisma;
}

await app.prepare();

const httpServer = createServer((request, response) => {
  handle(request, response);
});

const io = new SocketIOServer(httpServer, {
  path: "/socket.io",
  cors: {
    origin: true,
    credentials: true,
  },
});

globalThis.__hnf_io = io;

io.on("connection", (socket) => {
  socket.on("room:subscribe", async (payload) => {
    const subscription = normalizeSubscriptionPayload(payload);

    if (!subscription) {
      return;
    }

    socket.data.hnfRoomCode = subscription.roomCode;
    socket.data.hnfPlayerId = subscription.playerId;

    socket.join(subscription.roomCode);

    const changed = await markSeatConnection({
      connected: true,
      playerId: subscription.playerId,
      roomCode: subscription.roomCode,
      socketId: socket.id,
    });

    if (changed) {
      emitRoomUpdate(subscription.roomCode);
    }
  });

  socket.on("room:unsubscribe", async (payload) => {
    const subscription =
      normalizeSubscriptionPayload(payload) ??
      normalizeSubscriptionPayload({
        playerId: socket.data.hnfPlayerId,
        roomCode: socket.data.hnfRoomCode,
      });

    if (!subscription) {
      return;
    }

    socket.leave(subscription.roomCode);

    const changed = await markSeatConnection({
      connected: false,
      playerId: subscription.playerId,
      roomCode: subscription.roomCode,
      socketId: socket.id,
    });

    socket.data.hnfRoomCode = undefined;
    socket.data.hnfPlayerId = undefined;

    if (changed) {
      emitRoomUpdate(subscription.roomCode);
    }
  });

  socket.on("disconnect", async () => {
    const roomCode = socket.data.hnfRoomCode;
    const playerId = socket.data.hnfPlayerId;

    if (typeof roomCode !== "string" || typeof playerId !== "string") {
      return;
    }

    const changed = await markSeatConnection({
      connected: false,
      playerId,
      roomCode,
      socketId: socket.id,
    });

    if (changed) {
      emitRoomUpdate(roomCode);
    }
  });
});

httpServer.listen(port, host, () => {
  const mode = dev ? "development" : "production";
  console.log(`> Ready on http://${host}:${port} (${mode})`);
});

function normalizeSubscriptionPayload(payload) {
  if (typeof payload === "string" && payload.trim().length > 0) {
    return {
      roomCode: payload.toUpperCase(),
      playerId: null,
    };
  }

  if (!payload || typeof payload !== "object") {
    return null;
  }

  const roomCode =
    typeof payload.roomCode === "string" && payload.roomCode.trim().length > 0
      ? payload.roomCode.toUpperCase()
      : null;
  const playerId =
    typeof payload.playerId === "string" && payload.playerId.trim().length > 0
      ? payload.playerId
      : null;

  if (!roomCode) {
    return null;
  }

  return {
    roomCode,
    playerId,
  };
}

async function markSeatConnection({ connected, playerId, roomCode, socketId }) {
  if (!playerId) {
    return false;
  }

  const room = await prisma.room.findUnique({
    where: { code: roomCode },
    select: {
      id: true,
      matchId: true,
      seats: {
        where: { playerId },
        select: {
          id: true,
          isConnected: true,
        },
        take: 1,
      },
    },
  });

  const seat = room?.seats[0];

  if (!room || !seat) {
    return false;
  }

  const now = new Date();

  if (connected) {
    await prisma.$transaction(async (tx) => {
      await tx.roomSeat.update({
        where: { id: seat.id },
        data: {
          isConnected: true,
          lastSeenAt: now,
        },
      });

      await tx.connectionSession.upsert({
        where: { socketId },
        update: {
          disconnectedAt: null,
          lastHeartbeatAt: now,
        },
        create: {
          playerId,
          roomId: room.id,
          socketId,
          lastHeartbeatAt: now,
        },
      });

      if (!seat.isConnected && room.matchId) {
        await tx.gameEvent.create({
          data: {
            matchId: room.matchId,
            playerId,
            type: GameEventType.PLAYER_RECONNECTED,
            payload: {
              playerId,
              roomCode,
              socketId,
            },
          },
        });
      }
    });

    return !seat.isConnected;
  }

  return prisma.$transaction(async (tx) => {
    await tx.connectionSession.updateMany({
      where: {
        socketId,
        disconnectedAt: null,
      },
      data: {
        disconnectedAt: now,
        lastHeartbeatAt: now,
      },
    });

    const activeConnectionCount = await tx.connectionSession.count({
      where: {
        playerId,
        roomId: room.id,
        disconnectedAt: null,
      },
    });

    if (activeConnectionCount > 0) {
      return false;
    }

    await tx.roomSeat.update({
      where: { id: seat.id },
      data: {
        isConnected: false,
        lastSeenAt: now,
      },
    });

    if (seat.isConnected && room.matchId) {
      await tx.gameEvent.create({
        data: {
          matchId: room.matchId,
          playerId,
          type: GameEventType.PLAYER_DISCONNECTED,
          payload: {
            playerId,
            roomCode,
            socketId,
          },
        },
      });
    }

    return seat.isConnected;
  });
}

function emitRoomUpdate(roomCode) {
  const payload = {
    roomCode,
    updatedAt: new Date().toISOString(),
  };

  io.to(roomCode).emit("room:updated", payload);
}
