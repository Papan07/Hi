export const AVATAR_GRADIENTS = [
  "from-[#F5C5C8] to-[#EEB2B6]",
  "from-[#FDE09E] to-[#F7D17C]",
  "from-[#BFD6F7] to-[#A6C4F0]",
  "from-[#BEE5E3] to-[#A2D6D3]",
  "from-[#F2C6E8] to-[#E5AFDA]",
  "from-[#C9B8F5] to-[#B49FEF]",
] as const;

export function getAvatarGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || "HI";
}
