import { Suspense } from "react";
import { ChatGate } from "@/components/chat/chat-gate";

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] w-full bg-[#DEE6E3] text-[#232234]">
          <div className="hidden w-[72px] shrink-0 bg-[#452F56] lg:block" />
          <div className="flex w-full shrink-0 flex-col border-r border-[#E5EAE8] bg-white p-4 md:w-[340px] xl:w-[360px]">
            <div className="mb-4 flex items-center justify-between">
              <div className="h-7 w-24 animate-pulse rounded-full bg-[#EFF2F1]" />
              <div className="h-8 w-8 animate-pulse rounded-full bg-[#EFF2F1]" />
            </div>
            <div className="mb-4 h-10 w-full animate-pulse rounded-full bg-[#EFF2F1]" />
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="flex items-center gap-3 py-1.5">
                  <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-[#EFF2F1]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/5 animate-pulse rounded-full bg-[#EFF2F1]" />
                    <div className="h-3 w-3/4 animate-pulse rounded-full bg-[#EFF2F1]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div
            className="hidden flex-1 md:block"
            style={{
              background:
                "linear-gradient(180deg, #DCE6E4 0%, #E6E8DE 58%, #F0DEC4 100%)",
            }}
          />
        </div>
      }
    >
      <ChatGate />
    </Suspense>
  );
}
