import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";
import { parsePrivacySettings } from "@/lib/chat/privacy";
import { emitToUser } from "@/lib/chat/realtime";

const DAY_MS = 24 * 60 * 60 * 1000;

function formatStatusTimeLabel(date: Date): string {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function serializeStatus(
  row: {
    id: string;
    userId: string;
    kind: string;
    text: string | null;
    caption: string | null;
    mediaUrl: string | null;
    bgStyle: string;
    fontClass: string | null;
    audience: string;
    viewerIds: string[];
    createdAt: Date;
  },
  viewerUserId: string
) {
  const isOwner = row.userId === viewerUserId;
  const nonSelfViewers = row.viewerIds.filter((id) => id !== row.userId);
  return {
    id: row.id,
    userId: row.userId,
    kind:
      row.kind === "image" || row.kind === "video" ? row.kind : ("text" as const),
    text: row.text ?? undefined,
    caption: row.caption ?? undefined,
    mediaUrl: row.mediaUrl ?? undefined,
    bgStyle: row.bgStyle,
    fontClass: row.fontClass ?? undefined,
    audience: row.audience,
    createdAt: row.createdAt.getTime(),
    timeLabel: formatStatusTimeLabel(row.createdAt),
    viewedByMe: isOwner ? true : row.viewerIds.includes(viewerUserId),
    ...(isOwner ? { viewCount: nonSelfViewers.length } : {}),
  };
}

async function getPeerUserIds(currentUserId: string): Promise<string[]> {
  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [{ userAId: currentUserId }, { userBId: currentUserId }],
    },
    select: { userAId: true, userBId: true },
  });

  const peerSet = new Set<string>();
  for (const c of conversations) {
    if (c.userAId !== currentUserId) peerSet.add(c.userAId);
    if (c.userBId !== currentUserId) peerSet.add(c.userBId);
  }
  return Array.from(peerSet);
}

