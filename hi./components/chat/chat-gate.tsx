import { redirect } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { findUserProfileById, getSessionPayload } from "@/lib/auth/session";
import {
  getConversationMessages,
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

  const firstThreadId = threads[0]?.id ?? null;
  const initialMessages = firstThreadId
    ? (await getConversationMessages(firstThreadId, user.id)).messages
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
      initialSelectedId={firstThreadId}
      initialMessages={initialMessages}
    />
  );
}
