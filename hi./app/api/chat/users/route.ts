import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveAvatarUrls } from "@/lib/chat/avatar-server";
import { parsePrivacySettings } from "@/lib/chat/privacy";
import { hasSpecificUserSearch } from "@/lib/chat/saved-contacts";

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const { searchParams } = new URL(request.url);
    const rawQ = (searchParams.get("q") ?? "").trim();
    const qNoAt = rawQ.replace(/^@+/, "");
    const digits = rawQ.replace(/\D/g, "");
    const isPureDigits = /^\+?[\d\s()-]+$/.test(rawQ);
    const isPhoneSearch = isPureDigits && digits.length >= 10;
    const isAtHandle = rawQ.startsWith("@");
    const isEmailQuery = !isAtHandle && rawQ.includes("@");

    // Never return the full user directory when empty or too broad.
    if (!hasSpecificUserSearch(rawQ)) {
      return NextResponse.json({ users: [] });
    }

    const orFilters: Record<string, unknown>[] = [];

    if (isEmailQuery) {
      // Only match exact email so domain fragments like "@gmail.com" cannot enumerate users.
      orFilters.push({ email: { equals: rawQ, mode: "insensitive" } });
    } else if (isAtHandle) {
      orFilters.push({ username: { contains: qNoAt, mode: "insensitive" } });
    } else if (isPhoneSearch) {
      // Broad tail match to handle formatted numbers, then exact full-number filter below.
      orFilters.push({ phoneNumber: { contains: digits.slice(-4) } });
    } else {
      orFilters.push(
        { name: { contains: rawQ, mode: "insensitive" } },
        { username: { contains: qNoAt, mode: "insensitive" } }
      );
    }

    const candidates = await prisma.user.findMany({
      where: { OR: orFilters },
      orderBy: { name: "asc" },
      take: 25,
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        phoneNumber: true,
        statusNote: true,
        privacySettings: true,
        blockedUserIds: true,
      },
    });

    const qLower = rawQ.toLowerCase();
    const qNoAtLower = qNoAt.toLowerCase();

    const users = candidates
      .filter((u) => {
        if (isEmailQuery) {
          return u.email.toLowerCase() === qLower;
        }
        if (isAtHandle) {
          return u.username?.toLowerCase().includes(qNoAtLower) ?? false;
        }
        if (isPhoneSearch) {
          const userDigits = u.phoneNumber.replace(/\D/g, "");
          if (userDigits.length < 10) return false;
          return (
            userDigits === digits ||
            (userDigits.slice(-10) === digits.slice(-10) &&
              (digits.length === 10 ||
                userDigits.length === 10 ||
                userDigits.endsWith(digits) ||
                digits.endsWith(userDigits)))
          );
        }
        if (isPureDigits) {
          return false;
        }
        return (
          u.name.toLowerCase().includes(qLower) ||
          (u.username?.toLowerCase().includes(qNoAtLower) ?? false)
        );
      })
      .slice(0, 10);

    const avatarMap = await resolveAvatarUrls(users.map((u) => u.id));
    return NextResponse.json({
      users: users.map((u) => {
        const isSelf = u.id === currentUser.id;
        const blockedByUser = !isSelf && u.blockedUserIds.includes(currentUser.id);
        const priv = !isSelf ? parsePrivacySettings(u.privacySettings) : null;
        const hidePhoto = blockedByUser || priv?.photoVis === "Nobody";
        const hideAbout = blockedByUser || priv?.aboutVis === "Nobody";
        return {
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email,
          // Reveal phone number ONLY when the caller searched with the full phone number.
          phoneNumber: isPhoneSearch ? u.phoneNumber : null,
          statusNote: hideAbout ? null : u.statusNote,
          avatarUrl: hidePhoto ? null : (avatarMap.get(u.id) ?? null),
        };
      }),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
