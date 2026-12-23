export type VisibilityOption = "Everyone" | "My contacts" | "Nobody";

export interface PrivacySettingsData {
  lastSeenVis: VisibilityOption;
  photoVis: VisibilityOption;
  aboutVis: VisibilityOption;
  statusVis: VisibilityOption;
  twoStepEnabled: boolean;
}

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettingsData = {
  lastSeenVis: "Everyone",
  photoVis: "Everyone",
  aboutVis: "Everyone",
  statusVis: "Everyone",
  twoStepEnabled: false,
};

export function normalizeVisibilityOption(
  val: unknown,
  fallback: VisibilityOption = "Everyone"
): VisibilityOption {
  if (val === "Everyone" || val === "My contacts" || val === "Nobody") {
    return val;
  }
  return fallback;
}

export function parsePrivacySettings(raw: unknown): PrivacySettingsData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_PRIVACY_SETTINGS };
  }
  const rec = raw as Record<string, unknown>;
  return {
    lastSeenVis: normalizeVisibilityOption(rec.lastSeenVis),
    photoVis: normalizeVisibilityOption(rec.photoVis),
    aboutVis: normalizeVisibilityOption(rec.aboutVis),
    statusVis: normalizeVisibilityOption(rec.statusVis),
    twoStepEnabled:
      typeof rec.twoStepPinHash === "string" && rec.twoStepPinHash.length > 0,
  };
}
