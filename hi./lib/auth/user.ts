import { prisma } from "@/lib/prisma";
import { normalizeEmail, normalizeUsername } from "@/lib/auth/otp";

export const USER_PUBLIC_SELECT = {
  id: true,
  username: true,
  email: true,
  name: true,
  phoneNumber: true,
  emailVerifiedAt: true,
} as const;

/**
 * Finds a user by either email address (contains `@`) or username.
 */
export async function findUserByIdentifier(identifier: string) {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.includes("@") && !trimmed.startsWith("@")) {
    return prisma.user.findUnique({
      where: { email: normalizeEmail(trimmed) },
      select: {
        ...USER_PUBLIC_SELECT,
        passwordHash: true,
      },
    });
  }

  const username = normalizeUsername(trimmed);
  if (!username) {
    return null;
  }

  return prisma.user.findUnique({
    where: { username },
    select: {
      ...USER_PUBLIC_SELECT,
      passwordHash: true,
    },
  });
}

/**
 * Finds a user by exact or normalized phone number digits (e.g. `+91 98765 43210` or `9876543210`).
 */
export async function findUserByPhoneNumber(phone: string) {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) {
    return null;
  }

  const exact = await prisma.user.findFirst({
    where: {
      OR: [{ phoneNumber: trimmed }, { phoneNumber: digits }],
    },
    select: USER_PUBLIC_SELECT,
  });
  if (exact) return exact;

  const lastDigits = digits.slice(-10);
  const candidates = await prisma.user.findMany({
    where: {
      phoneNumber: { contains: digits.slice(-4) },
    },
    select: USER_PUBLIC_SELECT,
    take: 50,
  });

  return (
    candidates.find((u) => {
      const uDigits = u.phoneNumber.replace(/\D/g, "");
      return (
        uDigits === digits ||
        (lastDigits.length >= 7 && uDigits.endsWith(lastDigits))
      );
    }) ?? null
  );
}

/**
 * Masks an email address for UI hints (e.g. `pa***@gmail.com`).
 */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}
