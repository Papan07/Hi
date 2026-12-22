import "dotenv/config";
import crypto from "node:crypto";
import { createServer } from "node:http";
import next from "next";
import { Server as SocketIOServer } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "localhost";
const port = Number.parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

function getAuthSecret() {
  return process.env.AUTH_SECRET || process.env.SUPABASE_SECRET_KEY || "";
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function verifySessionCookie(token) {
  const secret = getAuthSecret();
  if (!token || !secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
    if (
      !parsed?.sub ||
      !parsed?.email ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return { userId: String(parsed.sub), email: String(parsed.email) };
  } catch {
    return null;
  }
}

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    if (req.url && req.url.startsWith("/api/socketio")) {
      return;
    }
    void handle(req, res);
  });

  const io = new SocketIOServer(httpServer, {
    path: "/api/socketio",
    addTrailingSlash: false,
    cors: {
      origin: true,
      credentials: true,
    },
  });

  // Expose io on globalThis so Next.js Route Handlers can broadcast DB updates immediately.
  globalThis.__io = io;

  // Map<userId, Set<socketId>> for multi-tab online presence.
  const onlineSocketsByUser = new Map();
  globalThis.__onlineUsers = onlineSocketsByUser;

  function getOnlineUserIds() {
    return Array.from(onlineSocketsByUser.keys());
  }

  io.use((socket, nextMiddleware) => {
    const cookies = parseCookies(socket.handshake.headers.cookie);
    const session = verifySessionCookie(cookies.hi_session);
    if (!session) {
      return nextMiddleware(new Error("Unauthorized"));
    }
    socket.data.userId = session.userId;
    socket.data.email = session.email;
    return nextMiddleware();
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);

    let sockets = onlineSocketsByUser.get(userId);
    const wasOffline = !sockets || sockets.size === 0;
    if (!sockets) {
      sockets = new Set();
      onlineSocketsByUser.set(userId, sockets);
    }
    sockets.add(socket.id);

    // Send full online list to the connecting client.
    socket.emit("presence:list", { userIds: getOnlineUserIds() });

    if (wasOffline) {
      io.emit("presence:change", { userId, online: true });
    }

    // Typing indicators
    socket.on("chat:typing", (payload) => {
      if (!payload?.toUserId || !payload?.conversationId) return;
      io.to(`user:${payload.toUserId}`).emit("chat:typing", {
        conversationId: String(payload.conversationId),
        fromUserId: userId,
        isTyping: Boolean(payload.isTyping),
      });
    });

    // WebRTC signaling events (audio & video calls)
    socket.on("webrtc:offer", (payload) => {
      const toUserId = typeof payload?.toUserId === "string" ? payload.toUserId : "";
      if (!toUserId) return;

      const peerOnline = onlineSocketsByUser.has(toUserId);
      if (!peerOnline) {
        socket.emit("webrtc:unavailable", {
          toUserId,
          reason: "User is currently offline on Hiee!.",
        });
        return;
      }

      io.to(`user:${toUserId}`).emit("webrtc:offer", {
        fromUserId: userId,
        fromSocketId: socket.id,
        conversationId: payload.conversationId,
        callType: payload.callType === "video" ? "video" : "audio",
        offer: payload.offer,
        caller: payload.caller,
      });
    });

    socket.on("webrtc:answer", (payload) => {
      const toUserId = typeof payload?.toUserId === "string" ? payload.toUserId : "";
      if (!toUserId) return;

      const target = payload.toSocketId ? payload.toSocketId : `user:${toUserId}`;
      io.to(target).emit("webrtc:answer", {
        fromUserId: userId,
        fromSocketId: socket.id,
        conversationId: payload.conversationId,
        answer: payload.answer,
      });
    });

    socket.on("webrtc:ice-candidate", (payload) => {
      const toUserId = typeof payload?.toUserId === "string" ? payload.toUserId : "";
      if (!toUserId || !payload?.candidate) return;

      const target = payload.toSocketId ? payload.toSocketId : `user:${toUserId}`;
      io.to(target).emit("webrtc:ice-candidate", {
        fromUserId: userId,
        fromSocketId: socket.id,
        candidate: payload.candidate,
      });
    });

    socket.on("webrtc:reject", (payload) => {
      const toUserId = typeof payload?.toUserId === "string" ? payload.toUserId : "";
      if (!toUserId) return;

      const target = payload.toSocketId ? payload.toSocketId : `user:${toUserId}`;
      io.to(target).emit("webrtc:reject", {
        fromUserId: userId,
        reason: payload.reason || "Call declined",
      });
    });

    socket.on("webrtc:hangup", (payload) => {
      const toUserId = typeof payload?.toUserId === "string" ? payload.toUserId : "";
      if (!toUserId) return;

      io.to(`user:${toUserId}`).emit("webrtc:hangup", {
        fromUserId: userId,
        conversationId: payload.conversationId,
      });
    });

    socket.on("disconnect", () => {
      const set = onlineSocketsByUser.get(userId);
      if (!set) return;
      set.delete(socket.id);
      if (set.size === 0) {
        onlineSocketsByUser.delete(userId);
        io.emit("presence:change", { userId, online: false });
      }
    });
  });

  function startListening(currentPort, attemptsLeft = 10) {
    const onListening = () => {
      httpServer.off("error", onError);
      console.log(
        `> Hiee! Chat + Socket.IO server listening at http://${hostname}:${currentPort}`
      );
    };

    const onError = (err) => {
      httpServer.off("listening", onListening);
      if (
        err &&
        err.code === "EADDRINUSE" &&
        !process.env.PORT &&
        dev &&
        attemptsLeft > 0
      ) {
        const nextPort = currentPort + 1;
        console.warn(
          `⚠ Port ${currentPort} is already in use, trying port ${nextPort} instead...`
        );
        startListening(nextPort, attemptsLeft - 1);
        return;
      }
      console.error(err);
      process.exit(1);
    };

    httpServer.once("error", onError);
    httpServer.once("listening", onListening);
    httpServer.listen(currentPort);
  }

  startListening(port);
});
