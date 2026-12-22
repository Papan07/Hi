"use client";

import { useMemo, useState } from "react";
import { KeepFocusButton } from "@/components/chat/keep-focus-button";

interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  items: { char: string; tags: string }[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "smileys",
    label: "Smileys",
    icon: "😊",
    items: [
      { char: "😀", tags: "happy grin smile" },
      { char: "😃", tags: "happy smile bright" },
      { char: "😄", tags: "laugh happy joy" },
      { char: "😁", tags: "grin beam" },
      { char: "😂", tags: "laugh cry lol" },
      { char: "🤣", tags: "rofl laugh" },
      { char: "😊", tags: "blush smile warm" },
      { char: "😇", tags: "angel innocent" },
      { char: "🙂", tags: "smile slight" },
      { char: "😉", tags: "wink" },
      { char: "😍", tags: "love heart eyes" },
      { char: "🥰", tags: "love hearts adore" },
      { char: "😘", tags: "kiss love" },
      { char: "😋", tags: "yum delicious" },
      { char: "😜", tags: "wink tongue playful" },
      { char: "😎", tags: "cool sunglasses" },
      { char: "🤩", tags: "star excited wow" },
      { char: "🥳", tags: "party celebrate" },
      { char: "😏", tags: "smirk" },
      { char: "😌", tags: "relieved calm" },
      { char: "🤔", tags: "think hmm" },
      { char: "🫣", tags: "peek shy" },
      { char: "🤭", tags: "giggle oops" },
      { char: "🤫", tags: "shh secret" },
      { char: "😴", tags: "sleep tired" },
      { char: "🤯", tags: "mind blown" },
      { char: "🥹", tags: "teary touched" },
      { char: "🥺", tags: "plead cute" },
      { char: "😢", tags: "sad cry" },
      { char: "😭", tags: "sob cry" },
      { char: "😤", tags: "hmph proud" },
      { char: "😡", tags: "angry mad" },
    ],
  },
  {
    id: "gestures",
    label: "Hands",
    icon: "👍",
    items: [
      { char: "👍", tags: "thumbs up ok yes" },
      { char: "👎", tags: "thumbs down no" },
      { char: "👌", tags: "ok perfect" },
      { char: "✌️", tags: "peace victory" },
      { char: "🤞", tags: "fingers crossed luck" },
      { char: "🤟", tags: "love you" },
      { char: "🤙", tags: "call me shaka" },
      { char: "👋", tags: "wave hi hello bye" },
      { char: "👏", tags: "clap applause" },
      { char: "🙌", tags: "praise hooray celebrate" },
      { char: "🫶", tags: "heart hands love" },
      { char: "🤝", tags: "handshake deal" },
      { char: "🙏", tags: "please thank you pray" },
      { char: "💪", tags: "strong muscle gym" },
      { char: "🫡", tags: "salute yes" },
      { char: "🫂", tags: "hug" },
    ],
  },
  {
    id: "hearts",
    label: "Hearts",
    icon: "❤️",
    items: [
      { char: "❤️", tags: "red heart love" },
      { char: "🩷", tags: "pink heart" },
      { char: "🧡", tags: "orange heart" },
      { char: "💛", tags: "yellow heart" },
      { char: "💚", tags: "green heart" },
      { char: "🩵", tags: "light blue heart" },
      { char: "💙", tags: "blue heart" },
      { char: "💜", tags: "purple heart" },
      { char: "🖤", tags: "black heart" },
      { char: "🤍", tags: "white heart" },
      { char: "💖", tags: "sparkling heart" },
      { char: "💘", tags: "cupid heart" },
      { char: "💝", tags: "gift heart" },
      { char: "💔", tags: "broken heart" },
      { char: "❤️‍🔥", tags: "fire heart passion" },
      { char: "💋", tags: "kiss mark" },
    ],
  },
  {
    id: "vibes",
    label: "Vibes",
    icon: "✨",
    items: [
      { char: "🔥", tags: "fire lit hot" },
      { char: "✨", tags: "sparkles magic shine" },
      { char: "⭐", tags: "star" },
      { char: "🌟", tags: "glowing star" },
      { char: "💯", tags: "100 percent" },
      { char: "🎉", tags: "party confetti" },
      { char: "🎊", tags: "confetti celebrate" },
      { char: "🎈", tags: "balloon" },
      { char: "🎁", tags: "gift present" },
      { char: "🏆", tags: "trophy win" },
      { char: "🚀", tags: "rocket launch" },
      { char: "⚡", tags: "lightning fast" },
      { char: "🎵", tags: "music note" },
      { char: "🎧", tags: "headphones audio" },
      { char: "📷", tags: "camera photo" },
      { char: "🎬", tags: "movie video" },
    ],
  },
  {
    id: "nature",
    label: "Nature",
    icon: "🌸",
    items: [
      { char: "🌸", tags: "sakura blossom flower" },
      { char: "🌹", tags: "rose flower" },
      { char: "🌻", tags: "sunflower" },
      { char: "🌺", tags: "hibiscus" },
      { char: "🌿", tags: "leaf herb" },
      { char: "🍀", tags: "clover luck" },
      { char: "🌈", tags: "rainbow" },
      { char: "☀️", tags: "sun sunny" },
      { char: "🌙", tags: "moon night" },
      { char: "🌊", tags: "ocean wave" },
      { char: "🦋", tags: "butterfly" },
      { char: "🐶", tags: "dog puppy" },
      { char: "🐱", tags: "cat kitty" },
      { char: "🐼", tags: "panda" },
      { char: "🦊", tags: "fox" },
      { char: "🕊️", tags: "dove peace" },
    ],
  },
  {
    id: "food",
    label: "Food",
    icon: "☕",
    items: [
      { char: "☕", tags: "coffee cafe tea" },
      { char: "🧋", tags: "boba bubble tea" },
      { char: "🍵", tags: "matcha green tea" },
      { char: "🍕", tags: "pizza" },
      { char: "🍔", tags: "burger" },
      { char: "🍟", tags: "fries" },
      { char: "🌮", tags: "taco" },
      { char: "🍜", tags: "ramen noodles" },
      { char: "🍣", tags: "sushi" },
      { char: "🍦", tags: "ice cream" },
      { char: "🍩", tags: "donut" },
      { char: "🍰", tags: "cake dessert" },
      { char: "🍫", tags: "chocolate" },
      { char: "🍓", tags: "strawberry" },
      { char: "🥭", tags: "mango" },
      { char: "🥂", tags: "cheers toast" },
    ],
  },
];

