"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthUser } from "@/components/auth-portal";

export type CallType = "audio" | "video";
export type CallStatus = "idle" | "outgoing" | "incoming" | "connected";

export interface CallPeerInfo {
  id: string;
  name: string;
  handle: string;
  initials: string;
  avatarUrl?: string | null;
  conversationId: string;
}

interface IncomingOfferPayload {
  fromUserId: string;
  conversationId: string;
  callType: CallType;
  offer: RTCSessionDescriptionInit;
  renegotiate?: boolean;
  caller: {
    id: string;
    name: string;
    handle: string;
    initials: string;
    avatarUrl?: string | null;
  };
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ],
};

interface NativeCallBridge {
  startCallService?: (peerName: string, callType: string) => void;
  setSpeakerphoneOn?: (enabled: boolean) => void;
  stopCallService?: () => void;
}

function getNativeCallBridge(): NativeCallBridge | null {
  if (typeof window === "undefined") return null;
  return (
    (window as unknown as { HieeNativeCall?: NativeCallBridge })
      .HieeNativeCall ?? null
  );
}

interface UseWebRtcCallOptions {
  currentUser: AuthUser;
  isRealtimeConnected: boolean;
  isPeerOnline: (userId: string) => boolean;
  onlineUserIds?: Set<string>;
  sendSignal: (
    targetUserId: string,
    event: string,
    payload: Record<string, unknown>
  ) => Promise<void>;
}

