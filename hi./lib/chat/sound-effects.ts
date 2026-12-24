import type {
  NotificationSoundOption,
  RingtoneOption,
} from "./notifications";

interface NativeNotifyBridge {
  showCallNotification?: (
    callerName: string,
    callTypeLabel: string,
    conversationId?: string,
    callerId?: string
  ) => void;
  cancelCallNotification?: () => void;
  showMessageNotification?: (senderName: string, messageText: string) => void;
}

declare global {
  interface Window {
    HieeNativeNotify?: NativeNotifyBridge;
    webkitAudioContext?: typeof AudioContext;
  }
}

let sharedAudioCtx: AudioContext | null = null;
let notificationPrompted = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

function playTone(
  ctx: AudioContext,
  options: {
    freq: number;
    startOffset: number;
    duration: number;
    volume?: number;
    type?: OscillatorType;
  }
): void {
  const now = ctx.currentTime + options.startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const peak = options.volume ?? 0.08;

  osc.type = options.type ?? "sine";
  osc.frequency.setValueAtTime(options.freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + options.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + options.duration + 0.02);
}

/**
 * Crisp notification sound for incoming chat messages.
 */
export function playMessageNotificationSound(
  sound: NotificationSoundOption = "Chime"
): void {
  if (sound === "Silent") return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  try {
    if (sound === "Pop") {
      playTone(ctx, {
        freq: 420,
        startOffset: 0,
        duration: 0.065,
        volume: 0.1,
        type: "sine",
      });
      playTone(ctx, {
        freq: 760,
        startOffset: 0.045,
        duration: 0.09,
        volume: 0.11,
        type: "triangle",
      });
      return;
    }

    if (sound === "Soft Bell") {
      playTone(ctx, {
        freq: 1046.5, // C6
        startOffset: 0,
        duration: 0.34,
        volume: 0.085,
        type: "sine",
      });
      playTone(ctx, {
        freq: 1318.51, // E6
        startOffset: 0.04,
        duration: 0.38,
        volume: 0.065,
        type: "sine",
      });
      return;
    }

    // Default: "Chime"
    playTone(ctx, {
      freq: 587.33, // D5
      startOffset: 0,
      duration: 0.14,
      volume: 0.09,
      type: "triangle",
    });
    playTone(ctx, {
      freq: 880, // A5
      startOffset: 0.09,
      duration: 0.22,
      volume: 0.1,
      type: "sine",
    });
  } catch {
    // Ignore audio synthesis errors in restricted contexts.
  }
}

/**
 * Melodic outgoing caller tune / ringback loop while waiting for peer to pick up.
 */
export function startCallerTune(): () => void {
  unlockAudioContext();
  let stopped = false;

  const playPhrase = () => {
    if (stopped) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    try {
      // Soft harmonic caller tune motif (C5 -> E5 -> G5 -> E5)
      playTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.24, volume: 0.06, type: "sine" });
      playTone(ctx, { freq: 659.25, startOffset: 0.22, duration: 0.24, volume: 0.06, type: "sine" });
      playTone(ctx, { freq: 783.99, startOffset: 0.44, duration: 0.34, volume: 0.07, type: "sine" });
      playTone(ctx, { freq: 659.25, startOffset: 0.78, duration: 0.42, volume: 0.055, type: "triangle" });
    } catch {
      // Ignore audio errors.
    }
  };

  playPhrase();
  const intervalId = window.setInterval(playPhrase, 2400);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
  };
}

function playRingtoneCycle(ctx: AudioContext, ringtone: RingtoneOption): void {
  try {
    if (ringtone === "Horizon") {
      // Calm marimba-style fifths pulse
      playTone(ctx, { freq: 698.46, startOffset: 0, duration: 0.18, volume: 0.09, type: "sine" });
      playTone(ctx, { freq: 1046.5, startOffset: 0.16, duration: 0.22, volume: 0.09, type: "sine" });
      playTone(ctx, { freq: 880.0, startOffset: 0.36, duration: 0.28, volume: 0.09, type: "triangle" });
      playTone(ctx, { freq: 698.46, startOffset: 0.72, duration: 0.18, volume: 0.08, type: "sine" });
      playTone(ctx, { freq: 1046.5, startOffset: 0.88, duration: 0.28, volume: 0.09, type: "sine" });
      return;
    }

    if (ringtone === "Classic") {
      // Dual-tone classic telephone cadence
      for (const offset of [0, 0.22, 0.62, 0.84]) {
        playTone(ctx, { freq: 440, startOffset: offset, duration: 0.16, volume: 0.075, type: "sine" });
        playTone(ctx, { freq: 480, startOffset: offset, duration: 0.16, volume: 0.075, type: "sine" });
      }
      return;
    }

    if (ringtone === "Echo") {
      // Cascading bell arpeggio with softer echo repeat
      playTone(ctx, { freq: 659.25, startOffset: 0, duration: 0.15, volume: 0.09, type: "sine" });
      playTone(ctx, { freq: 830.61, startOffset: 0.12, duration: 0.15, volume: 0.09, type: "sine" });
      playTone(ctx, { freq: 987.77, startOffset: 0.24, duration: 0.18, volume: 0.09, type: "sine" });
      playTone(ctx, { freq: 1318.51, startOffset: 0.38, duration: 0.32, volume: 0.1, type: "sine" });
      playTone(ctx, { freq: 987.77, startOffset: 0.76, duration: 0.22, volume: 0.055, type: "triangle" });
      playTone(ctx, { freq: 1318.51, startOffset: 0.92, duration: 0.32, volume: 0.06, type: "sine" });
      return;
    }

    // Default: "Sunrise" (G5-B5-D6, G5-B5-D6)
    playTone(ctx, { freq: 783.99, startOffset: 0, duration: 0.14, volume: 0.11, type: "triangle" });
    playTone(ctx, { freq: 987.77, startOffset: 0.12, duration: 0.14, volume: 0.11, type: "triangle" });
    playTone(ctx, { freq: 1174.66, startOffset: 0.24, duration: 0.26, volume: 0.12, type: "sine" });

    playTone(ctx, { freq: 783.99, startOffset: 0.62, duration: 0.14, volume: 0.11, type: "triangle" });
    playTone(ctx, { freq: 987.77, startOffset: 0.74, duration: 0.14, volume: 0.11, type: "triangle" });
    playTone(ctx, { freq: 1174.66, startOffset: 0.86, duration: 0.3, volume: 0.12, type: "sine" });
  } catch {
    // Ignore audio errors.
  }
}

