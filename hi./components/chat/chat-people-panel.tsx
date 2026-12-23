"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AvatarContent } from "@/components/chat/user-avatar";
import { getAvatarGradient, getInitials } from "@/lib/chat/avatar";
import {
  buildSavedContactRecord,
  hasSpecificUserSearch,
  parseUserToContactFormFields,
  type SavedContact,
} from "@/lib/chat/saved-contacts";
import type { ChatDirectoryUser, SerializedThread } from "@/lib/chat/server";
import type { AppThemeMode } from "@/lib/chat/themes";

interface ChatPeoplePanelProps {
  currentUserId: string;
  onlineUserIds: Set<string>;
  appMode: AppThemeMode;
  threads?: SerializedThread[];
  savedContacts: SavedContact[];
  onSaveContact: (contact: SavedContact) => void;
  showMobileAddContact: boolean;
  onSetShowMobileAddContact: (show: boolean) => void;
  onStartChat: (payload: {
    recipientId?: string;
    identifier?: string;
    phoneNumber?: string;
  }) => Promise<void>;
}

const COUNTRY_CODES = ["+91", "+1", "+44", "+61", "+971", "+65"] as const;

export function ChatPeoplePanel({
  currentUserId,
  onlineUserIds,
  appMode,
  threads = [],
  savedContacts,
  onSaveContact,
  showMobileAddContact,
  onSetShowMobileAddContact,
  onStartChat,
}: ChatPeoplePanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [users, setUsers] = useState<ChatDirectoryUser[]>([]);
  const [loading, setLoading] = useState(false);

  // Add new contact form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [countryCode, setCountryCode] = useState<string>("+91");
  const [phoneInput, setPhoneInput] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [searchMatches, setSearchMatches] = useState<ChatDirectoryUser[]>([]);
  const [matchedUser, setMatchedUser] = useState<ChatDirectoryUser | null>(
    null
  );
  const [lookupLoading, setLookupLoading] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Quick group message modal
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupSelectedIds, setGroupSelectedIds] = useState<Set<string>>(
    () => new Set()
  );

  const firstNameRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const trimmedSearch = searchQuery.trim();
  const hasDirectorySearch = hasSpecificUserSearch(trimmedSearch);

  // Fetch people directory only when the user enters a specific search query
  useEffect(() => {
    if (!hasDirectorySearch) {
      return;
    }

    let active = true;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/chat/users?q=${encodeURIComponent(trimmedSearch)}`,
          { signal: controller.signal }
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as { users: ChatDirectoryUser[] };
        if (active) {
          setUsers(data.users.filter((u) => u.id !== currentUserId));
        }
      } catch {
        // Ignore aborted requests.
      } finally {
        if (active) setLoading(false);
      }
    }, 160);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [hasDirectorySearch, trimmedSearch, currentUserId]);

  const effectiveLoading = hasDirectorySearch && loading;

  // Live lookup in Add New Contact when typing username or full phone number
  const cleanLookupUser = usernameInput.trim().replace(/^@+/, "").toLowerCase();
  const cleanLookupDigits = phoneInput.replace(/\D/g, "");
  const hasLookupQuery =
    cleanLookupUser.length >= 2 || cleanLookupDigits.length >= 10;

  useEffect(() => {
    if (!hasLookupQuery) {
      return;
    }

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
        // Ignore aborted requests.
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
    setUsernameInput(fields.username);
    setCountryCode(fields.countryCode);
    setPhoneInput(fields.phoneNumber);
    setMatchedUser(account);
    setFormError(null);
  }

  const threadByPeerId = useMemo(() => {
    const map = new Map<string, SerializedThread>();
    for (const thread of threads) {
      if (!thread.isSelf) {
        map.set(thread.peerId, thread);
      }
    }
    return map;
  }, [threads]);

  const savedRegisteredContacts = useMemo(() => {
    return savedContacts
      .filter((sc): sc is SavedContact & { matchedUserId: string } =>
        Boolean(sc.matchedUserId)
      )
      .map((sc) => {
        const thread = threadByPeerId.get(sc.matchedUserId);
        return {
          id: sc.matchedUserId,
          name: sc.name,
          username: sc.username,
          phoneNumber: sc.phoneNumber,
          avatarUrl: thread?.avatarUrl ?? null,
        };
      });
  }, [savedContacts, threadByPeerId]);

  const groupedContacts = useMemo(() => {
    const savedByMatchedId = new Map<string, SavedContact>();
    for (const sc of savedContacts) {
      if (sc.matchedUserId && !savedByMatchedId.has(sc.matchedUserId)) {
        savedByMatchedId.set(sc.matchedUserId, sc);
      }
    }

    const searchedUsers = hasDirectorySearch ? users : [];
    const directoryIds = new Set(searchedUsers.map((u) => u.id));
    const q = searchQuery.trim().toLowerCase();

    const allItems: Array<{
      id: string;
      name: string;
      username: string | null;
      phoneNumber: string | null;
      statusNote: string | null;
      avatarUrl: string | null;
      isRegistered: boolean;
    }> = [
        ...searchedUsers.map((u) => {
          const customSaved = savedByMatchedId.get(u.id);
          return {
            id: u.id,
            name: customSaved?.name || u.name,
            username: u.username,
            phoneNumber: u.phoneNumber,
            statusNote: u.statusNote,
            avatarUrl: u.avatarUrl ?? null,
            isRegistered: true,
          };
        }),
        ...savedContacts
          .filter((sc) => {
            if (sc.matchedUserId && directoryIds.has(sc.matchedUserId)) {
              return false;
            }
            if (!q) return true;
            return (
              sc.name.toLowerCase().includes(q) ||
              (sc.username?.toLowerCase().includes(q.replace(/^@+/, "")) ??
                false) ||
              sc.phoneNumber.replace(/\D/g, "").includes(q.replace(/\D/g, ""))
            );
          })
          .map((sc) => {
            const thread = sc.matchedUserId
              ? threadByPeerId.get(sc.matchedUserId)
              : undefined;
            return {
              id: sc.matchedUserId || sc.id,
              name: sc.name,
              username: sc.username,
              phoneNumber: sc.phoneNumber,
              statusNote:
                thread?.noteText ??
                (sc.matchedUserId
                  ? "Saved contact on Hiee!"
                  : "Saved contact (not on Hiee! yet)"),
              avatarUrl: thread?.avatarUrl ?? null,
              isRegistered: Boolean(sc.matchedUserId),
            };
          }),
      ];

    allItems.sort((a, b) => a.name.localeCompare(b.name));

    const groups = new Map<string, typeof allItems>();
    for (const item of allItems) {
      const letter = (item.name.trim()[0] || "#").toUpperCase();
      const bucket = groups.get(letter) ?? [];
      bucket.push(item);
      groups.set(letter, bucket);
    }
    return {
      total: allItems.length,
      groups: Array.from(groups.entries()),
    };
  }, [hasDirectorySearch, users, savedContacts, searchQuery, threadByPeerId]);

  async function handleCopyInviteLink() {
    const inviteUrl = `${window.location.origin}/signup`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      setFormNotice(`Share this invite link: ${inviteUrl}`);
    }
  }

  function resetForm() {
    setFirstName("");
    setLastName("");
    setUsernameInput("");
    setPhoneInput("");
    setPhotoPreview(null);
    setMatchedUser(null);
    setFormError(null);
    setFormNotice(null);
  }

  async function handleSaveContact(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFormNotice(null);

    setSavingContact(true);
    try {
      const result = await buildSavedContactRecord({
        currentUserId,
        firstName,
        lastName,
        username: usernameInput,
        countryCode,
        phoneNumber: phoneInput,
        preMatchedUser: effectiveMatchedUser,
      });

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      onSaveContact(result.contact);
      setFirstName("");
      setLastName("");
      setUsernameInput("");
      setPhoneInput("");
      setPhotoPreview(null);
      setMatchedUser(null);
      setFormNotice(
        result.matchedUser
          ? `${result.contact.name} saved to People.`
          : `${result.contact.name} saved to People (invite them to join Hiee!).`
      );
      onSetShowMobileAddContact(false);
    } finally {
      setSavingContact(false);
    }
  }

  return (
    <>
      {/* Middle Column: People Directory Card */}
      <section
        className={`relative flex h-full w-full flex-col overflow-hidden bg-[var(--chat-panel-bg,var(--chat-bg))] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:flex-1 md:rounded-[26px] ${showMobileAddContact ? "hidden md:flex" : "flex"
          }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
            People
          </h1>
          <span className="text-xs font-medium text-[var(--chat-text-muted)]">
            {groupedContacts.total} contacts
          </span>
        </div>

        {/* Search Input (Name, @username or Phone Number) */}
        <div className="px-4 pb-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, @username or number"
            className="w-full rounded-full bg-[var(--chat-input-bg)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:ring-2 focus:ring-[var(--chat-accent)]/25"
          />
        </div>

        {/* 3 Pastel Action Pill Buttons matching Mockup */}
        <div className="space-y-2 px-4 pb-3">
          <button
            type="button"
            onClick={() => {
              onSetShowMobileAddContact(true);
              setTimeout(() => firstNameRef.current?.focus(), 60);
            }}
            className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${appMode === "dark"
              ? "bg-[#2C3325] text-[#F1F5DC] hover:bg-[#353D2C]"
              : "bg-[#EAECC9] text-[#232234] hover:bg-[#E0E3B9]"
              }`}
          >
            <span className="text-base leading-none font-bold">+</span>
            <span>New contact</span>
          </button>

          <button
            type="button"
            onClick={() => setGroupOpen(true)}
            className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${appMode === "dark"
              ? "bg-[#382926] text-[#F7E4DC] hover:bg-[#44322E]"
              : "bg-[#F4D9CD] text-[#232234] hover:bg-[#ECCBC0]"
              }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4.5 w-4.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>New group</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyInviteLink()}
            className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${appMode === "dark"
              ? "bg-[#243144] text-[#DFEAF8] hover:bg-[#2C3C54]"
              : "bg-[#CBD9EE] text-[#232234] hover:bg-[#BDD0EB]"
              }`}
          >
            <span className="flex items-center gap-3">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4.5 w-4.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <span>{copiedInvite ? "Invite link copied!" : "Invite friends"}</span>
            </span>
          </button>
        </div>

        {/* Alphabetical Contacts List */}
        <div className="flex-1 overflow-y-auto px-4 pb-24 md:pb-4">
          {effectiveLoading ? (
            <p className="py-10 text-center text-xs text-[var(--chat-text-muted)]">
              Searching directory...
            </p>
          ) : groupedContacts.groups.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--chat-text-muted)]">
              {!trimmedSearch ? (
                <p>
                  No saved contacts yet. Save a contact or search above to find
                  someone.
                </p>
              ) : !hasDirectorySearch ? (
                <p>
                  Enter at least 2 characters (or 6 digits) to search Hiee!
                  users.
                </p>
              ) : (
                <p>No matching users found.</p>
              )}
              <button
                type="button"
                onClick={() => onSetShowMobileAddContact(true)}
                className="mt-2 font-semibold text-[var(--chat-accent)] hover:underline"
              >
                Add as new contact
              </button>
            </div>
          ) : (
            groupedContacts.groups.map(([letter, items]) => (
              <div key={letter} className="mb-2">
                <p className="px-1 pt-2 pb-1 text-xs font-bold text-[var(--chat-text-muted)]">
                  {letter}
                </p>
                <div className="space-y-1.5">
                  {items.map((person) => {
                    const isOnline =
                      person.isRegistered && onlineUserIds.has(person.id);
                    const isSearching = Boolean(searchQuery.trim());
                    return (
                      <div
                        key={person.id}
                        className="flex items-center justify-between gap-2.5 rounded-2xl bg-[var(--chat-surface)]/55 px-3 py-2.5 transition hover:bg-[var(--chat-surface)]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (person.isRegistered) {
                              void onStartChat({ recipientId: person.id });
                            }
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <div
                            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${getAvatarGradient(person.id)} text-xs font-bold text-[#232234]`}
                          >
                            <AvatarContent
                              avatarUrl={person.avatarUrl}
                              name={person.name}
                              initials={getInitials(person.name)}
                            />
                            {isOnline && (
                              <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--chat-panel-bg,#FFFFFF)] bg-[#36C575]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                              {person.name}
                            </p>
                            <p className="truncate text-xs text-[var(--chat-text-muted)]">
                              {person.statusNote
                                ? person.statusNote
                                : person.username
                                  ? `@${person.username}${person.phoneNumber
                                    ? ` · ${person.phoneNumber}`
                                    : ""
                                  }`
                                  : person.phoneNumber || "Active on Hiee!"}
                            </p>
                            {isSearching &&
                              person.isRegistered &&
                              (person.username || person.phoneNumber) && (
                                <p className="mt-0.5 truncate text-[11px] font-semibold text-[var(--chat-accent)]">
                                  {person.username ? `@${person.username}` : ""}
                                  {person.username && person.phoneNumber
                                    ? " · "
                                    : ""}
                                  {person.phoneNumber ?? ""}
                                </p>
                              )}
                          </div>
                        </button>

                        {person.isRegistered ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onStartChat({ recipientId: person.id })
                            }
                            aria-label={`Message ${person.name}`}
                            title={`Chat with ${person.name}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface-strong)] text-[var(--chat-accent)] transition hover:opacity-85"
                          >
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                            </svg>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleCopyInviteLink()}
                            className="shrink-0 rounded-full bg-[var(--chat-surface)] px-2.5 py-1 text-[10px] font-semibold text-[var(--chat-text-muted)]"
                          >
                            Invite
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Right Column: Add New Contact White Card (matching design/people.png) */}
      <section
        className={`relative flex h-full w-full flex-col overflow-y-auto bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text)] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:flex-1 md:rounded-[26px] ${showMobileAddContact ? "flex" : "hidden md:flex"
          }`}
      >
        <div className="relative z-10 flex w-full flex-col px-6 py-6 sm:px-8 sm:py-7">
          {/* Mobile back button */}
          <button
            type="button"
            onClick={() => onSetShowMobileAddContact(false)}
            className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--chat-header-btn-bg,var(--chat-surface))] px-3 py-1.5 text-xs font-semibold text-[var(--chat-text)] shadow-xs md:hidden"
          >
            &larr; Back to People
          </button>

          <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
            Add new contact
          </h2>
          <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
            Save a username or phone number to start chatting. Hiee! will find
            their user ID if they have an account.
          </p>

          {/* Avatar + Add Photo Row */}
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
                className={`flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold ${effectiveMatchedUser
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
          <form onSubmit={handleSaveContact} className="mt-5 space-y-4">
            {formError && (
              <div className="rounded-xl border border-red-400/35 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-500">
                {formError}
              </div>
            )}

            {formNotice && (
              <div className="rounded-xl border border-[var(--chat-border)] bg-[var(--chat-notice-bg)] px-3.5 py-2.5 text-xs text-[var(--chat-notice-text)]">
                {formNotice}
              </div>
            )}

            <div>
              <label
                htmlFor="people-first-name"
                className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
              >
                First name
              </label>
              <input
                ref={firstNameRef}
                id="people-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="people-last-name"
                className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
              >
                Last name
              </label>
              <input
                id="people-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="people-username"
                className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
              >
                Username
              </label>
              <input
                id="people-username"
                type="text"
                value={usernameInput}
                onChange={(e) =>
                  setUsernameInput(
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
                  htmlFor="people-country-code"
                  className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                >
                  Code
                </label>
                <select
                  id="people-country-code"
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
                  htmlFor="people-phone"
                  className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                >
                  Phone number
                </label>
                <input
                  id="people-phone"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="98765 43210"
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
                />
              </div>
            </div>

            {/* Live Account Match Results (click any account to fill form) */}
            {effectiveLookupLoading ? (
              <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)]/80 px-4 py-3 text-xs text-[var(--chat-text-muted)]">
                Checking Hiee! accounts...
              </div>
            ) : (
              effectiveMatches.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                    Click an account to fill details
                  </p>
                  {effectiveMatches.map((account) => {
                    const isSelected = effectiveMatchedUser?.id === account.id;
                    return (
                      <div
                        key={account.id}
                        className={`rounded-2xl border p-3.5 shadow-xs transition ${isSelected
                          ? "border-[var(--chat-accent)] bg-[var(--chat-panel-bg,#FFFFFF)] ring-1 ring-[var(--chat-accent)]/25"
                          : "border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)]/85 hover:border-[var(--chat-accent)]/40"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleSelectAccount(account)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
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

                          <button
                            type="button"
                            onClick={() =>
                              void onStartChat({
                                recipientId: account.id,
                              })
                            }
                            className="shrink-0 rounded-full bg-[var(--chat-pill-bg)] px-3 py-1.5 text-[11px] font-bold text-[var(--chat-pill-text)] transition hover:opacity-90"
                          >
                            Chat
                          </button>
                        </div>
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
                disabled={savingContact}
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
                <span>{savingContact ? "Saving..." : "Save contact"}</span>
              </button>

              <button
                type="button"
                onClick={resetForm}
                className="rounded-full bg-[var(--chat-surface)] px-5 py-2.5 text-xs font-bold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
              >
                Cancel
              </button>
            </div>
          </form>

          {/* Bottom Olive Invite Card matching Mockup */}
          <div
            className={`mt-6 rounded-2xl p-4 ${appMode === "dark"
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
              className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${appMode === "dark"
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

      {/* Quick Multi-Contact Picker Modal for "New group" */}
      {groupOpen && (
        <div
          onClick={() => setGroupOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="auth-fade-up flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-[26px] border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[var(--chat-text)]">
                  Start Group or Multi-Chat
                </h3>
                <p className="text-xs text-[var(--chat-text-muted)]">
                  Select contacts to open chats quickly
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGroupOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)]"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
              {savedRegisteredContacts.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--chat-text-muted)]">
                  Save contacts on Hiee! first to start a multi-chat.
                </p>
              ) : (
                savedRegisteredContacts.map((person) => {
                  const checked = groupSelectedIds.has(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() =>
                        setGroupSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(person.id)) next.delete(person.id);
                          else next.add(person.id);
                          return next;
                        })
                      }
                      className={`flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left transition ${checked
                        ? "bg-[var(--chat-surface-strong)]"
                        : "bg-[var(--chat-surface)] hover:bg-[var(--chat-surface-hover)]"
                        }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${getAvatarGradient(person.id)} text-xs font-bold text-[#232234]`}
                        >
                          <AvatarContent
                            avatarUrl={person.avatarUrl}
                            name={person.name}
                            initials={getInitials(person.name)}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[var(--chat-text)]">
                            {person.name}
                          </p>
                          <p className="truncate text-[11px] text-[var(--chat-text-muted)]">
                            {person.username
                              ? `@${person.username}`
                              : person.phoneNumber}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${checked
                          ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)]"
                          : "border border-[var(--chat-border)]"
                          }`}
                      >
                        {checked ? "✓" : ""}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGroupOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--chat-text-muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={groupSelectedIds.size === 0}
                onClick={async () => {
                  const ids = Array.from(groupSelectedIds);
                  setGroupOpen(false);
                  setGroupSelectedIds(new Set());
                  for (const id of ids) {
                    await onStartChat({ recipientId: id });
                  }
                }}
                className="rounded-full bg-[var(--chat-pill-bg)] px-5 py-2 text-xs font-bold text-[var(--chat-pill-text)] disabled:opacity-50"
              >
                Open {groupSelectedIds.size > 0 ? `(${groupSelectedIds.size})` : "Chats"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
