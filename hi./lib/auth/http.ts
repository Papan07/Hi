import { NextResponse } from "next/server";
import { AuthFlowError } from "@/lib/auth/otp";

export function handleAuthRouteError(err: unknown) {
  if (err instanceof AuthFlowError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }

  const message =
    err instanceof Error ? err.message : "An unexpected error occurred.";
  return NextResponse.json({ error: message }, { status: 500 });
}
