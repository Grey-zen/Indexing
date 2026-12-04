import type { MetadataRoute } from "next";

const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://indexingo.vercel.app").replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    { path: "", priority: 1, changeFrequency: "weekly" as const },
    { path: "/about", priority: 0.6, changeFrequency: "monthly" as const },
    { path: "/services", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/workspace", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/backlinks", priority: 0.8, changeFrequency: "daily" as const },
    { path: "/indexing-guide", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/integrations", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/faq", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/contact", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/privacy", priority: 0.3, changeFrequency: "yearly" as const },
    { path: "/terms", priority: 0.3, changeFrequency: "yearly" as const },
    { path: "/site-map", priority: 0.5, changeFrequency: "monthly" as const },
  ];
  return pages.map(({ path, priority, changeFrequency }) => ({
    url: base + path,
    changeFrequency,
    priority,
  }));
}
