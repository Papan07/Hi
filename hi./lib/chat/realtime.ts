import type { Server as SocketIOServer } from "socket.io";

declare global {
  var __io: SocketIOServer | undefined;
  var __onlineUsers: Map<string, Set<string>> | undefined;
}

export function getSocketServer(): SocketIOServer | undefined {
  return globalThis.__io;
}

export function isUserOnline(userId: string): boolean {
  return Boolean(globalThis.__onlineUsers?.has(userId));
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  const io = getSocketServer();
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}
