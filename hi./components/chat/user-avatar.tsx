"use client";

import { useState } from "react";

interface AvatarContentProps {
  avatarUrl?: string | null;
  name: string;
  initials: string;
  className?: string;
}

/**
 * Renders a user's profile image inside an avatar container and falls back
 * gracefully to initials if no photo is set or if loading fails.
 */
export function AvatarContent({
  avatarUrl,
  name,
  initials,
  className = "h-full w-full rounded-full object-cover",
}: AvatarContentProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(avatarUrl) && failedUrl !== avatarUrl;

  if (!showImage || !avatarUrl) {
    return <>{initials}</>;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarUrl}
      alt={name}
      onError={() => setFailedUrl(avatarUrl)}
      className={className}
    />
  );
}