/**
 * Plays one short cycle of the selected ringtone for previewing in Settings.
 */
export function previewRingtone(ringtone: RingtoneOption = "Sunrise"): void {
  unlockAudioContext();
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
  playRingtoneCycle(ctx, ringtone);
}

/**
 * Repeating incoming call ringtone + gentle vibration loop until answered or declined.
 */
export function startCallRingtone(ringtone: RingtoneOption = "Sunrise"): () => void {
  unlockAudioContext();
  let stopped = false;

  const playRingCycle = () => {
    if (stopped) return;
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      playRingtoneCycle(ctx, ringtone);
    }

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate([320, 180, 320]);
      } catch {
        // Ignore vibration failures.
      }
    }
  };

  playRingCycle();
  const intervalId = window.setInterval(playRingCycle, 2100);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore vibration failures.
      }
    }
  };
}

export function getBrowserNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestNotificationPermissionExplicit(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function requestNotificationPermissionOnce(): void {
  if (typeof window === "undefined" || notificationPrompted) return;
  if (!("Notification" in window)) return;
  if (Notification.permission === "default") {
    notificationPrompted = true;
    void Notification.requestPermission().catch(() => {});
  }
}

export function notifyIncomingMessage(params: {
  title: string;
  body: string;
  conversationId: string;
  showPreview?: boolean;
}): void {
  if (typeof window === "undefined") return;
  const displayBody = params.showPreview === false ? "New message" : params.body;

  if (window.HieeNativeNotify?.showMessageNotification) {
    try {
      window.HieeNativeNotify.showMessageNotification(params.title, displayBody);
      return;
    } catch {
      // Fall back to Web Notifications below.
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(120);
    } catch {
      // Ignore vibration errors.
    }
  }

  if ("Notification" in window && Notification.permission === "granted") {
    try {
      const notif = new Notification(params.title, {
        body: displayBody,
        tag: `hiee-msg-${params.conversationId}`,
        icon: "/logo.png",
      });
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
    } catch {
      // Ignore Web Notification construction errors (e.g., mobile Chrome without SW).
    }
  }
}

export function notifyIncomingCall(params: {
  callerName: string;
  callType: "audio" | "video";
  conversationId?: string;
  callerId?: string;
}): void {
  if (typeof window === "undefined") return;
  const callLabel =
    params.callType === "video" ? "Incoming video call" : "Incoming voice call";

  // Never show a duplicate system/native notification when the app is already open in the foreground
  if (document.visibilityState === "visible") {
    cancelIncomingCallNotification();
    return;
  }

  if (window.HieeNativeNotify?.showCallNotification) {
    try {
      window.HieeNativeNotify.showCallNotification(
        params.callerName,
        callLabel,
        params.conversationId ?? "",
        params.callerId ?? ""
      );
    } catch {
      // Ignore native bridge errors.
    }
  }

  if (
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      const notif = new Notification(`${params.callerName} · ${callLabel}`, {
        body: "Tap to answer on Hiee!",
        tag: "hiee-incoming-call",
        requireInteraction: true,
        icon: "/logo.png",
      });
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
    } catch {
      // Ignore Web Notification errors.
    }
  }
}

export function cancelIncomingCallNotification(): void {
  if (typeof window === "undefined") return;
  if (window.HieeNativeNotify?.cancelCallNotification) {
    try {
      window.HieeNativeNotify.cancelCallNotification();
    } catch {
      // Ignore native bridge errors.
    }
  }
}

let activeOngoingCallWebNotif: Notification | null = null;

export function showOngoingCallWebNotification(params: {
  peerName: string;
  callType: "audio" | "video";
  onClick?: () => void;
}): void {
  if (typeof window === "undefined") return;
  if (window.HieeNativeCall) return;
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  try {
    activeOngoingCallWebNotif?.close();
    const label =
      params.callType === "video" ? "Ongoing video call" : "Ongoing voice call";
    const notif = new Notification(`${params.peerName} · ${label}`, {
      body: "Click to return to call interface",
      tag: "hiee-ongoing-call",
      icon: "/logo.png",
      silent: true,
    });
    notif.onclick = () => {
      window.focus();
      params.onClick?.();
      notif.close();
      if (activeOngoingCallWebNotif === notif) {
        activeOngoingCallWebNotif = null;
      }
    };
    activeOngoingCallWebNotif = notif;
  } catch {
    // Ignore browser notification errors.
  }
}

export function closeOngoingCallWebNotification(): void {
  if (activeOngoingCallWebNotif) {
    try {
      activeOngoingCallWebNotif.close();
    } catch {
      // Ignore notification close errors.
    }
    activeOngoingCallWebNotif = null;
  }
}
