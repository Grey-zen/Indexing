import { NextRequest, NextResponse } from "next/server";
import { createRequestSupabaseClient } from "@/lib/supabase/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await createRequestSupabaseClient(request);
  if (!auth.client || !auth.user) {
    return NextResponse.json(
      { isAdmin: false, error: auth.error || "Sign-in required." },
      { status: auth.status || 401, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const allowlist = (process.env.INDEXINGO_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const accountEmail = auth.user.email?.trim().toLowerCase() || "";
  const isAdminEmail = Boolean(accountEmail && allowlist.includes(accountEmail));

  if (!isAdminEmail) {
    return NextResponse.json(
      { isAdmin: false, isAdminEmail: false, error: "This email is not on the administrator allowlist." },
      { status: 403, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  // Return the allowlist signal even if the database role check is temporarily
  // unavailable. The member sign-in page uses it to stop admin accounts from
  // entering the normal member flow and show the correct warning in place.
  const { data, error } = await auth.client.rpc("is_indexingo_owner_or_admin");
  if (error) {
    return NextResponse.json(
      { isAdmin: false, isAdminEmail: true, error: "Could not verify administrator permissions. Please try the Administrator Login page again." },
      { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
  if (data !== true) {
    return NextResponse.json(
      { isAdmin: false, isAdminEmail: true, error: "This email is reserved for administrator access, but its database role is not authorized. Contact the site administrator." },
      { status: 403, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  return NextResponse.json(
    { isAdmin: true, isAdminEmail: true, role: "admin" },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
