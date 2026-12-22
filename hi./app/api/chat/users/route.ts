import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveAvatarUrls } from "@/lib/chat/avatar-server";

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

    if (!rawQ) {
      const users = await prisma.user.findMany({
        orderBy: { name: "asc" },
        take: 100,
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          phoneNumber: true,
          statusNote: true,
        },
      });
      const avatarMap = await resolveAvatarUrls(users.map((u) => u.id));
      return NextResponse.json({
        users: users.map((u) => ({
          ...u,
          avatarUrl: avatarMap.get(u.id) ?? null,
        })),
      });
    }

    const orFilters: Record<string, unknown>[] = [
      { name: { contains: rawQ, mode: "insensitive" } },
      { username: { contains: qNoAt || rawQ, mode: "insensitive" } },
      { email: { contains: rawQ, mode: "insensitive" } },
      { phoneNumber: { contains: rawQ, mode: "insensitive" } },
    ];

    if (digits.length >= 3) {
      orFilters.push({ phoneNumber: { contains: digits.slice(-4) } });
    }

    const candidates = await prisma.user.findMany({
      where: { OR: orFilters },
      orderBy: { name: "asc" },
      take: 60,
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        phoneNumber: true,
        statusNote: true,
      },
    });

    const qLower = rawQ.toLowerCase();
    const qNoAtLower = qNoAt.toLowerCase();

    const users = candidates
      .filter((u) => {
        const matchesText =
          u.name.toLowerCase().includes(qLower) ||
          (u.username?.toLowerCase().includes(qNoAtLower) ?? false) ||
          u.email.toLowerCase().includes(qLower) ||
          u.phoneNumber.toLowerCase().includes(qLower);

        if (matchesText) return true;
        if (digits.length >= 3) {
          const uDigits = u.phoneNumber.replace(/\D/g, "");
          return uDigits.includes(digits);
        }
        return false;
      })
      .slice(0, 30);

    const avatarMap = await resolveAvatarUrls(users.map((u) => u.id));
    return NextResponse.json({
      users: users.map((u) => ({
        ...u,
        avatarUrl: avatarMap.get(u.id) ?? null,
      })),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
