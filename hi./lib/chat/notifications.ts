export type NotificationSoundOption = "Chime" | "Pop" | "Soft Bell" | "Silent";
export type RingtoneOption = "Sunrise" | "Horizon" | "Classic" | "Echo";

export interface NotificationSettingsData {
  messageNotifications: boolean;
  showMessagePreview: boolean;
  notificationSound: NotificationSoundOption;
  groupNotifications: boolean;
  onlyWhenMentioned: boolean;
  callNotifications: boolean;
  ringtone: RingtoneOption;
  quietHours: boolean;
  utcOffsetMinutes: number | null;
}

export const NOTIFICATION_SOUND_OPTIONS: NotificationSoundOption[] = [
  "Chime",
  "Pop",
  "Soft Bell",
  "Silent",
];

export const RINGTONE_OPTIONS: RingtoneOption[] = [
  "Sunrise",
  "Horizon",
  "Classic",
  "Echo",
];

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettingsData = {
  messageNotifications: true,
  showMessagePreview: true,
  notificationSound: "Chime",
  groupNotifications: true,
  onlyWhenMentioned: false,
  callNotifications: true,
  ringtone: "Sunrise",
  quietHours: false,
  utcOffsetMinutes: null,
};

export function normalizeNotificationSound(
  value: unknown
): NotificationSoundOption {
  if (
    value === "Chime" ||
    value === "Pop" ||
    value === "Soft Bell" ||
    value === "Silent"
  ) {
    return value;
  }
  return "Chime";
}

export function normalizeRingtone(value: unknown): RingtoneOption {
  if (
    value === "Sunrise" ||
    value === "Horizon" ||
    value === "Classic" ||
    value === "Echo"
  ) {
    return value;
  }
  return "Sunrise";
}

export function parseNotificationSettings(
  raw: unknown
): NotificationSettingsData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const offset =
    typeof obj.utcOffsetMinutes === "number" &&
    Number.isFinite(obj.utcOffsetMinutes) &&
    obj.utcOffsetMinutes >= -840 &&
    obj.utcOffsetMinutes <= 840
      ? Math.round(obj.utcOffsetMinutes)
      : null;

  return {
    messageNotifications:
      typeof obj.messageNotifications === "boolean"
        ? obj.messageNotifications
        : true,
    showMessagePreview:
      typeof obj.showMessagePreview === "boolean"
        ? obj.showMessagePreview
        : true,
    notificationSound: normalizeNotificationSound(obj.notificationSound),
    groupNotifications:
      typeof obj.groupNotifications === "boolean"
        ? obj.groupNotifications
        : true,
    onlyWhenMentioned:
      typeof obj.onlyWhenMentioned === "boolean"
        ? obj.onlyWhenMentioned
        : false,
    callNotifications:
      typeof obj.callNotifications === "boolean"
        ? obj.callNotifications
        : true,
    ringtone: normalizeRingtone(obj.ringtone),
    quietHours:
      typeof obj.quietHours === "boolean" ? obj.quietHours : false,
    utcOffsetMinutes: offset,
  };
}

/**
 * Returns true if Quiet Hours (10:00 PM to 7:00 AM local time) are enabled and active right now.
 */
export function isWithinQuietHours(
  settings: Pick<NotificationSettingsData, "quietHours" | "utcOffsetMinutes">,
  now: Date = new Date()
): boolean {
  if (!settings.quietHours) return false;

  let hour: number;
  if (typeof settings.utcOffsetMinutes === "number") {
    const shifted = new Date(
      now.getTime() + settings.utcOffsetMinutes * 60_000
    );
    hour = shifted.getUTCHours();
  } else if (typeof window !== "undefined") {
    hour = now.getHours();
  } else {
    hour = now.getUTCHours();
  }

  return hour >= 22 || hour < 7;
}
