"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "@/components/theme-provider";

const serviceLinks = [
  { href: "/#workspace", label: "URL Audit", description: "Check technical SEO signals" },
  { href: "/workspace", label: "Bulk URL Audit", description: "Audit and save batches of URLs" },
  { href: "/backlinks", label: "Backlink Directory", description: "Browse approved backlink listings" },
  { href: "/workspace#backlink-monitoring", label: "Backlink Monitoring", description: "Track live backlink status" },
  { href: "/indexnow", label: "IndexNow Submission", description: "Notify supported search engines" },
  { href: "/workspace#gsc-inspection", label: "Google Search Console", description: "Inspect URLs in your property" },
  { href: "/integrations", label: "Integrations", description: "Connect your SEO tools" },
  { href: "/indexing-guide", label: "Indexing Guide", description: "Learn indexing fundamentals" },
  { href: "/faq", label: "FAQ", description: "Answers and product help" },
  { href: "/contact", label: "Contact", description: "Get in touch with the team" },
];

function ServicesLinks({ onNavigate }: { onNavigate?: () => void }) {
  return <div className="services-dropdown-grid">
    {serviceLinks.map((item) => (
      <Link href={item.href} key={item.href} className="services-dropdown-link" onClick={onNavigate}>
        <span className="services-link-icon" aria-hidden="true">↗</span>
        <span><strong>{item.label}</strong><small>{item.description}</small></span>
      </Link>
    ))}
  </div>;
}

export function SiteHeader() {
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const [servicesOpen, setServicesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeServices = pathname !== "/" && serviceLinks.some((item) => item.href.split("#")[0] === pathname);

  useEffect(() => {
    setServicesOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!servicesOpen && !mobileOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setServicesOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [servicesOpen, mobileOpen]);

  return (
    <header className={`site-header glass-panel site-unified-header${mobileOpen ? " mobile-open" : ""}`}>
      <div className="site-header-top">
        <Link className="site-brand" href="/" aria-label="Indexingo home">
          <img src="/indexingo-logo.svg" alt="Indexingo" width="44" height="44" />
          <span><strong>indexingo</strong><small>URL INDEXING &amp; SEO TOOLKIT</small></span>
        </Link>

        <nav className="site-primary-nav" aria-label="Primary navigation">
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>Home</Link>
          <Link href="/about" aria-current={pathname === "/about" ? "page" : undefined}>About</Link>
          <div className={`services-menu${servicesOpen ? " is-open" : ""}`}>
            <button type="button" className={`services-trigger${activeServices ? " is-active" : ""}`}
              aria-expanded={servicesOpen} aria-controls="services-dropdown"
              onClick={() => setServicesOpen((open) => !open)}>
              <svg className="services-bolt" viewBox="0 0 20 20" aria-hidden="true"><path d="M11.8 1.8 4.7 10h4.5l-1 8.2 7.1-9h-4.5l1-7.4Z" /></svg>
              <span>Services</span>
              <svg className="services-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 5.75 4.5 4.5 4.5-4.5" /></svg>
            </button>
            <div id="services-dropdown" className="services-dropdown" hidden={!servicesOpen}>
              <div className="services-dropdown-heading"><span>EXPLORE INDEXINGO</span><small>SEO tools &amp; resources</small></div>
              <ServicesLinks onNavigate={() => setServicesOpen(false)} />
            </div>
          </div>
        </nav>

        <div className="site-header-actions">
          <button className="site-theme-toggle" type="button" onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`} aria-pressed={theme === "dark"}>
            <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span><small>{theme === "light" ? "Dark" : "Light"}</small>
          </button>
          <Link className="site-login-link" href="/account" aria-label="User login" title="User login">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21a8 8 0 0 0-16 0" /><circle cx="12" cy="8" r="4" /></svg><span>Login</span>
          </Link>
          <Link className="header-cta" href="/workspace">Open toolkit <span aria-hidden="true">↗</span></Link>
          <button className={`site-menu-toggle${mobileOpen ? " is-open" : ""}`} type="button"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}><span /><span /><span /></button>
        </div>
      </div>

      {mobileOpen && <nav className="mobile-navigation" aria-label="Mobile navigation">
        <Link href="/" aria-current={pathname === "/" ? "page" : undefined} onClick={() => setMobileOpen(false)}>Home</Link>
        <Link href="/about" aria-current={pathname === "/about" ? "page" : undefined} onClick={() => setMobileOpen(false)}>About</Link>
        <div className="mobile-services">
          <button type="button" className="mobile-services-trigger" aria-expanded={servicesOpen}
            onClick={() => setServicesOpen((open) => !open)}>
            <span>Services</span><svg className={servicesOpen ? "rotated" : ""} viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 5.75 4.5 4.5 4.5-4.5" /></svg>
          </button>
          {servicesOpen && <div className="mobile-services-list"><ServicesLinks onNavigate={() => { setServicesOpen(false); setMobileOpen(false); }} /></div>}
        </div>
      </nav>}
    </header>
  );
}

const greeting = encodeURIComponent("Hello, I found Indexingo and would like to discuss a digital project.");

export function SiteFooter() {
  function openPrivacySettings() {
    window.dispatchEvent(new CustomEvent("indexingo-open-privacy-settings"));
  }

  return (
    <footer className="site-footer site-unified-footer">
      <div className="footer-main">
        <div className="footer-intro">
          <Link className="site-brand footer-logo" href="/"><img src="/indexingo-logo.svg" alt="Indexingo" width="48" height="48" /><span><strong>indexingo</strong><small>URL INDEXING &amp; SEO TOOLKIT</small></span></Link>
          <p>Practical URL audits, indexing guidance and Search Console workflows — designed to make technical SEO easier to understand.</p>
          <strong className="business-name">Rishabh Web &amp; Digital Operations</strong>
        </div>
        <div className="footer-col"><h3>Website &amp; Tools</h3><Link href="/">Home</Link><Link href="/workspace">Bulk URL Audit &amp; GSC</Link><Link href="/backlinks">Backlink Directory</Link><Link href="/indexnow">IndexNow URL Submission</Link><Link href="/integrations">Integrations</Link><Link href="/indexing-guide">Indexing Guide</Link><Link href="/account">My Account / Sign in</Link></div>
        <div className="footer-col"><h3>Pages &amp; Information</h3><Link href="/about">About</Link><Link href="/services">Services</Link><Link href="/faq">Frequently Asked Questions</Link><Link href="/contact">Contact</Link><Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Use</Link><Link href="/admin/login">Administrator login</Link><button type="button" className="footer-privacy-link" onClick={openPrivacySettings}>Privacy settings</button></div>
        <div className="footer-col footer-contact"><h3>Contact &amp; Support</h3><a href="mailto:rishabhgoko@gmail.com">✉ rishabhgoko@gmail.com</a><a href="tel:+917311170851">☎ +91 73111 70851</a><a href="tel:+917311176537">☎ +91 73111 76537</a><a className="whatsapp-link" href={`https://wa.me/917311170851?text=${greeting}`} target="_blank" rel="noreferrer">WhatsApp · 70851 ↗</a></div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} Indexingo. All rights reserved.</span><span>Operated by Rishabh Web &amp; Digital Operations</span><span>Built for clearer search visibility</span></div>
    </footer>
  );
}