interface EmojiPickerPopoverProps {
  onSelectEmoji: (emoji: string) => void;
  onClose: () => void;
}

export function EmojiPickerPopover({
  onSelectEmoji,
  onClose,
}: EmojiPickerPopoverProps) {
  const [activeCategory, setActiveCategory] = useState<string>(
    EMOJI_CATEGORIES[0].id
  );
  const [query, setQuery] = useState("");

  const visibleEmojis = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return EMOJI_CATEGORIES.flatMap((cat) => cat.items).filter(
        (item) => item.tags.includes(q) || item.char === q
      );
    }
    return (
      EMOJI_CATEGORIES.find((cat) => cat.id === activeCategory)?.items ??
      EMOJI_CATEGORIES[0].items
    );
  }, [activeCategory, query]);

  function keepComposerFocus(e: React.SyntheticEvent) {
    if ((e.target as HTMLElement | null)?.closest("input")) return;
    e.preventDefault();
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={keepComposerFocus}
      onMouseDown={keepComposerFocus}
      className="auth-fade-up absolute bottom-14 left-0 z-30 flex w-72 flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-popover-bg)] p-3 text-[var(--chat-text)] shadow-2xl backdrop-blur-xl sm:w-80"
    >
      <div className="mb-2 flex items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search emojis (love, fire, hi...)"
          className="min-w-0 flex-1 rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3 py-1.5 text-xs text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent-soft)]"
        />
        <KeepFocusButton
          onTap={onClose}
          aria-label="Close emoji picker"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
        >
          ✕
        </KeepFocusButton>
      </div>

      {!query.trim() && (
        <div className="mb-2 flex items-center justify-between gap-1 border-b border-[var(--chat-border)] pb-2">
          {EMOJI_CATEGORIES.map((cat) => {
            const selected = cat.id === activeCategory;
            return (
              <KeepFocusButton
                key={cat.id}
                title={cat.label}
                onTap={() => setActiveCategory(cat.id)}
                className={`flex h-8 flex-1 items-center justify-center rounded-xl text-base transition ${
                  selected
                    ? "bg-[var(--chat-surface-strong)] ring-1 ring-[var(--chat-accent-soft)]"
                    : "opacity-70 hover:bg-[var(--chat-surface-hover)] hover:opacity-100"
                }`}
              >
                {cat.icon}
              </KeepFocusButton>
            );
          })}
        </div>
      )}

      <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto pr-0.5">
        {visibleEmojis.length === 0 ? (
          <p className="col-span-8 py-6 text-center text-xs text-[var(--chat-text-muted)]">
            No matching emojis
          </p>
        ) : (
          visibleEmojis.map((item) => (
            <KeepFocusButton
              key={item.char}
              onTap={() => onSelectEmoji(item.char)}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-xl transition hover:scale-120 hover:bg-[var(--chat-surface-hover)]"
            >
              {item.char}
            </KeepFocusButton>
          ))
        )}
      </div>
    </div>
  );
}
