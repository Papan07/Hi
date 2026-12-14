import { Suspense } from "react";
import { ChatGate } from "@/components/chat/chat-gate";

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] w-full bg-[#121013]">
          <div className="hidden w-[72px] border-r border-white/10 bg-[#151215] lg:block" />
          <div className="w-full border-r border-white/10 bg-[#121013] md:w-[340px] xl:w-[360px]" />
          <div className="hidden flex-1 bg-[#121013] md:block" />
        </div>
      }
    >
      <ChatGate />
    </Suspense>
  );
}
