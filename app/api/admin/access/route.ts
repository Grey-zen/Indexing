import { NextRequest, NextResponse } from "next/server";
import { getAdminContext } from "@/lib/supabase/admin-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const context = await getAdminContext(request);
  if (!context.ok) return NextResponse.json({ isAdmin: false, error: context.error }, { status: context.status, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ isAdmin: true, role: context.role, email: context.user.email }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
