import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;

    const supabase = createAdminClient();
    const { error } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1,
    });

    if (error) {
      return NextResponse.json(
        { ok: false, prisma: "connected", supabase: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      prisma: "connected",
      supabase: "connected",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
