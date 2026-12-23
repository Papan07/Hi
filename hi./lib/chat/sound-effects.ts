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
 * Crisp two-note chime for incoming chat messages.
 */
export function playMessageNotificationSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  try {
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

/**
 * Repeating incoming call ringtone + gentle vibration loop until answered or declined.
 */
export function startCallRingtone(): () => void {
  unlockAudioContext();
  let stopped = false;

  const playRingCycle = () => {
    if (stopped) return;
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      try {
        // Two-burst phone ringtone chime (G5-B5-D6, G5-B5-D6)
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
}): void {
  if (typeof window === "undefined") return;

  if (window.HieeNativeNotify?.showMessageNotification) {
    try {
      window.HieeNativeNotify.showMessageNotification(params.title, params.body);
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
        body: params.body,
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
    document.visibilityState !== "visible" &&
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
