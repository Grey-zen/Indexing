"use client";

import { useEffect, useState } from "react";

export default function CookieConsent() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("indexingo-cookie-consent");
    setShow(saved !== "accepted" && saved !== "rejected");

    const reopen = () => setShow(true);
    window.addEventListener("indexingo-open-privacy-settings", reopen);
    return () => window.removeEventListener("indexingo-open-privacy-settings", reopen);
  }, []);

  function save(value: "accepted" | "rejected") {
    window.localStorage.setItem("indexingo-cookie-consent", value);
    setShow(false);
    window.dispatchEvent(new CustomEvent("indexingo-consent-change", { detail: value }));
  }

  return show ? <aside role="dialog" aria-label="Cookie preferences" aria-live="polite" className="cookie-consent-panel">
    <div><strong>Privacy preferences</strong><p>Essential storage keeps the site working. Optional analytics are only loaded after you accept. Choose whether to allow optional analytics. Read our <a href="/privacy">Privacy Policy</a>.</p></div>
    <div className="cookie-consent-actions">
      <button type="button" onClick={() => save("rejected")}>Reject optional</button>
      <button type="button" onClick={() => save("accepted")}>Accept analytics</button>
    </div>
  </aside> : null;
}
