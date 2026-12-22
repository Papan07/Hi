import { redirect } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveAvatarUrl } from "@/lib/chat/avatar-server";
import {
  getConversationMessages,
  listUserConversations,
} from "@/lib/chat/server";

export async function ChatGate() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const [threads, avatarUrl] = await Promise.all([
    listUserConversations(user.id),
    resolveAvatarUrl(user.id),
  ]);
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
