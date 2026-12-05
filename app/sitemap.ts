import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://indexingo.vercel.app").replace(/\/$/, "");
const staticPages = [
  { path: "", priority: 1, changeFrequency: "weekly" as const },
  { path: "/about", priority: 0.6, changeFrequency: "monthly" as const },
  { path: "/services", priority: 0.8, changeFrequency: "monthly" as const },
  { path: "/workspace", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/backlinks", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/backlink-listings", priority: 0.7, changeFrequency: "daily" as const },
  { path: "/indexnow", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/indexing-guide", priority: 0.9, changeFrequency: "monthly" as const },
  { path: "/integrations", priority: 0.7, changeFrequency: "monthly" as const },
  { path: "/faq", priority: 0.7, changeFrequency: "monthly" as const },
  { path: "/contact", priority: 0.8, changeFrequency: "monthly" as const },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" as const },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" as const },
  { path: "/site-map", priority: 0.5, changeFrequency: "monthly" as const },
  { path: "/robots", priority: 0.4, changeFrequency: "monthly" as const },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = staticPages.map(({path,priority,changeFrequency})=>({
    url: base + path, changeFrequency, priority,
  }));
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key) return pages;
  try {
    const supabase=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const [profiles,backlinks]=await Promise.all([
      supabase.from("profiles").select("username,updated_at").eq("is_public",true).not("username","is",null).limit(50000),
      supabase.from("public_backlink_submissions").select("id,created_at,reviewed_at").in("status",["approved","published"]).limit(50000),
    ]);
    if (profiles.error || backlinks.error) throw new Error("Could not load public sitemap records.");
    for(const profile of profiles.data||[]) if(profile.username) pages.push({
      url:base+"/u/"+encodeURIComponent(profile.username),
      lastModified:profile.updated_at?new Date(profile.updated_at):undefined,
      changeFrequency:"monthly",priority:0.5,
    });
    for(const listing of backlinks.data||[]) pages.push({
      url:base+"/backlink-listings/"+listing.id,
      lastModified:listing.reviewed_at?new Date(listing.reviewed_at):new Date(listing.created_at),
      changeFrequency:"monthly",priority:0.4,
    });
  } catch { /* Keep static sitemap available if the public directory is temporarily unavailable. */ }
  return pages;
}
