import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/token";

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (token && verifySessionToken(token)) {
      const response = NextResponse.rewrite(new URL("/chat", request.url));
      response.headers.set(
        "Cache-Control",
        "private, no-store, no-cache, must-revalidate"
      );
      return response;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
