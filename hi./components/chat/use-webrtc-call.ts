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

export interface ConferenceParticipant {
  peer: CallPeerInfo;
  status: "outgoing" | "connected";
  ringing: boolean;
  remoteStream: MediaStream | null;
}

interface IncomingOfferPayload {
  fromUserId: string;
  conversationId: string;
  callType: CallType;
  offer: RTCSessionDescriptionInit;
  renegotiate?: boolean;
  conferencePeerJoin?: boolean;
  conferencePeers?: CallPeerInfo[];
  caller: {
    id: string;
    name: string;
    handle: string;
    initials: string;
    avatarUrl?: string | null;
    conferencePeers?: CallPeerInfo[];
  };
}

interface PeerSession {
  peer: CallPeerInfo;
  pc: RTCPeerConnection;
  remoteStream: MediaStream;
  pendingCandidates: RTCIceCandidateInit[];
  localCandidates: RTCIceCandidateInit[];
  status: "outgoing" | "connected";
  ringing: boolean;
  disconnectTimer: number | null;
  retryTimer: number | null;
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
  const [participants, setParticipants] = useState<ConferenceParticipant[]>([]);
  const [callError, setCallError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [peerRinging, setPeerRinging] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const peersMapRef = useRef<Map<string, PeerSession>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const incomingOfferRef = useRef<IncomingOfferPayload | null>(null);
  const statusRef = useRef<CallStatus>("idle");
  const callTypeRef = useRef<CallType>("audio");
  const micMutedRef = useRef(false);
  const cameraOffRef = useRef(false);
  const speakerOnRef = useRef(false);
  const facingModeRef = useRef<"user" | "environment">("user");
  const acceptingRef = useRef(false);
  const wasBackgroundedInVideoRef = useRef(false);
  const recoveringCameraRef = useRef(false);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    callTypeRef.current = callType;
  }, [callType]);

  const buildCallerInfo = useCallback(
    (conferencePeers?: CallPeerInfo[]) => ({
      id: currentUser.id,
      name: currentUser.name,
      handle: currentUser.username
        ? `@${currentUser.username}`
        : currentUser.email,
      initials: currentUser.name.slice(0, 2).toUpperCase(),
      avatarUrl: currentUser.avatarUrl ?? null,
      ...(conferencePeers && conferencePeers.length > 0
        ? { conferencePeers }
        : {}),
    }),
    [currentUser]
  );

  const cleanupMediaAndPc = useCallback(() => {
    getNativeCallBridge()?.stopCallService?.();

    for (const session of peersMapRef.current.values()) {
      if (session.disconnectTimer !== null) {
        window.clearTimeout(session.disconnectTimer);
      }
      if (session.retryTimer !== null) {
        window.clearInterval(session.retryTimer);
      }
      session.pc.onicecandidate = null;
      session.pc.ontrack = null;
      session.pc.onconnectionstatechange = null;
      session.pc.close();
    }
    peersMapRef.current.clear();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    incomingOfferRef.current = null;
    acceptingRef.current = false;

    setLocalStream(null);
    setRemoteStream(null);
    setParticipants([]);
    micMutedRef.current = false;
    cameraOffRef.current = false;
    speakerOnRef.current = false;
    facingModeRef.current = "user";
    wasBackgroundedInVideoRef.current = false;
    recoveringCameraRef.current = false;
    setMicMuted(false);
    setCameraOff(false);
    setSpeakerOn(false);
    setElapsedSeconds(0);
    setPeerRinging(false);
    setPeer(null);
    setStatus("idle");
  }, []);

  const syncParticipantsState = useCallback(() => {
    const sessions = Array.from(peersMapRef.current.values());
    if (sessions.length === 0) {
      if (!incomingOfferRef.current) {
        cleanupMediaAndPc();
      }
      return;
    }

    const list: ConferenceParticipant[] = sessions.map((s) => ({
      peer: s.peer,
      status: s.status,
      ringing: s.ringing,
      remoteStream: s.remoteStream,
    }));
    setParticipants(list);
    setPeer(sessions[0].peer);
    setRemoteStream(sessions[0].remoteStream);
    setPeerRinging(sessions.some((s) => s.ringing));

    const anyConnected = sessions.some((s) => s.status === "connected");
    const nextStatus: CallStatus = anyConnected ? "connected" : "outgoing";
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  }, [cleanupMediaAndPc]);

  const removePeerSession = useCallback(
    (peerId: string, errorIfLast?: string) => {
      const session = peersMapRef.current.get(peerId);
      if (!session) return;

      if (session.disconnectTimer !== null) {
        window.clearTimeout(session.disconnectTimer);
      }
      if (session.retryTimer !== null) {
        window.clearInterval(session.retryTimer);
      }
      session.pc.onicecandidate = null;
      session.pc.ontrack = null;
      session.pc.onconnectionstatechange = null;
      session.pc.close();
      peersMapRef.current.delete(peerId);

      if (peersMapRef.current.size === 0) {
        if (errorIfLast) {
          setCallError(errorIfLast);
        }
        cleanupMediaAndPc();
      } else {
        syncParticipantsState();
      }
    },
    [cleanupMediaAndPc, syncParticipantsState]
  );

  useEffect(() => {
    if (status !== "connected") return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  const refreshLocalVideoTrack = useCallback(async () => {
    if (
      recoveringCameraRef.current ||
      !localStreamRef.current ||
      callTypeRef.current !== "video" ||
      cameraOffRef.current ||
      (statusRef.current !== "outgoing" && statusRef.current !== "connected") ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }

    recoveringCameraRef.current = true;
    try {
      const facing = facingModeRef.current;
      let newCamStream: MediaStream;
      try {
        newCamStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false,
        });
      } catch {
        newCamStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      const newVideoTrack = newCamStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      if (!localStreamRef.current || callTypeRef.current !== "video") {
        newVideoTrack.stop();
        return;
      }

      const oldTracks = localStreamRef.current.getVideoTracks();
      oldTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current.addTrack(newVideoTrack);
      newVideoTrack.enabled = !cameraOffRef.current;

      for (const session of peersMapRef.current.values()) {
        const videoSender = session.pc
          .getSenders()
          .find((s) => s.track?.kind === "video");
        if (videoSender) {
          await videoSender.replaceTrack(newVideoTrack);
        }
      }

      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    } catch {
      // Ignore transient camera re-acquisition errors.
    } finally {
      recoveringCameraRef.current = false;
    }
  }, []);

  useEffect(() => {
    const handleAppPaused = () => {
      if (
        callTypeRef.current === "video" &&
        (statusRef.current === "outgoing" || statusRef.current === "connected")
      ) {
        wasBackgroundedInVideoRef.current = true;
      }
    };

    const handleAppResumed = () => {
      if (
        callTypeRef.current !== "video" ||
        cameraOffRef.current ||
        (statusRef.current !== "outgoing" && statusRef.current !== "connected")
      ) {
        wasBackgroundedInVideoRef.current = false;
        return;
      }

      const currentVideoTrack = localStreamRef.current?.getVideoTracks()[0];
      const trackDead =
        !currentVideoTrack ||
        currentVideoTrack.readyState === "ended" ||
        currentVideoTrack.muted;

      if (wasBackgroundedInVideoRef.current || trackDead) {
        wasBackgroundedInVideoRef.current = false;
        void refreshLocalVideoTrack();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        handleAppPaused();
      } else if (document.visibilityState === "visible") {
        handleAppResumed();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleAppResumed);
    window.addEventListener("hiee-app-paused", handleAppPaused);
    window.addEventListener("hiee-app-resumed", handleAppResumed);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleAppResumed);
      window.removeEventListener("hiee-app-paused", handleAppPaused);
      window.removeEventListener("hiee-app-resumed", handleAppResumed);
    };
  }, [refreshLocalVideoTrack]);

  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
    };
  }, [cleanupMediaAndPc]);

  const flushCandidates = useCallback(async (session: PeerSession) => {
    const queue = session.pendingCandidates;
    session.pendingCandidates = [];
    for (const candidate of queue) {
      try {
        await session.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates.
      }
    }
  }, []);

  const createPeerSession = useCallback(
    (
      targetPeer: CallPeerInfo,
      stream: MediaStream,
      initialStatus: "outgoing" | "connected",
      initialRinging: boolean
    ): PeerSession => {
      const existing = peersMapRef.current.get(targetPeer.id);
      if (existing) {
        return existing;
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const incomingMedia = new MediaStream();
      const session: PeerSession = {
        peer: targetPeer,
        pc,
        remoteStream: incomingMedia,
        pendingCandidates: [],
        localCandidates: [],
        status: initialStatus,
        ringing: initialRinging,
        disconnectTimer: null,
        retryTimer: null,
      };
      peersMapRef.current.set(targetPeer.id, session);

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          session.remoteStream = new MediaStream(event.streams[0].getTracks());
        } else {
          incomingMedia.addTrack(event.track);
          session.remoteStream = new MediaStream(incomingMedia.getTracks());
        }
        syncParticipantsState();
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const candidateJson = event.candidate.toJSON();
        session.localCandidates.push(candidateJson);
        void sendSignal(targetPeer.id, "webrtc:ice-candidate", {
          fromUserId: currentUser.id,
          candidate: candidateJson,
        });
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === "connected" ||
          pc.connectionState === "connecting"
        ) {
          if (session.disconnectTimer !== null) {
            window.clearTimeout(session.disconnectTimer);
            session.disconnectTimer = null;
          }
          if (pc.connectionState === "connected") {
            session.status = "connected";
            syncParticipantsState();
          }
          return;
        }

        if (pc.connectionState === "disconnected") {
          if (session.disconnectTimer === null) {
            session.disconnectTimer = window.setTimeout(() => {
              session.disconnectTimer = null;
              if (session.pc.connectionState === "disconnected") {
                removePeerSession(targetPeer.id);
              }
            }, 8000);
          }
          return;
        }

        if (
          pc.connectionState === "failed" ||
          pc.connectionState === "closed"
        ) {
          removePeerSession(targetPeer.id);
        }
      };

      return session;
    },
    [currentUser.id, removePeerSession, sendSignal, syncParticipantsState]
  );

  const startOfferRetryLoop = useCallback(
    (
      session: PeerSession,
      type: CallType,
      conferencePeers?: CallPeerInfo[]
    ) => {
      if (session.retryTimer !== null) {
        window.clearInterval(session.retryTimer);
      }
      let attempts = 0;
      session.retryTimer = window.setInterval(() => {
        if (
          session.ringing ||
          session.status === "connected" ||
          attempts >= 12 ||
          !peersMapRef.current.has(session.peer.id)
        ) {
          if (session.retryTimer !== null) {
            window.clearInterval(session.retryTimer);
            session.retryTimer = null;
          }
          return;
        }
        if (!session.pc.localDescription) return;
        attempts += 1;

        void sendSignal(session.peer.id, "webrtc:offer", {
          fromUserId: currentUser.id,
          conversationId: session.peer.conversationId,
          callType: type,
          offer: session.pc.localDescription,
          conferencePeers,
          caller: buildCallerInfo(conferencePeers),
        });
      }, 2500);
    },
    [buildCallerInfo, currentUser.id, sendSignal]
  );

  const handleSignalEvent = useCallback(
    async (eventName: string, rawPayload: unknown) => {
      const payload = (rawPayload ?? {}) as Record<string, unknown>;

      if (eventName === "webrtc:offer") {
        const offerPayload = payload as unknown as IncomingOfferPayload;
        if (!offerPayload?.fromUserId || !offerPayload?.offer) return;

        const existingSession = peersMapRef.current.get(
          offerPayload.fromUserId
        );

        // Handle in-call renegotiation (e.g. upgrading audio call to video)
        if (offerPayload.renegotiate && existingSession) {
          await existingSession.pc.setRemoteDescription(
            new RTCSessionDescription(offerPayload.offer)
          );
          await flushCandidates(existingSession);
          const answer = await existingSession.pc.createAnswer();
          await existingSession.pc.setLocalDescription(answer);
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

        // Auto-accept mesh peer-to-peer join when we are already in an active conference call
        if (
          offerPayload.conferencePeerJoin &&
          localStreamRef.current &&
          (statusRef.current === "outgoing" ||
            statusRef.current === "connected")
        ) {
          if (existingSession) return;
          const joinerPeer: CallPeerInfo = {
            id: offerPayload.caller?.id ?? offerPayload.fromUserId,
            name: offerPayload.caller?.name ?? "Participant",
            handle: offerPayload.caller?.handle ?? "",
            initials: offerPayload.caller?.initials ?? "U",
            avatarUrl: offerPayload.caller?.avatarUrl ?? null,
            conversationId: offerPayload.conversationId,
          };
          const session = createPeerSession(
            joinerPeer,
            localStreamRef.current,
            "connected",
            true
          );
          await session.pc.setRemoteDescription(
            new RTCSessionDescription(offerPayload.offer)
          );
          await flushCandidates(session);
          const answer = await session.pc.createAnswer();
          await session.pc.setLocalDescription(answer);
          syncParticipantsState();
          await sendSignal(offerPayload.fromUserId, "webrtc:answer", {
            fromUserId: currentUser.id,
            conversationId: offerPayload.conversationId,
            answer,
          });
          return;
        }

        // Deduplicate retried offers for the same incoming call
        if (
          incomingOfferRef.current &&
          incomingOfferRef.current.fromUserId === offerPayload.fromUserId &&
          incomingOfferRef.current.conversationId ===
            offerPayload.conversationId
        ) {
          if (statusRef.current === "incoming" && !acceptingRef.current) {
            void sendSignal(offerPayload.fromUserId, "webrtc:ringing", {
              fromUserId: currentUser.id,
              conversationId: offerPayload.conversationId,
            });
          }
          return;
        }

        if (
          peersMapRef.current.size > 0 ||
          incomingOfferRef.current
        ) {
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
        setPeer(callerPeer);
        setCallType(offerPayload.callType === "video" ? "video" : "audio");
        setCallError(null);
        statusRef.current = "incoming";
        setStatus("incoming");
        void sendSignal(offerPayload.fromUserId, "webrtc:ringing", {
          fromUserId: currentUser.id,
          conversationId: offerPayload.conversationId,
        });
        return;
      }

      if (eventName === "webrtc:ringing") {
        const fromUserId =
          typeof payload.fromUserId === "string" ? payload.fromUserId : "";
        const session = peersMapRef.current.get(fromUserId);
        if (session) {
          session.ringing = true;
          syncParticipantsState();
          if (session.status === "outgoing" && session.pc.localDescription) {
            void sendSignal(session.peer.id, "webrtc:offer", {
              fromUserId: currentUser.id,
              conversationId: session.peer.conversationId,
              callType: callTypeRef.current,
              offer: session.pc.localDescription,
              caller: buildCallerInfo(),
            });
            for (const candidate of session.localCandidates) {
              void sendSignal(session.peer.id, "webrtc:ice-candidate", {
                fromUserId: currentUser.id,
                candidate,
              });
            }
          }
        }
        return;
      }

      if (eventName === "webrtc:answer") {
        const fromUserId =
          typeof payload.fromUserId === "string" ? payload.fromUserId : "";
        const session = peersMapRef.current.get(fromUserId);
        const answer = payload.answer as RTCSessionDescriptionInit | undefined;
        if (!session || !answer || session.pc.signalingState === "stable") {
          return;
        }
        await session.pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushCandidates(session);
        for (const candidate of session.localCandidates) {
          void sendSignal(session.peer.id, "webrtc:ice-candidate", {
            fromUserId: currentUser.id,
            candidate,
          });
        }
        session.status = "connected";
        session.ringing = true;
        syncParticipantsState();
        return;
      }

      if (eventName === "webrtc:ice-candidate") {
        const fromUserId =
          typeof payload.fromUserId === "string" ? payload.fromUserId : "";
        const candidate = payload.candidate as RTCIceCandidateInit | undefined;
        const session = peersMapRef.current.get(fromUserId);
        if (!session || !candidate) return;
        if (!session.pc.remoteDescription) {
          session.pendingCandidates.push(candidate);
          return;
        }
        try {
          await session.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore invalid candidate.
        }
        return;
      }

      if (eventName === "webrtc:reject") {
        const fromUserId =
          typeof payload.fromUserId === "string" ? payload.fromUserId : "";
        const reason =
          typeof payload.reason === "string" && payload.reason
            ? payload.reason
            : "Call declined.";
        removePeerSession(fromUserId, reason);
        return;
      }

      if (eventName === "webrtc:unavailable") {
        const toUserId =
          typeof payload.toUserId === "string" ? payload.toUserId : "";
        const reason =
          typeof payload.reason === "string" && payload.reason
            ? payload.reason
            : "User is unavailable.";
        removePeerSession(toUserId, reason);
        return;
      }

      if (eventName === "webrtc:hangup") {
        const fromUserId =
          typeof payload.fromUserId === "string" ? payload.fromUserId : "";
        if (fromUserId && peersMapRef.current.has(fromUserId)) {
          removePeerSession(fromUserId);
        } else {
          cleanupMediaAndPc();
        }
      }
    },
    [
      buildCallerInfo,
      cleanupMediaAndPc,
      createPeerSession,
      currentUser.id,
      flushCandidates,
      removePeerSession,
      sendSignal,
      syncParticipantsState,
    ]
  );

  const acquireLocalMedia = useCallback(async (type: CallType) => {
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
    wasBackgroundedInVideoRef.current = false;
    recoveringCameraRef.current = false;
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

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
        const stream = await acquireLocalMedia(type);
        const peerWasOnline = isPeerOnline(targetPeer.id);
        setCallType(type);
        callTypeRef.current = type;
        const defaultSpeaker = type === "video";
        speakerOnRef.current = defaultSpeaker;
        setSpeakerOn(defaultSpeaker);

        const session = createPeerSession(
          targetPeer,
          stream,
          "outgoing",
          peerWasOnline
        );
        syncParticipantsState();

        const offer = await session.pc.createOffer();
        await session.pc.setLocalDescription(offer);

        getNativeCallBridge()?.startCallService?.(targetPeer.name, type);

        const callerInfo = buildCallerInfo();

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

        startOfferRetryLoop(session, type);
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
      acquireLocalMedia,
      buildCallerInfo,
      cleanupMediaAndPc,
      createPeerSession,
      currentUser.id,
      isPeerOnline,
      sendSignal,
      startOfferRetryLoop,
      syncParticipantsState,
    ]
  );

  const addParticipant = useCallback(
    async (targetPeer: CallPeerInfo) => {
      if (
        !localStreamRef.current ||
        (statusRef.current !== "outgoing" &&
          statusRef.current !== "connected") ||
        targetPeer.id === currentUser.id ||
        peersMapRef.current.has(targetPeer.id)
      ) {
        return;
      }

      const existingPeers = Array.from(peersMapRef.current.values()).map(
        (s) => s.peer
      );
      const type = callTypeRef.current;
      const peerWasOnline = isPeerOnline(targetPeer.id);

      const session = createPeerSession(
        targetPeer,
        localStreamRef.current,
        "outgoing",
        peerWasOnline
      );
      syncParticipantsState();

      try {
        const offer = await session.pc.createOffer();
        await session.pc.setLocalDescription(offer);

        const callerInfo = buildCallerInfo(existingPeers);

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
          conferencePeers: existingPeers,
          caller: callerInfo,
        });

        startOfferRetryLoop(session, type, existingPeers);
      } catch {
        removePeerSession(targetPeer.id);
      }
    },
    [
      buildCallerInfo,
      createPeerSession,
      currentUser.id,
      isPeerOnline,
      removePeerSession,
      sendSignal,
      startOfferRetryLoop,
      syncParticipantsState,
    ]
  );

  const acceptCall = useCallback(async () => {
    const incoming = incomingOfferRef.current;
    if (!incoming || acceptingRef.current) return;
    acceptingRef.current = true;

    try {
      const type: CallType =
        incoming.callType === "video" ? "video" : "audio";
      const stream = await acquireLocalMedia(type);
      setCallType(type);
      callTypeRef.current = type;

      const callerPeer: CallPeerInfo = {
        id: incoming.caller.id,
        name: incoming.caller.name,
        handle: incoming.caller.handle,
        initials: incoming.caller.initials,
        avatarUrl: incoming.caller.avatarUrl ?? null,
        conversationId: incoming.conversationId,
      };

      const session = createPeerSession(callerPeer, stream, "connected", true);
      await session.pc.setRemoteDescription(
        new RTCSessionDescription(incoming.offer)
      );
      await flushCandidates(session);

      const answer = await session.pc.createAnswer();
      await session.pc.setLocalDescription(answer);

      getNativeCallBridge()?.startCallService?.(incoming.caller.name, type);
      const defaultSpeaker = type === "video";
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

      // Connect to any other conference participants already in the room
      const extraPeers =
        incoming.conferencePeers ?? incoming.caller?.conferencePeers ?? [];
      for (const extraPeer of extraPeers) {
        if (
          !extraPeer?.id ||
          extraPeer.id === currentUser.id ||
          extraPeer.id === incoming.fromUserId ||
          peersMapRef.current.has(extraPeer.id)
        ) {
          continue;
        }
        const meshSession = createPeerSession(
          extraPeer,
          stream,
          "outgoing",
          true
        );
        const meshOffer = await meshSession.pc.createOffer();
        await meshSession.pc.setLocalDescription(meshOffer);
        await sendSignal(extraPeer.id, "webrtc:offer", {
          fromUserId: currentUser.id,
          conversationId: extraPeer.conversationId || incoming.conversationId,
          callType: type,
          conferencePeerJoin: true,
          offer: meshOffer,
          caller: buildCallerInfo(),
        });
      }

      incomingOfferRef.current = null;
      syncParticipantsState();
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
    acquireLocalMedia,
    buildCallerInfo,
    cleanupMediaAndPc,
    createPeerSession,
    currentUser.id,
    flushCandidates,
    sendSignal,
    syncParticipantsState,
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
    for (const session of peersMapRef.current.values()) {
      void sendSignal(session.peer.id, "webrtc:hangup", {
        fromUserId: currentUser.id,
        conversationId: session.peer.conversationId,
      });
      void fetch("/api/chat/calls/notify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          peerId: session.peer.id,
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
    for (const session of peersMapRef.current.values()) {
      session.pc.getSenders().forEach((sender) => {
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
    for (const session of peersMapRef.current.values()) {
      session.pc.getSenders().forEach((sender) => {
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

      for (const session of peersMapRef.current.values()) {
        const videoSender = session.pc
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
      peersMapRef.current.size === 0 ||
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
      callTypeRef.current = "video";

      speakerOnRef.current = true;
      setSpeakerOn(true);
      getNativeCallBridge()?.setSpeakerphoneOn?.(true);

      const callerInfo = buildCallerInfo();
      await Promise.all(
        Array.from(peersMapRef.current.values()).map(async (session) => {
          const existingSender = session.pc
            .getSenders()
            .find((s) => s.track?.kind === "video");
          if (existingSender) {
            await existingSender.replaceTrack(videoTrack);
          } else {
            session.pc.addTrack(videoTrack, localStreamRef.current!);
          }
          const offer = await session.pc.createOffer();
          await session.pc.setLocalDescription(offer);
          await sendSignal(session.peer.id, "webrtc:offer", {
            fromUserId: currentUser.id,
            conversationId: session.peer.conversationId,
            callType: "video",
            renegotiate: true,
            offer,
            caller: callerInfo,
          });
        })
      );
    } catch (err) {
      setCallError(
        err instanceof Error ? err.message : "Could not turn on camera."
      );
    }
  }, [buildCallerInfo, currentUser.id, sendSignal]);

  return {
    status,
    callType,
    peer,
    participants,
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
    addParticipant,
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
