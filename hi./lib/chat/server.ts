import { io } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthFlowError } from "@/lib/auth/otp";
import { getAvatarGradient, getInitials } from "@/lib/chat/avatar";
import { resolveAvatarUrls } from "@/lib/chat/avatar-server";
import { parsePrivacySettings } from "@/lib/chat/privacy";
import { emitToUser, isUserOnline } from "@/lib/chat/realtime";

export { getAvatarGradient, getInitials };

export interface MessageReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface SerializedMessage {
  id: string;
  sender: "me" | "them";
  senderId: string;
  senderName: string;
  text: string;
  time: string;
  createdAt: string;
  delivered?: boolean;
  read: boolean;
  replyTo?: {
    id: string;
    senderName: string;
    text: string;
  };
  reactions: MessageReactionSummary[];
  edited?: boolean;
  deletedForEveryone?: boolean;
  attachmentLabel?: string | null;
  attachmentType?: string | null;
  attachmentUrl?: string | null;
  attachmentDuration?: number | null;
  attachmentSize?: number | null;
}

export interface SerializedThread {
  id: string;
  peerId: string;
  isSelf: boolean;
  online: boolean;
  name: string;
  handle: string;
  initials: string;
  avatarBg: string;
  avatarUrl?: string | null;
  verified: boolean;
  statusText: string;
  noteText?: string | null;
  unreadCount: number;
  pinnedMessageId?: string | null;
  pinnedText?: string | null;
  lastMessageText: string;
  lastMessageSenderIsMe: boolean;
  lastMessageDelivered?: boolean;
  lastMessageRead: boolean;
  lastMessageTime: string;
  lastMessageCreatedAt?: string | null;
  updatedAt: string;
  blockedByMe?: boolean;
  blockedByPeer?: boolean;
}

export interface ChatDirectoryUser {
  id: string;
  name: string;
  username: string | null;
  email: string;
  phoneNumber: string | null;
  statusNote: string | null;
  avatarUrl?: string | null;
}

export function orderedUserPair(idA: string, idB: string): [string, string] {
  return idA <= idB ? [idA, idB] : [idB, idA];
}

