import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Database is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function adminContext(request: NextRequest) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Admin sign-in required.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const allow = (process.env.INDEXINGO_ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!url || !anon || !allow.length) throw new Error("Admin moderation is not configured. Set INDEXINGO_ADMIN_EMAILS.");
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error } = await auth.auth.getUser(token);
  if (error || !user?.email || !allow.includes(user.email.toLowerCase())) throw new Error("Administrator access denied.");
  return {
    admin: createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: "Bearer " + token } },
    }),
    email: user.email,
  };
}

function validUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) throw new Error("Enter a valid public URL.");
  const parsed = new URL(value.trim());
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password ||
      ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) || parsed.hostname.endsWith(".local")) {
    throw new Error("Only public HTTP or HTTPS URLs are allowed.");
  }
  return parsed.toString();
}

export async function GET(request: NextRequest) {
  try {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (token) {
      try {
        const { admin } = await adminContext(request);
        const { data, error } = await admin.from("public_backlink_submissions")
          .select("id,source_url,target_url,anchor_text,created_at,status,user_id")
          .order("created_at", { ascending: false }).limit(1000);
        if (error) throw error;
        return NextResponse.json({ listings: data || [], admin: true }, { headers: { "Cache-Control": "no-store" } });
      } catch {
        // Non-admin sessions receive public records only.
      }
    }
    const { data, error } = await publicClient().from("public_backlink_submissions")
      .select("id,source_url,target_url,anchor_text,created_at")
      .in("status", ["approved", "published"]).order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return NextResponse.json({ listings: data || [] }, {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not load listings." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Sign in before submitting a backlink." }, { status: 401 });
    const client = publicClient();
    const { data: { user }, error: authError } = await client.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: "Your session is invalid. Sign in again." }, { status: 401 });
    const body = await request.json();
    const source_url = validUrl(body.sourceUrl);
    const target_url = validUrl(body.targetUrl);
    const anchor_text = typeof body.anchorText === "string" ? body.anchorText.trim().slice(0, 300) || null : null;
    const { data, error } = await client.from("public_backlink_submissions")
      .insert({ user_id: user.id, source_url, target_url, anchor_text }).select("id,status").single();
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "This backlink was already submitted." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ submission: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Submission failed." }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { admin, email } = await adminContext(request);
    const body = await request.json();
    const allowed = ["approved", "published", "removed", "rejected", "trashed"];
    if (typeof body.id !== "string" || !allowed.includes(body.status)) {
      return NextResponse.json({ error: "A submission ID and valid moderation status are required." }, { status: 400 });
    }
    const { data: current, error: readError } = await admin.from("public_backlink_submissions")
      .select("id,status,source_url,target_url").eq("id", body.id).single();
    if (readError || !current) return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    const { data, error } = await admin.from("public_backlink_submissions")
      .update({
        status: body.status,
        admin_note: typeof body.note === "string" ? body.note.slice(0, 500) : null,
        reviewed_at: new Date().toISOString(),
      }).eq("id", body.id).select("id,status").single();
    if (error) throw error;
    const action = body.status === "approved" && current.status === "removed" ? "restored"
      : body.status === "approved" && current.status === "published" ? "unpublished" : body.status;
    const { error: auditError } = await admin.from("backlink_moderation_audit").insert({
      submission_id: body.id, admin_email: email, action, previous_status: current.status,
      new_status: body.status, source_url: current.source_url, target_url: current.target_url,
    });
    if (auditError) throw auditError;
    return NextResponse.json({ submission: data, sitemapEligible: body.status === "approved" || body.status === "published" });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Moderation action failed.";
    return NextResponse.json({ error: message }, {
      status: message === "Administrator access denied." ? 403 : message === "Admin sign-in required." ? 401 : 400,
    });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { admin, email } = await adminContext(request);
    const body = await request.json();
    if (typeof body.id !== "string") return NextResponse.json({ error: "Submission ID is required." }, { status: 400 });
    const { data: current, error: readError } = await admin.from("public_backlink_submissions")
      .select("id,status,source_url,target_url").eq("id", body.id).single();
    if (readError || !current) return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    const { error: auditError } = await admin.from("backlink_moderation_audit").insert({
      submission_id: body.id, admin_email: email, action: "permanently_deleted",
      previous_status: current.status, new_status: null, source_url: current.source_url, target_url: current.target_url,
    });
    if (auditError) throw auditError;
    const { error } = await admin.from("public_backlink_submissions").delete().eq("id", body.id);
    if (error) throw error;
    return NextResponse.json({ deleted: true, id: body.id });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Permanent delete failed.";
    return NextResponse.json({ error: message }, {
      status: message === "Administrator access denied." ? 403 : message === "Admin sign-in required." ? 401 : 400,
    });
  }
}
