import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validPublicUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function getUserClient(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !key || !token) return null;

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}

export async function GET(request: NextRequest) {
  const auth = await getUserClient(request);
  if (!auth) return NextResponse.json({ error: "Please sign in to view saved backlink monitors." }, { status: 401 });

  const { data, error } = await auth.supabase
    .from("backlink_monitors")
    .select("id,source_url,target_url,anchor_text,is_active,recheck_interval_hours,next_check_at,last_checked_at,last_result,last_error,created_at")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return NextResponse.json({ error: "Could not load your backlink monitors." }, { status: 500 });
  return NextResponse.json({ monitors: data || [] });
}

export async function POST(request: NextRequest) {
  const auth = await getUserClient(request);
  if (!auth) return NextResponse.json({ error: "Please sign in to save backlink monitors." }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 }); }

  const entries = (body as { monitors?: unknown })?.monitors;
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 100) {
    return NextResponse.json({ error: "Send between 1 and 100 backlink monitor items per request." }, { status: 400 });
  }

  const normalized = new Map<string, { user_id: string; source_url: string; target_url: string; anchor_text: string; is_active: boolean; recheck_interval_hours: number; next_check_at: string }>();
  for (const entry of entries) {
    const item = entry as { sourceUrl?: unknown; targetUrl?: unknown; anchorText?: unknown };
    if (!validPublicUrl(item?.sourceUrl) || !validPublicUrl(item?.targetUrl)) {
      return NextResponse.json({ error: "Every source and target must be a valid public HTTP or HTTPS URL." }, { status: 400 });
    }
    const sourceUrl = new URL(item.sourceUrl).toString();
    const targetUrl = new URL(item.targetUrl).toString();
    const key = sourceUrl + "|" + targetUrl;
    normalized.set(key, {
      user_id: auth.user.id,
      source_url: sourceUrl,
      target_url: targetUrl,
      anchor_text: typeof item.anchorText === "string" ? item.anchorText.slice(0, 300) : "",
      is_active: true,
      recheck_interval_hours: 24,
      next_check_at: new Date().toISOString()
    });
  }

  const items = Array.from(normalized.values());
  const sources = Array.from(new Set(items.map((item) => item.source_url)));
  const { data: existing, error: lookupError } = await auth.supabase
    .from("backlink_monitors")
    .select("source_url,target_url")
    .eq("user_id", auth.user.id)
    .in("source_url", sources);

  if (lookupError) return NextResponse.json({ error: "Could not check existing monitors." }, { status: 500 });
  const existingKeys = new Set((existing || []).map((item) => item.source_url + "|" + item.target_url));
  const fresh = items.filter((item) => !existingKeys.has(item.source_url + "|" + item.target_url));

  if (!fresh.length) return NextResponse.json({ saved: 0, skipped: items.length, message: "All selected backlinks are already being monitored." });

  const { error: insertError } = await auth.supabase.from("backlink_monitors").insert(fresh);
  if (insertError) return NextResponse.json({ error: "Could not save backlink monitors. Check that the backlink_monitors table and its RLS policies are configured." }, { status: 500 });

  return NextResponse.json({ saved: fresh.length, skipped: items.length - fresh.length, message: "Backlink monitoring enabled with a 24-hour recheck schedule." });
}
