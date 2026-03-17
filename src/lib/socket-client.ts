import { io, type Socket } from "socket.io-client";

declare global {
  interface Window {
    __hnfSocket?: Socket;
  }
}

export function getSocketClient() {
  if (typeof window === "undefined") {
    return null;
  }

  if (!window.__hnfSocket) {
    window.__hnfSocket = io({
      path: "/socket.io",
      transports: ["websocket", "polling"],
    });
  }

  return window.__hnfSocket;
}
