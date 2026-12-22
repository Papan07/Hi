import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { unregisterPushOnLogout } from "@/lib/chat/push-client";

/**
 * Unregisters push notifications, clears the session cookie, and navigates
 * to `target`, forcing a reload if already at the target pathname.
 */
export async function logoutAndNavigate(
  router: AppRouterInstance,
  target = "/"
): Promise<void> {
  await unregisterPushOnLogout();
  await fetch("/api/auth/logout", { method: "POST" });
  if (typeof window !== "undefined" && window.location.pathname === target) {
    window.location.replace(target);
    return;
  }
  router.replace(target);
  router.refresh();
}
