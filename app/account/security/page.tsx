"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import "../account.css";

export default function AccountSecurityPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage("");
    if (password.length < 10) { setError("Use at least 10 characters for your new password."); return; }
    if (password !== confirm) { setError("The passwords do not match."); return; }
    const client = getSupabaseBrowserClient();
    if (!client) { setError("Account service is not configured."); return; }
    setBusy(true);
    const { error: updateError } = await client.auth.updateUser({ password });
    if (updateError) setError(updateError.message);
    else { setPassword(""); setConfirm(""); setMessage("Your password has been updated."); }
    setBusy(false);
  }

  async function signOutEverywhere() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    setBusy(true);
    const { error: signOutError } = await client.auth.signOut({ scope: "global" });
    setBusy(false);
    if (signOutError) { setError(signOutError.message); return; }
    router.replace("/account");
    router.refresh();
  }

  return <main className="account-page"><div className="account-wrap">
    <section className="account-intro"><span className="account-kicker">ACCOUNT SECURITY</span><h1>Protect your <em>account.</em></h1><p>Update your password and manage active sign-in sessions.</p></section>
    <section className="account-panel"><form className="account-form" onSubmit={updatePassword}>
      <h2>Change password</h2>
      <label>New password<input type="password" autoComplete="new-password" minLength={10} value={password} onChange={e=>setPassword(e.target.value)} required/></label>
      <label>Confirm new password<input type="password" autoComplete="new-password" minLength={10} value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
      <button className="account-primary" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
    </form>
    {message && <p className="account-message success" role="status">{message}</p>}
    {error && <p className="account-message error" role="alert">{error}</p>}
    <div className="account-shortcuts"><button type="button" onClick={signOutEverywhere} disabled={busy}>Sign out of all sessions</button><Link href="/account">Back to profile ↗</Link></div>
    </section>
  </div></main>;
}
