import { createClient, type User, type SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

export type AdminContext =
  | { ok: true; supabase: SupabaseClient; user: User; role: string }
  | { ok: false; status: number; error: string };

export async function getAdminContext(request: NextRequest): Promise<AdminContext> {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return { ok: false, status: 401, error: "Administrator sign-in required." };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { ok: false, status: 503, error: "Authentication service is not configured." };

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return { ok: false, status: 401, error: "Your session is invalid or expired. Sign in again." };

  const { data: membership, error: membershipError } = await supabase
    .from("admin_memberships")
    .select("role,is_active")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (membershipError || !membership || !membership.is_active) {
    return { ok: false, status: 403, error: "This account does not have active administrator permissions." };
  }
  return { ok: true, supabase, user: data.user, role: membership.role };
}
