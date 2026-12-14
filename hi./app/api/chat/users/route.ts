import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim();

    const users = await prisma.user.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { username: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        statusNote: true,
      },
    });

    return NextResponse.json({ users });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
