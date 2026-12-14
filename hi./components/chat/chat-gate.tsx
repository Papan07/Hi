import { redirect } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getConversationMessages,
  listUserConversations,
} from "@/lib/chat/server";

export async function ChatGate() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const threads = await listUserConversations(user.id);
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
      }}
      initialStatusNote={user.statusNote}
      initialThreads={threads}
      initialSelectedId={firstThreadId}
      initialMessages={initialMessages}
    />
  );
}