function formatMessageTime(date: Date): string {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatThreadTime(date: Date): string {
  const now = new Date();
  const sameDay =
    date.getUTCFullYear() === now.getUTCFullYear() &&
    date.getUTCMonth() === now.getUTCMonth() &&
    date.getUTCDate() === now.getUTCDate();

  if (sameDay) {
    return formatMessageTime(date);
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function normalizeReactionMap(
  raw: unknown
): Record<string, string[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string[]> = {};
  for (const [emoji, list] of Object.entries(raw)) {
    if (Array.isArray(list)) {
      result[emoji] = list.filter((id): id is string => typeof id === "string");
    }
  }
  return result;
}

function summarizeReactions(
  raw: unknown,
  currentUserId: string
): MessageReactionSummary[] {
  const map = normalizeReactionMap(raw);
  return Object.entries(map)
    .filter(([, users]) => users.length > 0)
    .map(([emoji, users]) => ({
      emoji,
      count: users.length,
      reactedByMe: users.includes(currentUserId),
    }));
}

interface RawMessageWithRelations {
  id: string;
  senderId: string;
  body: string;
  attachmentLabel: string | null;
  attachmentType: string | null;
  attachmentUrl: string | null;
  attachmentDuration: number | null;
  reactions: unknown;
  editedAt?: Date | null;
  deletedForEveryoneAt?: Date | null;
  deliveredAt?: Date | null;
  readAt: Date | null;
  createdAt: Date;
  sender: {
    id: string;
    name: string;
  };
  replyTo?: {
    id: string;
    body: string;
    deletedForEveryoneAt?: Date | null;
    sender: {
      id: string;
      name: string;
    };
  } | null;
}

export function serializeMessage(
  msg: RawMessageWithRelations,
  currentUserId: string
): SerializedMessage {
  const isMe = msg.senderId === currentUserId;
  const deletedForEveryone = Boolean(msg.deletedForEveryoneAt);
  const edited = Boolean(msg.editedAt) && !deletedForEveryone;

  return {
    id: msg.id,
    sender: isMe ? "me" : "them",
    senderId: msg.senderId,
    senderName: isMe ? "You" : msg.sender.name,
    text: deletedForEveryone ? "This message was deleted" : msg.body,
    time: formatMessageTime(msg.createdAt),
    createdAt: msg.createdAt.toISOString(),
    delivered: Boolean(msg.deliveredAt || msg.readAt),
    read: Boolean(msg.readAt),
    edited,
    deletedForEveryone,
    ...(msg.replyTo
      ? {
          replyTo: {
            id: msg.replyTo.id,
            senderName:
              msg.replyTo.sender.id === currentUserId
                ? "You"
                : msg.replyTo.sender.name,
            text: msg.replyTo.deletedForEveryoneAt
              ? "This message was deleted"
              : msg.replyTo.body,
          },
        }
      : {}),
    reactions: deletedForEveryone
      ? []
      : summarizeReactions(msg.reactions, currentUserId),
    attachmentLabel: deletedForEveryone ? null : msg.attachmentLabel,
    attachmentType: deletedForEveryone ? null : msg.attachmentType,
    attachmentUrl: deletedForEveryone ? null : msg.attachmentUrl,
    attachmentDuration:
      !deletedForEveryone && msg.attachmentType !== "file"
        ? msg.attachmentDuration
        : null,
    attachmentSize:
      !deletedForEveryone && msg.attachmentType === "file"
        ? msg.attachmentDuration
        : null,
  };
}

/**
 * Ensures every user has a "Saved Messages" self-conversation so messaging works immediately.
 */
export async function ensureSavedMessagesConversation(userId: string) {
  const existing = await prisma.conversation.findUnique({
    where: {
      userAId_userBId: {
        userAId: userId,
        userBId: userId,
      },
    },
    select: { id: true },
  });

  if (existing) {
    return existing.id;
  }

  const created = await prisma.conversation.create({
    data: {
      userAId: userId,
      userBId: userId,
      messages: {
        create: {
          senderId: userId,
          body: "Welcome to Hiee! Chat! Send a note here or click + to message any registered user.",
          readAt: new Date(),
        },
      },
    },
    select: { id: true },
  });

  return created.id;
}

export async function assertConversationMember(
  conversationId: string,
  userId: string
) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      userAId: true,
      userBId: true,
      pinnedMessageId: true,
      hiddenForUserIds: true,
    },
  });

  if (
    !conversation ||
    (conversation.userAId !== userId && conversation.userBId !== userId)
  ) {
    throw new AuthFlowError("Conversation not found.", 404);
  }

  return conversation;
}

