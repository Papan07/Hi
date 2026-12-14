"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { AuthUser } from "@/components/auth-portal";

export type CallType = "audio" | "video";
export type CallStatus = "idle" | "outgoing" | "incoming" | "connected";

export interface CallPeerInfo {
  id: string;
  name: string;
  handle: string;
  initials: string;
  conversationId: string;
}

interface IncomingOfferPayload {
  fromUserId: string;
  fromSocketId: string;
  conversationId: string;
  callType: CallType;
  offer: RTCSessionDescriptionInit;
  caller: {
    id: string;
    name: string;
    handle: string;
    initials: string;
  };
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ],
};

export function useWebRtcCall(
  socketRef: React.MutableRefObject<Socket | null>,
  currentUser: AuthUser
) {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [callType, setCallType] = useState<CallType>("audio");
  const [peer, setPeer] = useState<CallPeerInfo | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const incomingOfferRef = useRef<IncomingOfferPayload | null>(null);
  const remoteSocketIdRef = useRef<string | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const peerRef = useRef<CallPeerInfo | null>(null);

  const cleanupMediaAndPc = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    incomingOfferRef.current = null;
    remoteSocketIdRef.current = null;
    pendingCandidatesRef.current = [];
    peerRef.current = null;

    setLocalStream(null);
    setRemoteStream(null);
    setMicMuted(false);
    setCameraOff(false);
    setElapsedSeconds(0);
    setPeer(null);
    setStatus("idle");
  }, []);

  useEffect(() => {
    if (status !== "connected") return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
    };
  }, [cleanupMediaAndPc]);

  const flushCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queue = pendingCandidatesRef.current;
    pendingCandidatesRef.current = [];
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates.
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (targetUserId: string, stream: MediaStream) => {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const incomingMedia = new MediaStream();
      setRemoteStream(incomingMedia);

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
        } else {
          incomingMedia.addTrack(event.track);
        }
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate || !socketRef.current) return;
        socketRef.current.emit("webrtc:ice-candidate", {
          toUserId: targetUserId,
          toSocketId: remoteSocketIdRef.current ?? undefined,
          candidate: event.candidate.toJSON(),
        });
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === "failed" ||
          pc.connectionState === "disconnected" ||
          pc.connectionState === "closed"
        ) {
          cleanupMediaAndPc();
        }
      };

      return pc;
    },
    [cleanupMediaAndPc, socketRef]
  );

  const attachSocketHandlers = useCallback(
    (socket: Socket) => {
      const onOffer = (payload: IncomingOfferPayload) => {
        if (pcRef.current) {
          socket.emit("webrtc:reject", {
            toUserId: payload.fromUserId,
            toSocketId: payload.fromSocketId,
            reason: "User is busy on another call",
          });
          return;
        }
        incomingOfferRef.current = payload;
        remoteSocketIdRef.current = payload.fromSocketId;
        const callerPeer: CallPeerInfo = {
          id: payload.caller.id,
          name: payload.caller.name,
          handle: payload.caller.handle,
          initials: payload.caller.initials,
          conversationId: payload.conversationId,
        };
        peerRef.current = callerPeer;
        setPeer(callerPeer);
        setCallType(payload.callType);
        setCallError(null);
        setStatus("incoming");
      };

      const onAnswer = async (payload: {
        fromSocketId: string;
        answer: RTCSessionDescriptionInit;
      }) => {
        const pc = pcRef.current;
        if (!pc) return;
        remoteSocketIdRef.current = payload.fromSocketId;
        await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
        await flushCandidates(pc);
        setStatus("connected");
      };

      const onIceCandidate = async (payload: {
        candidate: RTCIceCandidateInit;
      }) => {
        const pc = pcRef.current;
        if (!pc || !pc.remoteDescription) {
          pendingCandidatesRef.current.push(payload.candidate);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        } catch {
          // Ignore invalid candidate.
        }
      };

      const onReject = (payload: { reason?: string }) => {
        setCallError(payload.reason || "Call declined.");
        cleanupMediaAndPc();
      };

      const onUnavailable = (payload: { reason?: string }) => {
        setCallError(payload.reason || "User is unavailable.");
        cleanupMediaAndPc();
      };

      const onHangup = () => {
        cleanupMediaAndPc();
      };

      socket.on("webrtc:offer", onOffer);
      socket.on("webrtc:answer", onAnswer);
      socket.on("webrtc:ice-candidate", onIceCandidate);
      socket.on("webrtc:reject", onReject);
      socket.on("webrtc:unavailable", onUnavailable);
      socket.on("webrtc:hangup", onHangup);

      return () => {
        socket.off("webrtc:offer", onOffer);
        socket.off("webrtc:answer", onAnswer);
        socket.off("webrtc:ice-candidate", onIceCandidate);
        socket.off("webrtc:reject", onReject);
        socket.off("webrtc:unavailable", onUnavailable);
        socket.off("webrtc:hangup", onHangup);
      };
    },
    [cleanupMediaAndPc, flushCandidates]
  );

  const startCall = useCallback(
    async (targetPeer: CallPeerInfo, type: CallType) => {
      setCallError(null);

      if (!socketRef.current?.connected) {
        setCallError(
          "Real-time socket is not connected. Start the app with `npm run dev` (Socket.IO server)."
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setCallError("Audio/Video calling requires browser media permissions.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: type === "video",
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        peerRef.current = targetPeer;
        setPeer(targetPeer);
        setCallType(type);
        setStatus("outgoing");

        const pc = createPeerConnection(targetPeer.id, stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socketRef.current.emit("webrtc:offer", {
          toUserId: targetPeer.id,
          conversationId: targetPeer.conversationId,
          callType: type,
          offer,
          caller: {
            id: currentUser.id,
            name: currentUser.name,
            handle: currentUser.username
              ? `@${currentUser.username}`
              : currentUser.email,
            initials: currentUser.name.slice(0, 2).toUpperCase(),
          },
        });
      } catch (err) {
        cleanupMediaAndPc();
        setCallError(
          err instanceof Error
            ? err.message
            : "Could not access microphone or camera."
        );
      }
    },
    [cleanupMediaAndPc, createPeerConnection, currentUser, socketRef]
  );

  const acceptCall = useCallback(async () => {
    const incoming = incomingOfferRef.current;
    if (!incoming || !socketRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incoming.callType === "video",
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(incoming.fromUserId, stream);
      await pc.setRemoteDescription(new RTCSessionDescription(incoming.offer));
      await flushCandidates(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socketRef.current.emit("webrtc:answer", {
        toUserId: incoming.fromUserId,
        toSocketId: incoming.fromSocketId,
        conversationId: incoming.conversationId,
        answer,
      });

      setStatus("connected");
    } catch (err) {
      socketRef.current?.emit("webrtc:reject", {
        toUserId: incoming.fromUserId,
        toSocketId: incoming.fromSocketId,
        reason: "Could not access media devices",
      });
      cleanupMediaAndPc();
      setCallError(
        err instanceof Error
          ? err.message
          : "Could not access microphone or camera."
      );
    }
  }, [cleanupMediaAndPc, createPeerConnection, flushCandidates, socketRef]);

  const declineCall = useCallback(() => {
    const incoming = incomingOfferRef.current;
    if (incoming && socketRef.current) {
      socketRef.current.emit("webrtc:reject", {
        toUserId: incoming.fromUserId,
        toSocketId: incoming.fromSocketId,
        reason: "Call declined",
      });
    }
    cleanupMediaAndPc();
  }, [cleanupMediaAndPc, socketRef]);

  const endCall = useCallback(() => {
    const activePeer = peerRef.current;
    if (activePeer && socketRef.current) {
      socketRef.current.emit("webrtc:hangup", {
        toUserId: activePeer.id,
        conversationId: activePeer.conversationId,
      });
    }
    cleanupMediaAndPc();
  }, [cleanupMediaAndPc, socketRef]);

  const toggleMic = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  }, [micMuted]);

  const toggleCamera = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextOff = !cameraOff;
    localStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff;
    });
    setCameraOff(nextOff);
  }, [cameraOff]);

  return {
    status,
    callType,
    peer,
    callError,
    clearCallError: () => setCallError(null),
    micMuted,
    cameraOff,
    elapsedSeconds,
    localStream,
    remoteStream,
    attachSocketHandlers,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMic,
    toggleCamera,
  };
}