export function useWebRtcCall({
  currentUser,
  isRealtimeConnected: _isRealtimeConnected,
  isPeerOnline,
  onlineUserIds: _onlineUserIds,
  sendSignal,
}: UseWebRtcCallOptions) {
  void _isRealtimeConnected;
  void _onlineUserIds;
  const [status, setStatus] = useState<CallStatus>("idle");
  const [callType, setCallType] = useState<CallType>("audio");
  const [peer, setPeer] = useState<CallPeerInfo | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [peerRinging, setPeerRinging] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const incomingOfferRef = useRef<IncomingOfferPayload | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const localCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const peerRef = useRef<CallPeerInfo | null>(null);
  const statusRef = useRef<CallStatus>("idle");
  const micMutedRef = useRef(false);
  const cameraOffRef = useRef(false);
  const speakerOnRef = useRef(false);
  const facingModeRef = useRef<"user" | "environment">("user");
  const acceptingRef = useRef(false);
  const outgoingOfferSentWhileOnlineRef = useRef(false);
  const peerRingingRef = useRef(false);
  const disconnectGraceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    peerRingingRef.current = peerRinging;
  }, [peerRinging]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const cleanupMediaAndPc = useCallback(() => {
    if (disconnectGraceTimerRef.current !== null) {
      window.clearTimeout(disconnectGraceTimerRef.current);
      disconnectGraceTimerRef.current = null;
    }
    getNativeCallBridge()?.stopCallService?.();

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
    pendingCandidatesRef.current = [];
    localCandidatesRef.current = [];
    peerRef.current = null;
    acceptingRef.current = false;
    outgoingOfferSentWhileOnlineRef.current = false;

    setLocalStream(null);
    setRemoteStream(null);
    micMutedRef.current = false;
    cameraOffRef.current = false;
    speakerOnRef.current = false;
    facingModeRef.current = "user";
    setMicMuted(false);
    setCameraOff(false);
    setSpeakerOn(false);
    setElapsedSeconds(0);
    setPeerRinging(false);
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

  // Retry sending the call offer while outgoing until the recipient's phone acknowledges ringing
  useEffect(() => {
    if (status !== "outgoing" || !peer) return;
    let attempts = 0;

    const retryTimer = window.setInterval(() => {
      if (peerRingingRef.current || attempts >= 12) {
        window.clearInterval(retryTimer);
        return;
      }
      const pc = pcRef.current;
      if (!pc?.localDescription) return;
      attempts += 1;

      void sendSignal(peer.id, "webrtc:offer", {
        fromUserId: currentUser.id,
        conversationId: peer.conversationId,
        callType,
        offer: pc.localDescription,
        caller: {
          id: currentUser.id,
          name: currentUser.name,
          handle: currentUser.username
            ? `@${currentUser.username}`
            : currentUser.email,
          initials: currentUser.name.slice(0, 2).toUpperCase(),
          avatarUrl: currentUser.avatarUrl ?? null,
        },
      });
    }, 2500);

    return () => {
      window.clearInterval(retryTimer);
    };
  }, [callType, currentUser, peer, sendSignal, status]);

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
          const stream = event.streams[0];
          setRemoteStream(new MediaStream(stream.getTracks()));
        } else {
          incomingMedia.addTrack(event.track);
          setRemoteStream(new MediaStream(incomingMedia.getTracks()));
        }
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const candidateJson = event.candidate.toJSON();
        localCandidatesRef.current.push(candidateJson);
        void sendSignal(targetUserId, "webrtc:ice-candidate", {
          fromUserId: currentUser.id,
          candidate: candidateJson,
        });
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === "connected" ||
          pc.connectionState === "connecting"
        ) {
          if (disconnectGraceTimerRef.current !== null) {
            window.clearTimeout(disconnectGraceTimerRef.current);
            disconnectGraceTimerRef.current = null;
          }
          return;
        }

        if (pc.connectionState === "disconnected") {
          if (disconnectGraceTimerRef.current === null) {
            disconnectGraceTimerRef.current = window.setTimeout(() => {
              disconnectGraceTimerRef.current = null;
              if (pcRef.current?.connectionState === "disconnected") {
                cleanupMediaAndPc();
              }
            }, 8000);
          }
          return;
        }

        if (
          pc.connectionState === "failed" ||
          pc.connectionState === "closed"
        ) {
          cleanupMediaAndPc();
        }
      };

      return pc;
    },
    [cleanupMediaAndPc, currentUser.id, sendSignal]
  );

  const handleSignalEvent = useCallback(
    async (eventName: string, rawPayload: unknown) => {
      const payload = (rawPayload ?? {}) as Record<string, unknown>;

      if (eventName === "webrtc:offer") {
        const offerPayload = payload as unknown as IncomingOfferPayload;
        if (!offerPayload?.fromUserId || !offerPayload?.offer) return;

        // Handle in-call renegotiation (e.g. upgrading audio call to video)
        if (
          offerPayload.renegotiate &&
          pcRef.current &&
          peerRef.current?.id === offerPayload.fromUserId
        ) {
          const pc = pcRef.current;
          await pc.setRemoteDescription(
            new RTCSessionDescription(offerPayload.offer)
          );
          await flushCandidates(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (offerPayload.callType === "video") {
            setCallType("video");
          }
          await sendSignal(offerPayload.fromUserId, "webrtc:answer", {
            fromUserId: currentUser.id,
            conversationId: offerPayload.conversationId,
            answer,
            renegotiate: true,
          });
          return;
        }

        // Deduplicate retried offers for the same incoming call and re-acknowledge ringing
        if (
          incomingOfferRef.current &&
          incomingOfferRef.current.fromUserId === offerPayload.fromUserId &&
          incomingOfferRef.current.conversationId === offerPayload.conversationId
        ) {
          if (statusRef.current === "incoming" && !acceptingRef.current) {
            void sendSignal(offerPayload.fromUserId, "webrtc:ringing", {
              fromUserId: currentUser.id,
              conversationId: offerPayload.conversationId,
            });
          }
          return;
        }

        if (pcRef.current || incomingOfferRef.current) {
          void sendSignal(offerPayload.fromUserId, "webrtc:reject", {
            fromUserId: currentUser.id,
            reason: "User is busy on another call",
          });
          return;
        }

        incomingOfferRef.current = offerPayload;
        const callerPeer: CallPeerInfo = {
          id: offerPayload.caller.id,
          name: offerPayload.caller.name,
          handle: offerPayload.caller.handle,
          initials: offerPayload.caller.initials,
          avatarUrl: offerPayload.caller.avatarUrl ?? null,
          conversationId: offerPayload.conversationId,
        };
        peerRef.current = callerPeer;
        setPeer(callerPeer);
        setCallType(offerPayload.callType === "video" ? "video" : "audio");
        setCallError(null);
        setStatus("incoming");
        void sendSignal(offerPayload.fromUserId, "webrtc:ringing", {
          fromUserId: currentUser.id,
          conversationId: offerPayload.conversationId,
        });
        return;
      }

      if (eventName === "webrtc:ringing") {
        if (peerRef.current && payload.fromUserId === peerRef.current.id) {
          setPeerRinging(true);
          const pc = pcRef.current;
          if (statusRef.current === "outgoing" && pc?.localDescription) {
            void sendSignal(peerRef.current.id, "webrtc:offer", {
              fromUserId: currentUser.id,
              conversationId: peerRef.current.conversationId,
              callType,
              offer: pc.localDescription,
              caller: {
                id: currentUser.id,
                name: currentUser.name,
                handle: currentUser.username
                  ? `@${currentUser.username}`
                  : currentUser.email,
                initials: currentUser.name.slice(0, 2).toUpperCase(),
                avatarUrl: currentUser.avatarUrl ?? null,
              },
            });
            for (const candidate of localCandidatesRef.current) {
              void sendSignal(peerRef.current.id, "webrtc:ice-candidate", {
                fromUserId: currentUser.id,
                candidate,
              });
            }
          }
        }
        return;
      }

      if (eventName === "webrtc:answer") {
        const pc = pcRef.current;
        const answer = payload.answer as RTCSessionDescriptionInit | undefined;
        if (!pc || !answer || pc.signalingState === "stable") return;
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushCandidates(pc);
        if (peerRef.current) {
          for (const candidate of localCandidatesRef.current) {
            void sendSignal(peerRef.current.id, "webrtc:ice-candidate", {
              fromUserId: currentUser.id,
              candidate,
            });
          }
        }
        setStatus("connected");
        return;
      }

      if (eventName === "webrtc:ice-candidate") {
        const candidate = payload.candidate as RTCIceCandidateInit | undefined;
        if (!candidate) return;
        const pc = pcRef.current;
        if (!pc || !pc.remoteDescription) {
          pendingCandidatesRef.current.push(candidate);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore invalid candidate.
        }
        return;
      }

      if (eventName === "webrtc:reject") {
        setCallError(
          typeof payload.reason === "string" && payload.reason
            ? payload.reason
            : "Call declined."
        );
        cleanupMediaAndPc();
        return;
      }

      if (eventName === "webrtc:unavailable") {
        setCallError(
          typeof payload.reason === "string" && payload.reason
            ? payload.reason
            : "User is unavailable."
        );
        cleanupMediaAndPc();
        return;
      }

      if (eventName === "webrtc:hangup") {
        cleanupMediaAndPc();
      }
    },
    [callType, cleanupMediaAndPc, currentUser, flushCandidates, sendSignal]
  );

  const startCall = useCallback(
    async (targetPeer: CallPeerInfo, type: CallType) => {
      setCallError(null);

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setCallError(
          "You appear to be offline. Turn on your internet to place a call."
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setCallError("Audio/Video calling requires browser media permissions.");
        return;
      }

      try {
        localCandidatesRef.current = [];
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: type === "video" ? { facingMode: "user" } : false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: type === "video",
          });
        }
        facingModeRef.current = "user";
        localStreamRef.current = stream;
        setLocalStream(stream);
        const peerWasOnline = isPeerOnline(targetPeer.id);
        outgoingOfferSentWhileOnlineRef.current = peerWasOnline;
        peerRef.current = targetPeer;
        setPeer(targetPeer);
        setPeerRinging(peerWasOnline);
        setCallType(type);
        const defaultSpeaker = type === "video";
        speakerOnRef.current = defaultSpeaker;
        setSpeakerOn(defaultSpeaker);
        setStatus("outgoing");

        const pc = createPeerConnection(targetPeer.id, stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        getNativeCallBridge()?.startCallService?.(targetPeer.name, type);

        const callerInfo = {
          id: currentUser.id,
          name: currentUser.name,
          handle: currentUser.username
            ? `@${currentUser.username}`
            : currentUser.email,
          initials: currentUser.name.slice(0, 2).toUpperCase(),
          avatarUrl: currentUser.avatarUrl ?? null,
        };

        void fetch("/api/chat/calls/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: targetPeer.conversationId,
            calleeId: targetPeer.id,
            callType: type,
            offer,
            caller: callerInfo,
          }),
        }).catch(() => {});

        await sendSignal(targetPeer.id, "webrtc:offer", {
          fromUserId: currentUser.id,
          conversationId: targetPeer.conversationId,
          callType: type,
          offer,
          caller: callerInfo,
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
    [
      cleanupMediaAndPc,
      createPeerConnection,
      currentUser,
      isPeerOnline,
      sendSignal,
    ]
  );

  const acceptCall = useCallback(async () => {
    const incoming = incomingOfferRef.current;
    if (!incoming || acceptingRef.current) return;
    acceptingRef.current = true;

    try {
      localCandidatesRef.current = [];
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video:
            incoming.callType === "video" ? { facingMode: "user" } : false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: incoming.callType === "video",
        });
      }
      facingModeRef.current = "user";
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(incoming.fromUserId, stream);
      await pc.setRemoteDescription(new RTCSessionDescription(incoming.offer));
      await flushCandidates(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      getNativeCallBridge()?.startCallService?.(
        incoming.caller.name,
        incoming.callType
      );
      const defaultSpeaker = incoming.callType === "video";
      speakerOnRef.current = defaultSpeaker;
      setSpeakerOn(defaultSpeaker);

      await sendSignal(incoming.fromUserId, "webrtc:answer", {
        fromUserId: currentUser.id,
        conversationId: incoming.conversationId,
        answer,
      });

      void fetch("/api/chat/calls/notify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          peerId: incoming.fromUserId,
          action: "accept",
        }),
      }).catch(() => {});

      setStatus("connected");
    } catch (err) {
      await sendSignal(incoming.fromUserId, "webrtc:reject", {
        fromUserId: currentUser.id,
        reason: "Could not access media devices",
      });
      cleanupMediaAndPc();
      setCallError(
        err instanceof Error
          ? err.message
          : "Could not access microphone or camera."
      );
    }
  }, [
    cleanupMediaAndPc,
    createPeerConnection,
    currentUser.id,
    flushCandidates,
    sendSignal,
  ]);

  const declineCall = useCallback(() => {
    const incoming = incomingOfferRef.current;
    if (incoming) {
      void sendSignal(incoming.fromUserId, "webrtc:reject", {
        fromUserId: currentUser.id,
        reason: "Call declined",
      });
      void fetch("/api/chat/calls/notify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          peerId: incoming.fromUserId,
          action: "decline",
        }),
      }).catch(() => {});
    }
    cleanupMediaAndPc();
  }, [cleanupMediaAndPc, currentUser.id, sendSignal]);

  const endCall = useCallback(() => {
    const activePeer = peerRef.current;
    if (activePeer) {
      void sendSignal(activePeer.id, "webrtc:hangup", {
        fromUserId: currentUser.id,
        conversationId: activePeer.conversationId,
      });
      void fetch("/api/chat/calls/notify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          peerId: activePeer.id,
          action: "cancel",
        }),
      }).catch(() => {});
    }
    cleanupMediaAndPc();
  }, [cleanupMediaAndPc, currentUser.id, sendSignal]);

  const toggleMic = useCallback(() => {
    const nextMuted = !micMutedRef.current;
    micMutedRef.current = nextMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    if (pcRef.current) {
      pcRef.current.getSenders().forEach((sender) => {
        if (sender.track && sender.track.kind === "audio") {
          sender.track.enabled = !nextMuted;
        }
      });
    }
    setMicMuted(nextMuted);
  }, []);

  const toggleCamera = useCallback(() => {
    const nextOff = !cameraOffRef.current;
    cameraOffRef.current = nextOff;
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !nextOff;
      });
    }
    if (pcRef.current) {
      pcRef.current.getSenders().forEach((sender) => {
        if (sender.track && sender.track.kind === "video") {
          sender.track.enabled = !nextOff;
        }
      });
    }
    setCameraOff(nextOff);
  }, []);

  const toggleSpeaker = useCallback(() => {
    const nextSpeaker = !speakerOnRef.current;
    speakerOnRef.current = nextSpeaker;
    getNativeCallBridge()?.setSpeakerphoneOn?.(nextSpeaker);
    setSpeakerOn(nextSpeaker);
  }, []);

  const switchCamera = useCallback(async () => {
    if (!localStreamRef.current || !navigator.mediaDevices?.getUserMedia) return;
    const nextFacing =
      facingModeRef.current === "user" ? "environment" : "user";
    try {
      let newCamStream: MediaStream;
      try {
        newCamStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: nextFacing } },
          audio: false,
        });
      } catch {
        newCamStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing },
          audio: false,
        });
      }
      const newVideoTrack = newCamStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const oldTracks = localStreamRef.current.getVideoTracks();
      oldTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current.addTrack(newVideoTrack);
      newVideoTrack.enabled = !cameraOffRef.current;

      if (pcRef.current) {
        const videoSender = pcRef.current
          .getSenders()
          .find((s) => s.track?.kind === "video");
        if (videoSender) {
          await videoSender.replaceTrack(newVideoTrack);
        }
      }

      facingModeRef.current = nextFacing;
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    } catch {
      // Ignore camera flip failure on single-camera devices.
    }
  }, []);

  const upgradeToVideoCall = useCallback(async () => {
    if (
      !localStreamRef.current ||
      !pcRef.current ||
      !peerRef.current ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }
    try {
      let camStream: MediaStream;
      try {
        camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: false,
        });
      } catch {
        camStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return;

      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current.addTrack(videoTrack);
      cameraOffRef.current = false;
      setCameraOff(false);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setCallType("video");

      speakerOnRef.current = true;
      setSpeakerOn(true);
      getNativeCallBridge()?.setSpeakerphoneOn?.(true);

      const pc = pcRef.current;
      const existingSender = pc
        .getSenders()
        .find((s) => s.track?.kind === "video");
      if (existingSender) {
        await existingSender.replaceTrack(videoTrack);
      } else {
        pc.addTrack(videoTrack, localStreamRef.current);
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await sendSignal(peerRef.current.id, "webrtc:offer", {
        fromUserId: currentUser.id,
        conversationId: peerRef.current.conversationId,
        callType: "video",
        renegotiate: true,
        offer,
        caller: {
          id: currentUser.id,
          name: currentUser.name,
          handle: currentUser.username
            ? `@${currentUser.username}`
            : currentUser.email,
          initials: currentUser.name.slice(0, 2).toUpperCase(),
          avatarUrl: currentUser.avatarUrl ?? null,
        },
      });
    } catch (err) {
      setCallError(
        err instanceof Error ? err.message : "Could not turn on camera."
      );
    }
  }, [currentUser, sendSignal]);

  return {
    status,
    callType,
    peer,
    callError,
    clearCallError: () => setCallError(null),
    micMuted,
    cameraOff,
    speakerOn,
    elapsedSeconds,
    peerRinging,
    localStream,
    remoteStream,
    handleSignalEvent,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMic,
    toggleCamera,
    toggleSpeaker,
    switchCamera,
    upgradeToVideoCall,
  };
}