async function fetchUserConversations(currentUserId: string) {
  return prisma.conversation.findMany({
    where: {
      AND: [
        { OR: [{ userAId: currentUserId }, { userBId: currentUserId }] },
        { NOT: { hiddenForUserIds: { has: currentUserId } } },
      ],
    },
    orderBy: { updatedAt: "desc" },
    include: {
      userA: {
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          statusNote: true,
          privacySettings: true,
          blockedUserIds: true,
        },
      },
      userB: {
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          statusNote: true,
          privacySettings: true,
          blockedUserIds: true,
        },
      },
      messages: {
        where: {
          NOT: { deletedForUserIds: { has: currentUserId } },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          senderId: true,
          body: true,
          deletedForEveryoneAt: true,
          deliveredAt: true,
          readAt: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function listUserConversationsWithSelfAvatar(
  currentUserId: string,
  includeSelfAvatar = true
): Promise<{ threads: SerializedThread[]; selfAvatarUrl: string | null }> {
  await io();
  let conversations = await fetchUserConversations(currentUserId);

  if (!conversations.some((c) => c.userAId === c.userBId)) {
    await ensureSavedMessagesConversation(currentUserId);
    conversations = await fetchUserConversations(currentUserId);
  }

  const conversationIds = conversations.map((c) => c.id);
  const pinnedIds = conversations
    .map((c) => c.pinnedMessageId)
    .filter((id): id is string => Boolean(id));
  const peerIds = conversations
    .filter((c) => c.userAId !== c.userBId)
    .map((c) => (c.userAId === currentUserId ? c.userBId : c.userAId));
  const avatarLookupIds = includeSelfAvatar
    ? [currentUserId, ...peerIds]
    : peerIds;

  const [unreadGroups, pinnedMessages, avatarMap] = await Promise.all([
    conversationIds.length > 0
      ? prisma.message.groupBy({
          by: ["conversationId"],
          where: {
            conversationId: { in: conversationIds },
            senderId: { not: currentUserId },
            readAt: null,
            NOT: { deletedForUserIds: { has: currentUserId } },
          },
          _count: { _all: true },
        })
      : [],
    pinnedIds.length > 0
      ? prisma.message.findMany({
          where: {
            id: { in: pinnedIds },
            NOT: { deletedForUserIds: { has: currentUserId } },
          },
          select: { id: true, body: true },
        })
      : [],
    resolveAvatarUrls(avatarLookupIds),
  ]);

  const unreadMap = new Map(
    unreadGroups.map((g) => [g.conversationId, g._count._all])
  );
  const pinnedMap = new Map(pinnedMessages.map((m) => [m.id, m.body]));

  const threads = conversations.map((conv) => {
    const isSelf = conv.userAId === conv.userBId;
    const me = conv.userAId === currentUserId ? conv.userA : conv.userB;
    const peer =
      conv.userAId === currentUserId ? conv.userB : conv.userA;
    const blockedByMe = !isSelf && me.blockedUserIds.includes(peer.id);
    const blockedByPeer = !isSelf && peer.blockedUserIds.includes(currentUserId);
    const peerPrivacy = isSelf ? null : parsePrivacySettings(peer.privacySettings);
    const hidePeerPhoto = blockedByPeer || peerPrivacy?.photoVis === "Nobody";
    const hidePeerAbout = blockedByPeer || peerPrivacy?.aboutVis === "Nobody";
    const hidePeerOnline =
      blockedByPeer || blockedByMe || peerPrivacy?.lastSeenVis === "Nobody";
    const lastMsg = conv.messages[0];

    return {
      id: conv.id,
      peerId: peer.id,
      isSelf,
      online: isSelf ? true : hidePeerOnline ? false : isUserOnline(peer.id),
      blockedByMe,
      blockedByPeer,
      name: isSelf ? "Saved Messages" : peer.name,
      handle: isSelf
        ? "personal space"
        : peer.username
          ? `@${peer.username}`
          : peer.email,
      initials: isSelf ? "★" : getInitials(peer.name),
      avatarBg: isSelf
        ? "from-[#8B2B58] to-[#5A1C46]"
        : getAvatarGradient(peer.id),
      avatarUrl: isSelf || hidePeerPhoto ? null : (avatarMap.get(peer.id) ?? null),
      verified: true,
      statusText: isSelf ? "your private notes" : "active on Hiee!",
      noteText: isSelf || hidePeerAbout ? null : peer.statusNote,
      unreadCount: unreadMap.get(conv.id) ?? 0,
      pinnedMessageId: conv.pinnedMessageId,
      pinnedText: conv.pinnedMessageId
        ? pinnedMap.get(conv.pinnedMessageId) ?? null
        : null,
      lastMessageText: lastMsg
        ? lastMsg.deletedForEveryoneAt
          ? "This message was deleted"
          : lastMsg.body
        : "No messages yet",
      lastMessageSenderIsMe: lastMsg ? lastMsg.senderId === currentUserId : false,
      lastMessageDelivered: Boolean(lastMsg?.deliveredAt || lastMsg?.readAt),
      lastMessageRead: Boolean(lastMsg?.readAt),
      lastMessageTime: lastMsg
        ? formatThreadTime(lastMsg.createdAt)
        : formatThreadTime(conv.updatedAt),
      lastMessageCreatedAt: lastMsg ? lastMsg.createdAt.toISOString() : null,
      updatedAt: conv.updatedAt.toISOString(),
    };
  });

  return {
    threads,
    selfAvatarUrl: includeSelfAvatar ? (avatarMap.get(currentUserId) ?? null) : null,
  };
}

export async function listUserConversations(
  currentUserId: string
): Promise<SerializedThread[]> {
  const { threads } = await listUserConversationsWithSelfAvatar(
    currentUserId,
    false
  );
  return threads;
}

export async function getInitialConversationMessages(
  conversationId: string,
  currentUserId: string,
  peerId: string,
  unreadCount: number
): Promise<SerializedMessage[]> {
  await io();

  const messagesPromise = prisma.message.findMany({
    where: {
      conversationId,
      NOT: { deletedForUserIds: { has: currentUserId } },
    },
    orderBy: { createdAt: "desc" },
    take: 80,
    include: {
      sender: { select: { id: true, name: true } },
      replyTo: {
        select: {
          id: true,
          body: true,
          deletedForEveryoneAt: true,
          sender: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (unreadCount > 0) {
    const now = new Date();
    const [, , messages] = await Promise.all([
      prisma.message.updateMany({
        where: {
          conversationId,
          senderId: { not: currentUserId },
          readAt: null,
        },
        data: { readAt: now },
      }),
      prisma.message.updateMany({
        where: {
          conversationId,
          senderId: { not: currentUserId },
          deliveredAt: null,
        },
        data: { deliveredAt: now },
      }),
      messagesPromise,
    ]);

    if (peerId !== currentUserId) {
      after(async () => {
        await emitToUser(peerId, "chat:messages-read", {
          conversationId,
          readerId: currentUserId,
        });
      });
    }

    return messages.reverse().map((m) => serializeMessage(m, currentUserId));
  }

  const messages = await messagesPromise;
  return messages.reverse().map((m) => serializeMessage(m, currentUserId));
}

export async function getConversationMessages(
  conversationId: string,
  currentUserId: string,
  skipRead = false
) {
  await io();
  const conv = await assertConversationMember(conversationId, currentUserId);

  const now = new Date();
  if (skipRead) {
    await prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: currentUserId },
        deliveredAt: null,
      },
      data: { deliveredAt: now },
    });
  } else {
    // Mark incoming unread messages as read when opening/polling the thread.
    const [marked] = await Promise.all([
      prisma.message.updateMany({
        where: {
          conversationId,
          senderId: { not: currentUserId },
          readAt: null,
        },
        data: { readAt: now },
      }),
      prisma.message.updateMany({
        where: {
          conversationId,
          senderId: { not: currentUserId },
          deliveredAt: null,
        },
        data: { deliveredAt: now },
      }),
    ]);

    if (marked.count > 0) {
      const peerId =
        conv.userAId === currentUserId ? conv.userBId : conv.userAId;
      if (peerId !== currentUserId) {
        after(async () => {
          await emitToUser(peerId, "chat:messages-read", {
            conversationId,
            readerId: currentUserId,
          });
        });
      }
    }
  }

  const [messages, pinnedMessage] = await Promise.all([
    prisma.message.findMany({
      where: {
        conversationId,
        NOT: { deletedForUserIds: { has: currentUserId } },
      },
      orderBy: { createdAt: "asc" },
      include: {
        sender: { select: { id: true, name: true } },
        replyTo: {
          select: {
            id: true,
            body: true,
            deletedForEveryoneAt: true,
            sender: { select: { id: true, name: true } },
          },
        },
      },
    }),
    conv.pinnedMessageId
      ? prisma.message.findFirst({
          where: {
            id: conv.pinnedMessageId,
            deletedForEveryoneAt: null,
            NOT: { deletedForUserIds: { has: currentUserId } },
          },
          select: { id: true, body: true },
        })
      : Promise.resolve(null),
  ]);

  return {
    messages: messages.map((m) => serializeMessage(m, currentUserId)),
    pinnedMessageId: pinnedMessage?.id ?? null,
    pinnedText: pinnedMessage?.body ?? null,
  };
}

export async function getLatestVisibleMessagePreview(
  conversationId: string,
  userId: string
) {
  const latest = await prisma.message.findFirst({
    where: {
      conversationId,
      NOT: { deletedForUserIds: { has: userId } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      senderId: true,
      body: true,
      deletedForEveryoneAt: true,
      deliveredAt: true,
      readAt: true,
      createdAt: true,
    },
  });

  return {
    lastMessageText: latest
      ? latest.deletedForEveryoneAt
        ? "This message was deleted"
        : latest.body
      : "No messages yet",
    lastMessageSenderIsMe: latest ? latest.senderId === userId : false,
    lastMessageDelivered: Boolean(latest?.deliveredAt || latest?.readAt),
    lastMessageRead: Boolean(latest?.readAt),
    lastMessageTime: latest ? formatThreadTime(latest.createdAt) : "",
    lastMessageCreatedAt: latest ? latest.createdAt.toISOString() : null,
  };
}
