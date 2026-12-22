import { redirect } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { findUserProfileById, getSessionPayload } from "@/lib/auth/session";
import {
  getInitialConversationMessages,
  listUserConversationsWithSelfAvatar,
} from "@/lib/chat/server";

export async function ChatGate() {
  const session = await getSessionPayload();

  if (!session) {
    redirect("/login");
  }

  const [user, { threads, selfAvatarUrl: avatarUrl }] = await Promise.all([
    findUserProfileById(session.sub),
    listUserConversationsWithSelfAvatar(session.sub, true),
  ]);

  if (!user) {
    redirect("/login");
  }

  const firstThread = threads[0] ?? null;
  const initialMessages = firstThread
    ? await getInitialConversationMessages(
        firstThread.id,
        user.id,
        firstThread.peerId,
        firstThread.unreadCount
      )
    : [];

  return (
    <ChatWorkspace
      initialUser={{
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        avatarUrl,
      }}
      initialStatusNote={user.statusNote}
      initialThreads={threads}
      initialSelectedId={firstThread?.id ?? null}
      initialMessages={initialMessages}
    />
  );
}
