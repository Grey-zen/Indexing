"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import "./admin.css";
type AccessState = "checking" | "allowed" | "denied" | "signed-out" | "error";
export default function AdminPage() {
 const [state,setState]=useState<AccessState>("checking"); const [email,setEmail]=useState(""); const [message,setMessage]=useState("");
 useEffect(()=>{let active=true; const verify=async()=>{const supabase=getSupabaseBrowserClient();if(!supabase){if(active){setState("error");setMessage("Account service is not configured.");}return;}const {data}=await supabase.auth.getSession();const session=data.session;if(!session?.access_token){if(active)setState("signed-out");return;}try{const response=await fetch("/api/admin/access",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});const result=await response.json();if(!response.ok||!result.isAdmin){if(active){setState("denied");setEmail(session.user.email||"");setMessage(result.error||"This account is not authorized.");}return;}if(active){setEmail(session.user.email||"");setState("allowed");}}catch{if(active){setState("error");setMessage("Could not verify administrator access. Refresh and try again.");}}};void verify();return()=>{active=false;};},[]);
 return <main className="admin-page"><div className="admin-wrap"><SiteHeader/><section className="admin-hero"><span className="admin-eyebrow">INDEXINGO · ADMINISTRATION</span><h1>Admin <span>Control Center</span></h1><p>Secure entry point for platform operations and SEO workflows.</p></section><section className="admin-panel">
 {state==="checking"&&<div className="admin-state">Verifying secure administrator session…</div>}
 {state==="signed-out"&&<div className="admin-state"><h2>Administrator sign-in required</h2><p>Sign in with your authorized Indexingo admin account.</p><Link className="account-primary" href="/account?next=%2Fadmin">Go to secure login →</Link></div>}
 {state==="denied"&&<div className="admin-state admin-error"><h2>Access not authorized</h2><p>{message}</p><p>Signed in as: {email}</p><Link href="/account">Switch account ↗</Link></div>}
 {state==="error"&&<div className="admin-state admin-error"><h2>Unable to verify access</h2><p>{message}</p></div>}
 {state==="allowed"&&<><span className="admin-eyebrow">AUTHENTICATED ADMIN</span><h2>Welcome to the control center</h2><p>Signed in as <span className="admin-email">{email}</span></p><div className="admin-grid">
 <Link className="admin-tile" href="/workspace"><b>SEO &amp; Backlink Audits ↗</b><span>Open single and bulk URL audits and export technical reports.</span></Link>
 <Link className="admin-tile" href="/backlinks"><b>Backlink Submissions ↗</b><span>Open the submission studio for user-created backlink content and uploads.</span></Link>
 <Link className="admin-tile" href="/integrations"><b>Integrations ↗</b><span>Review search and analytics integration workflows.</span></Link>
 <Link className="admin-tile" href="/account"><b>Account &amp; Profile ↗</b><span>Review account and profile settings.</span></Link>
 <Link className="admin-tile" href="/site-map"><b>Website Pages ↗</b><span>Inspect the published website directory.</span></Link>
 <Link className="admin-tile" href="/faq"><b>Help &amp; FAQs ↗</b><span>Review product guidance and supported workflows.</span></Link>
 <Link className="admin-tile" href="/contact"><b>Support ↗</b><span>Open the contact page.</span></Link></div>
 <div className="admin-note">User management, billing, saved audit history and platform-wide settings are not enabled yet. They need dedicated database tables, authorization policies and audited server actions. This dashboard does not display fabricated metrics or inactive controls.</div></>}
 </section><SiteFooter/></div></main>;
}
