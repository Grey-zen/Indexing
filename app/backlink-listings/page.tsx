import type { Metadata } from "next";
import Link from "next/link";
import "./listings.css";

export const metadata: Metadata = {
  title: "Public Backlink Listings",
  description: "Browse backlink pages reviewed and approved by the Indexingo team.",
  alternates: { canonical: "/backlink-listings" },
};

type Listing = { id: string; source_url: string; target_url: string; anchor_text: string | null; created_at: string };
type SafeListing = Listing & { sourceHost: string; safeSourceUrl: string; safeTargetUrl: string };

function safePublicUrl(value: unknown): { href: string; host: string } | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    return { href: parsed.toString(), host: parsed.hostname };
  } catch {
    return null;
  }
}

async function getListings(): Promise<SafeListing[]> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://indexingo.vercel.app").replace(/\/$/, "");
  try {
    const response = await fetch(base + "/api/public-backlinks", { cache: "no-store" });
    if (!response.ok) return [];
    const data = await response.json();
    const records: Listing[] = Array.isArray(data.listings) ? data.listings : [];
    return records.flatMap((item) => {
      if (!item || typeof item.id !== "string") return [];
      const source = safePublicUrl(item.source_url);
      const target = safePublicUrl(item.target_url);
      if (!source || !target) return [];
      return [{ ...item, sourceHost: source.host, safeSourceUrl: source.href, safeTargetUrl: target.href }];
    });
  } catch {
    return [];
  }
}

export default async function PublicBacklinkListingsPage() {
  const listings = await getListings();
  return <main className="public-listings-page"><div className="public-listings-wrap">
    <header className="public-listings-hero"><span className="listing-eyebrow">INDEXINGO · COMMUNITY DIRECTORY</span><h1>Public Backlink <em>Listings</em></h1>
      <p>Browse backlink source pages submitted by Indexingo members and approved and published after moderation. Approved or published submissions appear in this public directory.</p>
      <Link className="listing-submit" href="/backlink-submit">Submit a backlink for review ↗</Link>
      <div className="listing-count"><strong>{listings.length}</strong><span>Approved public listings</span></div>
    </header>
    <section className="listing-results" aria-label="Approved backlink pages">
      {listings.length ? listings.map((item,index)=><article className="listing-card" key={item.id}>
        <div className="listing-number" aria-hidden="true">{String(index+1).padStart(2,"0")}</div>
        <div className="listing-content"><span className="listing-status">✓ APPROVED</span><h2><a href={item.safeSourceUrl} target="_blank" rel="ugc nofollow noopener noreferrer">{item.sourceHost}</a></h2>
          <p className="listing-url">{item.safeSourceUrl}</p>{item.anchor_text && <p>Anchor text: <strong>{item.anchor_text}</strong></p>}
          <p className="listing-target">Destination: <a href={item.safeTargetUrl} target="_blank" rel="nofollow noopener noreferrer">{item.safeTargetUrl}</a></p>
        </div>
      </article>) : <div className="listing-empty"><h2>No approved listings yet</h2><p>Approved backlink submissions will appear here after administrator review.</p></div>}
    </section>
    <p className="listing-disclaimer">Directory inclusion helps crawlers discover listed pages, but does not guarantee crawling, indexing, ranking, or SEO improvements by any search engine.</p>
  </div></main>;
}
