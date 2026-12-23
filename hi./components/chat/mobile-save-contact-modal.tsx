"use client";

import { useEffect, useRef, useState } from "react";
import { AvatarContent } from "@/components/chat/user-avatar";
import { getAvatarGradient, getInitials } from "@/lib/chat/avatar";
import {
  buildSavedContactRecord,
  parseUserToContactFormFields,
  type SavedContact,
} from "@/lib/chat/saved-contacts";
import type { ChatDirectoryUser } from "@/lib/chat/server";
import type { AppThemeMode } from "@/lib/chat/themes";

interface MobileSaveContactModalProps {
  open: boolean;
  currentUserId: string;
  appMode: AppThemeMode;
  onClose: () => void;
  onSaveContact: (contact: SavedContact) => void;
}

const COUNTRY_CODES = ["+91", "+1", "+44", "+61", "+971", "+65"] as const;

export function MobileSaveContactModal({
  open,
  currentUserId,
  appMode,
  onClose,
  onSaveContact,
}: MobileSaveContactModalProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [countryCode, setCountryCode] = useState<string>("+91");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [searchMatches, setSearchMatches] = useState<ChatDirectoryUser[]>([]);
  const [matchedUser, setMatchedUser] = useState<ChatDirectoryUser | null>(
    null
  );
  const [lookupLoading, setLookupLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);

  const cleanLookupUser = username.trim().replace(/^@+/, "").toLowerCase();
  const cleanLookupDigits = phoneNumber.replace(/\D/g, "");
  const hasLookupQuery =
    open && (cleanLookupUser.length >= 2 || cleanLookupDigits.length >= 10);

  useEffect(() => {
    if (!hasLookupQuery) return;

    let active = true;
    const controller = new AbortController();
    const queryToUse =
      cleanLookupDigits.length >= 10 ? cleanLookupDigits : cleanLookupUser;

    const timer = setTimeout(async () => {
      setLookupLoading(true);
      try {
        const res = await fetch(
          `/api/chat/users?q=${encodeURIComponent(queryToUse)}`,
          { signal: controller.signal }
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as { users: ChatDirectoryUser[] };
        const others = data.users.filter((u) => u.id !== currentUserId);

        if (active) {
          setSearchMatches(others);
          setMatchedUser((prev) =>
            prev ? (others.find((u) => u.id === prev.id) ?? null) : null
          );
        }
      } catch {
        // Ignore aborted lookups.
      } finally {
        if (active) setLookupLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [hasLookupQuery, cleanLookupUser, cleanLookupDigits, currentUserId]);

  if (!open) return null;

  const effectiveMatchedUser = hasLookupQuery ? matchedUser : null;
  const effectiveMatches = hasLookupQuery ? searchMatches : [];
  const effectiveLookupLoading = hasLookupQuery && lookupLoading;

  function handleSelectAccount(account: ChatDirectoryUser) {
    const fields = parseUserToContactFormFields(
      account,
      COUNTRY_CODES,
      countryCode
    );
    setFirstName(fields.firstName);
    setLastName(fields.lastName);
    setUsername(fields.username);
    setCountryCode(fields.countryCode);
    setPhoneNumber(fields.phoneNumber);
    setMatchedUser(account);
    setError(null);
  }

  function resetAndClose() {
    setFirstName("");
    setLastName("");
    setUsername("");
    setPhoneNumber("");
    setPhotoPreview(null);
    setSearchMatches([]);
    setMatchedUser(null);
    setError(null);
    onClose();
  }

  async function handleCopyInviteLink() {
    const inviteUrl = `${window.location.origin}/signup`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      // Ignore clipboard permission failures.
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await buildSavedContactRecord({
        currentUserId,
        firstName,
        lastName,
        username,
        countryCode,
        phoneNumber,
        preMatchedUser: effectiveMatchedUser,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      onSaveContact(result.contact);
      resetAndClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col md:items-center md:justify-center md:bg-black/45 md:p-4 md:backdrop-blur-sm"
      onClick={resetAndClose}
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full flex-col overflow-y-auto bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text)] md:h-auto md:max-h-[90dvh] md:max-w-lg md:rounded-[26px] md:shadow-2xl"
      >
        <div className="relative z-10 flex w-full flex-1 flex-col px-5 pt-5 pb-10 sm:px-8 sm:py-7">
          {/* Top Back Bar (matching People / Settings / Status mobile headers) */}
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={resetAndClose}
              className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--chat-header-btn-bg,var(--chat-surface))] px-3.5 py-1.5 text-xs font-semibold text-[var(--chat-text)] shadow-xs transition hover:bg-[var(--chat-surface-hover)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
              <span>Back</span>
            </button>

            <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
              Hiee! Contacts
            </span>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
            Save contact
          </h1>
          <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
            Save a contact by name, username, or phone number to find them in
            People.
          </p>

          {/* Avatar + Add Photo Row (matching design/people.png) */}
          <div className="mt-5 flex items-center gap-3.5">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const url = URL.createObjectURL(file);
                setPhotoPreview((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return url;
                });
                e.target.value = "";
              }}
            />

            {photoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoPreview}
                alt="Contact avatar preview"
                className="h-12 w-12 rounded-full object-cover ring-2 ring-white"
              />
            ) : (
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold ${
                  effectiveMatchedUser
                    ? `bg-gradient-to-br ${getAvatarGradient(effectiveMatchedUser.id)} text-[#232234]`
                    : appMode === "dark"
                      ? "bg-[#2C3325] text-[#F1F5DC]"
                      : "bg-[#DEE1B9] text-[#232234]"
                }`}
              >
                {effectiveMatchedUser ? (
                  <AvatarContent
                    avatarUrl={effectiveMatchedUser.avatarUrl}
                    name={effectiveMatchedUser.name}
                    initials={getInitials(effectiveMatchedUser.name)}
                  />
                ) : (
                  "+"
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="rounded-full bg-[var(--chat-surface)] px-4 py-2 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
            >
              Add photo
            </button>
          </div>

          {/* Form Fields */}
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-xl border border-red-400/35 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-500">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="mobile-save-first-name"
                className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
              >
                First name
              </label>
              <input
                id="mobile-save-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="mobile-save-last-name"
                className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
              >
                Last name
              </label>
              <input
                id="mobile-save-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="mobile-save-username"
                className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
              >
                Username
              </label>
              <input
                id="mobile-save-username"
                type="text"
                value={username}
                onChange={(e) =>
                  setUsername(
                    e.target.value.replace(/[^a-zA-Z0-9_.-@]/g, "").slice(0, 25)
                  )
                }
                placeholder="@username (e.g. papan07)"
                className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
              />
            </div>

            <div className="grid grid-cols-[88px_1fr] gap-2.5">
              <div>
                <label
                  htmlFor="mobile-save-code"
                  className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                >
                  Code
                </label>
                <select
                  id="mobile-save-code"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                >
                  {COUNTRY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="mobile-save-phone"
                  className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                >
                  Phone number
                </label>
                <input
                  id="mobile-save-phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="98765 43210"
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
                />
              </div>
            </div>

            {/* Live Account Match Results (tap any account to auto-fill form) */}
            {effectiveLookupLoading ? (
              <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)]/80 px-4 py-3 text-xs text-[var(--chat-text-muted)]">
                Checking Hiee! accounts...
              </div>
            ) : (
              effectiveMatches.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                    Tap an account to fill details
                  </p>
                  {effectiveMatches.map((account) => {
                    const isSelected = effectiveMatchedUser?.id === account.id;
                    return (
                      <div
                        key={account.id}
                        className={`rounded-2xl border p-3.5 shadow-xs transition ${
                          isSelected
                            ? "border-[var(--chat-accent)] bg-[var(--chat-panel-bg,#FFFFFF)] ring-1 ring-[var(--chat-accent)]/25"
                            : "border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)]/85 hover:border-[var(--chat-accent)]/40"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectAccount(account)}
                          className="flex w-full items-center gap-2.5 text-left"
                        >
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${getAvatarGradient(account.id)} text-xs font-bold text-[#232234]`}
                          >
                            <AvatarContent
                              avatarUrl={account.avatarUrl}
                              name={account.name}
                              initials={getInitials(account.name)}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[var(--chat-text)]">
                              {account.name}{" "}
                              <span className="font-semibold text-[#36C575]">
                                · On Hiee!
                              </span>
                            </p>
                            <p className="truncate text-[11px] text-[var(--chat-text-muted)]">
                              {account.username
                                ? `@${account.username}`
                                : account.email}
                              {account.phoneNumber
                                ? ` · ${account.phoneNumber}`
                                : ""}
                            </p>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* Save Contact & Cancel Buttons */}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--chat-pill-bg)] px-5 py-2.5 text-xs font-bold text-[var(--chat-pill-text)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <line x1="19" y1="8" x2="19" y2="14" />
                  <line x1="22" y1="11" x2="16" y2="11" />
                </svg>
                <span>{saving ? "Saving..." : "Save contact"}</span>
              </button>

              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-full bg-[var(--chat-surface)] px-5 py-2.5 text-xs font-bold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
              >
                Cancel
              </button>
            </div>
          </form>

          {/* Bottom Olive Invite Card matching Website Design */}
          <div
            className={`mt-6 rounded-2xl p-4 ${
              appMode === "dark"
                ? "border border-[var(--chat-border)] bg-[#2C3325] text-[#F1F5DC]"
                : "bg-[#EAECC9] text-[#232234]"
            }`}
          >
            <p className="text-xs font-bold">Not on Hiee! yet?</p>
            <p className="mt-0.5 text-xs opacity-80">
              Send them an invite link.
            </p>
            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                appMode === "dark"
                  ? "bg-[#3A4331] text-[#F1F5DC] hover:bg-[#46513B]"
                  : "bg-[#DCE0BC] text-[#232234] hover:bg-[#CFD5AC]"
              }`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <span>
                {copiedInvite ? "Invite link copied!" : "Copy invite link"}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