export async function GET() {
  try {
    const session = await getSessionPayload();
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const currentUserId = session.sub;
    const [peerIds, meRow] = await Promise.all([
      getPeerUserIds(currentUserId),
      prisma.user.findUnique({
        where: { id: currentUserId },
        select: { blockedUserIds: true },
      }),
    ]);
    const myBlockedSet = new Set(meRow?.blockedUserIds ?? []);
    const peerUsers =
      peerIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: peerIds } },
            select: { id: true, privacySettings: true, blockedUserIds: true },
          })
        : [];
    const allowedPeerIds = peerUsers
      .filter(
        (u) =>
          !myBlockedSet.has(u.id) &&
          !u.blockedUserIds.includes(currentUserId) &&
          parsePrivacySettings(u.privacySettings).statusVis !== "Nobody"
      )
      .map((u) => u.id);
    const allUserIds = [currentUserId, ...allowedPeerIds];

    const rows = await prisma.statusUpdate.findMany({
      where: {
        userId: { in: allUserIds },
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    });

    const myStatuses = [];
    const peerStatuses: Record<
      string,
      ReturnType<typeof serializeStatus>[]
    > = {};

    for (const row of rows) {
      const serialized = serializeStatus(row, currentUserId);
      if (row.userId === currentUserId) {
        myStatuses.push(serialized);
      } else {
        if (!peerStatuses[row.userId]) {
          peerStatuses[row.userId] = [];
        }
        peerStatuses[row.userId].push(serialized);
      }
    }

    return NextResponse.json({ myStatuses, peerStatuses });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const [session, rawBody] = await Promise.all([
      getSessionPayload(),
      request.json().catch(() => null),
    ]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const currentUserId = session.sub;
    const body = rawBody as {
      kind?: unknown;
      text?: unknown;
      caption?: unknown;
      mediaUrl?: unknown;
      bgStyle?: unknown;
      fontClass?: unknown;
      audience?: unknown;
    } | null;

    const kind =
      body?.kind === "image" || body?.kind === "video" ? body.kind : "text";
    const text =
      typeof body?.text === "string" ? body.text.trim().slice(0, 500) : "";
    const caption =
      typeof body?.caption === "string"
        ? body.caption.trim().slice(0, 300)
        : "";
    const mediaUrl =
      typeof body?.mediaUrl === "string" &&
      body.mediaUrl.startsWith("/api/chat/media/")
        ? body.mediaUrl.trim().slice(0, 256)
        : null;
    const bgStyle =
      typeof body?.bgStyle === "string" && body.bgStyle.trim()
        ? body.bgStyle.trim().slice(0, 240)
        : "linear-gradient(150deg, #6E5278 0%, #9E6870 46%, #DB9B77 100%)";
    const fontClass =
      typeof body?.fontClass === "string"
        ? body.fontClass.trim().slice(0, 120)
        : null;
    const audience =
      body?.audience === "Close friends" ||
      body?.audience === "Only share with..."
        ? body.audience
        : "My contacts";

    if (kind === "text" && !text) {
      throw new AuthFlowError("Please enter status text.", 400);
    }
    if ((kind === "image" || kind === "video") && !mediaUrl) {
      throw new AuthFlowError("Status media upload failed.", 400);
    }

    const summary = (caption || text || "Shared a status update").slice(0, 60);

    const [created] = await prisma.$transaction([
      prisma.statusUpdate.create({
        data: {
          userId: currentUserId,
          kind,
          text: text || null,
          caption: caption || null,
          mediaUrl,
          bgStyle,
          fontClass,
          audience,
          viewerIds: [],
          expiresAt: new Date(Date.now() + DAY_MS),
        },
      }),
      prisma.user.update({
        where: { id: currentUserId },
        data: { statusNote: summary },
      }),
    ]);

    const ownerStatus = serializeStatus(created, currentUserId);
    const peerBroadcastStatus = {
      ...ownerStatus,
      viewedByMe: false,
    };
    delete peerBroadcastStatus.viewCount;

    after(async () => {
      const peerIds = await getPeerUserIds(currentUserId);
      await Promise.all(
        peerIds.map((peerId) =>
          emitToUser(peerId, "chat:status-updated", {
            userId: currentUserId,
            status: peerBroadcastStatus,
          })
        )
      );
    });

    return NextResponse.json({ status: ownerStatus }, { status: 201 });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const [session, rawBody] = await Promise.all([
      getSessionPayload(),
      request.json().catch(() => null),
    ]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const currentUserId = session.sub;
    const body = rawBody as {
      statusId?: unknown;
      statusIds?: unknown;
    } | null;

    const idSet = new Set<string>();
    if (typeof body?.statusId === "string" && body.statusId.trim()) {
      idSet.add(body.statusId.trim());
    }
    if (Array.isArray(body?.statusIds)) {
      for (const rawId of body.statusIds) {
        if (typeof rawId === "string" && rawId.trim()) {
          idSet.add(rawId.trim());
        }
      }
    }

    const targetIds = Array.from(idSet);
    if (targetIds.length === 0) {
      return NextResponse.json({ ok: true, markedIds: [] });
    }

    const unviewed = await prisma.statusUpdate.findMany({
      where: {
        id: { in: targetIds },
        userId: { not: currentUserId },
        expiresAt: { gt: new Date() },
        NOT: { viewerIds: { has: currentUserId } },
      },
      select: { id: true, userId: true },
    });

    if (unviewed.length === 0) {
      return NextResponse.json({ ok: true, markedIds: [] });
    }

    await prisma.statusUpdate.updateMany({
      where: {
        id: { in: unviewed.map((r) => r.id) },
        NOT: { viewerIds: { has: currentUserId } },
      },
      data: {
        viewerIds: { push: currentUserId },
      },
    });

    const authorIds = Array.from(new Set(unviewed.map((r) => r.userId)));
    const markedIds = unviewed.map((r) => r.id);

    after(async () => {
      await Promise.all(
        authorIds.map((authorId) =>
          emitToUser(authorId, "chat:status-updated", {
            viewerId: currentUserId,
            viewedStatusIds: markedIds,
          })
        )
      );
    });

    return NextResponse.json({ ok: true, markedIds });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSessionPayload();
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") ?? "").trim();
    if (!id) {
      throw new AuthFlowError("Status id is required.", 400);
    }

    await prisma.statusUpdate.deleteMany({
      where: { id, userId: session.sub },
    });

    after(async () => {
      const peerIds = await getPeerUserIds(session.sub);
      await Promise.all(
        peerIds.map((peerId) =>
          emitToUser(peerId, "chat:status-updated", {
            userId: session.sub,
            deletedId: id,
          })
        )
      );
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
