import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

/**
 * Clears the session cookie and navigates to `target`, forcing a full reload
 * if the current URL was already rewritten to the same pathname.
 */
export async function logoutAndNavigate(
  router: AppRouterInstance,
  target = "/"
): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
  if (typeof window !== "undefined" && window.location.pathname === target) {
    window.location.replace(target);
    return;
  }
  router.replace(target);
  router.refresh();
}
