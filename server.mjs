import { createServer } from "node:http";
import next from "next";
import { Server as SocketIOServer } from "socket.io";

const dev = process.argv.includes("--dev");
const host = process.env.HOSTNAME ?? "0.0.0.0";
const port = Number.parseInt(process.env.PORT ?? "3000", 10);

const app = next({ dev, hostname: host, port });
const handle = app.getRequestHandler();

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
  socket.on("room:subscribe", (roomCode) => {
    if (typeof roomCode !== "string" || roomCode.trim().length === 0) {
      return;
    }

    socket.join(roomCode.toUpperCase());
  });

  socket.on("room:unsubscribe", (roomCode) => {
    if (typeof roomCode !== "string" || roomCode.trim().length === 0) {
      return;
    }

    socket.leave(roomCode.toUpperCase());
  });
});

httpServer.listen(port, host, () => {
  const mode = dev ? "development" : "production";
  console.log(`> Ready on http://${host}:${port} (${mode})`);
});
