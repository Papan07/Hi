import type { ChatDirectoryUser } from "@/lib/chat/server";

export interface SavedContact {
  id: string;
  name: string;
  username: string | null;
  phoneNumber: string;
  matchedUserId: string | null;
  createdAt: number;
}

export function hasSpecificUserSearch(rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return false;
  const noAt = trimmed.replace(/^@+/, "");
  const digits = trimmed.replace(/\D/g, "");
  const isPureDigits = /^\+?[\d\s()-]+$/.test(trimmed);
  return (
    (isPureDigits && digits.length >= 10) ||
    (!isPureDigits && noAt.length >= 2)
  );
}

export function getSavedContactsStorageKey(userId: string): string {
  return `hi_saved_contacts_${userId}`;
}

export function loadSavedContacts(userId: string): SavedContact[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(getSavedContactsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedContact[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedContacts(
  userId: string,
  contacts: SavedContact[]
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getSavedContactsStorageKey(userId),
      JSON.stringify(contacts)
    );
  } catch {
    // Ignore storage quota or restricted-mode errors.
  }
}

/**
 * Looks up whether a username or phone number matches an existing Hiee! account
 * and constructs a SavedContact record without navigating away or forcing a chat.
 */
export async function buildSavedContactRecord(params: {
  currentUserId: string;
  firstName: string;
  lastName: string;
  username: string;
  countryCode: string;
  phoneNumber: string;
  preMatchedUser?: ChatDirectoryUser | null;
}): Promise<
  | { ok: true; contact: SavedContact; matchedUser: ChatDirectoryUser | null }
  | { ok: false; error: string }
> {
  const cleanUsername = params.username.trim().replace(/^@+/, "");
  const cleanDigits = params.phoneNumber.replace(/\D/g, "");
  const fullPhone = cleanDigits
    ? `${params.countryCode} ${params.phoneNumber.trim()}`
    : "";
  const combinedName =
    `${params.firstName.trim()} ${params.lastName.trim()}`.trim();

  if (!combinedName && !cleanUsername && cleanDigits.length < 7) {
    return {
      ok: false,
      error: "Enter a name, username, or phone number to save this contact.",
    };
  }

  let matchedUser = params.preMatchedUser ?? null;

  if (!matchedUser && (cleanUsername || cleanDigits.length >= 10)) {
    const query = cleanDigits.length >= 10 ? cleanDigits : cleanUsername;
    try {
      const lookupRes = await fetch(
        `/api/chat/users?q=${encodeURIComponent(query)}`
      );
      if (lookupRes.ok) {
        const lookupData = (await lookupRes.json()) as {
          users: ChatDirectoryUser[];
        };
        matchedUser =
          lookupData.users.find((u) => {
            if (u.id === params.currentUserId) return false;
            if (
              cleanUsername &&
              u.username?.toLowerCase() === cleanUsername.toLowerCase()
            ) {
              return true;
            }
            if (cleanDigits.length >= 10 && u.phoneNumber) {
              return (
                u.phoneNumber.replace(/\D/g, "").slice(-10) ===
                cleanDigits.slice(-10)
              );
            }
            return false;
          }) ?? null;
      }
    } catch {
      // Allow saving locally even if network lookup fails.
    }
  }

  const displayName =
    combinedName ||
    matchedUser?.name ||
    (cleanUsername ? `@${cleanUsername}` : fullPhone);

  const contact: SavedContact = {
    id: matchedUser ? `saved_${matchedUser.id}` : `local_${Date.now()}`,
    name: displayName,
    username: cleanUsername || matchedUser?.username || null,
    phoneNumber: fullPhone || matchedUser?.phoneNumber || "No phone",
    matchedUserId: matchedUser?.id ?? null,
    createdAt: Date.now(),
  };

  return { ok: true, contact, matchedUser };
}

export function parseUserToContactFormFields(
  user: ChatDirectoryUser,
  countryCodes: readonly string[] = ["+91", "+1", "+44", "+61", "+971", "+65"],
  fallbackCode = "+91"
): {
  firstName: string;
  lastName: string;
  username: string;
  countryCode: string;
  phoneNumber: string;
} {
  const nameParts = user.name.trim().split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] ?? "";
  const lastName = nameParts.slice(1).join(" ");
  const username = user.username ? user.username.replace(/^@+/, "") : "";

  const rawPhone = (user.phoneNumber ?? "").trim();
  const sortedCodes = [...countryCodes].sort((a, b) => b.length - a.length);
  let countryCode = fallbackCode;
  let phoneNumber = rawPhone;

  if (rawPhone) {
    const matchedCode = sortedCodes.find((code) => rawPhone.startsWith(code));
    if (matchedCode) {
      countryCode = matchedCode;
      phoneNumber = rawPhone.slice(matchedCode.length).trim();
    } else {
      const digits = rawPhone.replace(/\D/g, "");
      const codeMatchByDigits = sortedCodes.find((code) => {
        const cDigits = code.replace(/\D/g, "");
        return digits.length > 10 && digits.startsWith(cDigits);
      });
      if (codeMatchByDigits) {
        const cDigits = codeMatchByDigits.replace(/\D/g, "");
        countryCode = codeMatchByDigits;
        phoneNumber = digits.slice(cDigits.length);
      } else {
        phoneNumber = rawPhone.replace(/^\+\d{1,3}\s*/, "").trim();
      }
    }
  }

  return {
    firstName,
    lastName,
    username,
    countryCode,
    phoneNumber,
  };
}
