import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "Please sign in again before deleting your account." }, { status: 401 });

  let body: { password?: string; confirmation?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (body.confirmation !== "DELETE" || typeof body.password !== "string" || body.password.length < 1) {
    return NextResponse.json({ error: "Enter your current password and type DELETE to confirm." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return NextResponse.json({ error: "Account deletion is not configured. Please contact support." }, { status: 503 });
  }

  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: verified, error: tokenError } = await authClient.auth.getUser(token);
  if (tokenError || !verified.user?.email || !verified.user.id) {
    return NextResponse.json({ error: "Your session has expired. Sign in again and retry." }, { status: 401 });
  }

  // Require the account password as fresh proof of identity, in addition to the bearer session.
  const { data: passwordCheck, error: passwordError } = await authClient.auth.signInWithPassword({
    email: verified.user.email,
    password: body.password,
  });
  if (passwordError || passwordCheck.user?.id !== verified.user.id) {
    return NextResponse.json({ error: "The current password is incorrect." }, { status: 403 });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Remove private uploaded files owned by this account before removing the Auth identity.
  const { data: objects, error: listError } = await admin.storage.from("backlink-submissions").list(verified.user.id, { limit: 1000 });
  if (!listError && objects?.length) {
    const paths = objects.map((item) => verified.user.id + "/" + item.name);
    const { error: removeError } = await admin.storage.from("backlink-submissions").remove(paths);
    if (removeError) return NextResponse.json({ error: "Could not remove private uploads. Your account has not been deleted." }, { status: 500 });
  }

  // Remove the public profile explicitly; user-owned rows with ON DELETE CASCADE are
  // removed by PostgreSQL when the Auth user is deleted.
  const { error: profileError } = await admin.from("profiles").delete().eq("id", verified.user.id);
  if (profileError && profileError.code !== "42P01") {
    return NextResponse.json({ error: "Could not remove the account profile. Your account has not been deleted." }, { status: 500 });
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(verified.user.id);
  if (deleteError) return NextResponse.json({ error: "Account deletion failed. Please contact support before retrying." }, { status: 500 });

  return NextResponse.json({ success: true, message: "Your account has been deleted." }, { headers: { "Cache-Control": "no-store" } });
}
