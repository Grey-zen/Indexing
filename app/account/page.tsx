"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import "./account.css";

type Profile = { full_name: string; website: string | null; avatar_url: string | null };
type Mode = "signin" | "signup" | "forgot";

export default function AccountPage() {
  const router = useRouter();
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [mode, setMode] = useState<Mode>("signin");
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [profile, setProfile] = useState<Profile>({ full_name: "", website: "", avatar_url: "" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      const current = data.session?.user;
      if (current) {
        setUser({ id: current.id, email: current.email });
        if (!email && current.email) setEmail(current.email);
        const { data: row } = await supabase.from("profiles").select("full_name,website,avatar_url").eq("id", current.id).maybeSingle();
        if (alive && row) setProfile({ full_name: row.full_name || "", website: row.website || "", avatar_url: row.avatar_url || "" });
        else if (alive) setProfile({ full_name: String(current.user_metadata?.full_name || ""), website: "", avatar_url: "" });
      }
    };
    void load();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
      if (!session?.user) setProfile({ full_name: "", website: "", avatar_url: "" });
    });
    if (new URLSearchParams(window.location.search).get("recovery") === "1") setRecovery(true);
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  async function ensureProfile(userId: string, fullName: string) {
    if (!supabase) return;
    const { data: existing } = await supabase.from("profiles").select("id,full_name,website,avatar_url").eq("id", userId).maybeSingle();
    if (existing) {
      setProfile({ full_name: existing.full_name || "", website: existing.website || "", avatar_url: existing.avatar_url || "" });
      return;
    }
    const { data, error: profileError } = await supabase.from("profiles").insert({ id: userId, full_name: fullName || "Indexingo user" }).select("full_name,website,avatar_url").single();
    if (profileError) throw profileError;
    setProfile({ full_name: data.full_name || "", website: data.website || "", avatar_url: data.avatar_url || "" });
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setError("Account service is not configured. Please contact the site administrator."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } });
        if (authError) throw authError;
        if (data.user && data.session) {
          await ensureProfile(data.user.id, name.trim());
          setUser({ id: data.user.id, email: data.user.email });
          setNotice("Your account is ready. Welcome to Indexingo!");
        } else {
          setNotice("Check your inbox to confirm your email. You can sign in after confirmation.");
          setMode("signin");
        }
      } else if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/account?recovery=1" });
        if (resetError) throw resetError;
        setNotice("If an account exists for this email, a password reset link has been sent.");
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
        if (data.user) {
          await ensureProfile(data.user.id, String(data.user.user_metadata?.full_name || ""));
          setUser({ id: data.user.id, email: data.user.email });
          setNotice("You are signed in.");
          if (new URLSearchParams(window.location.search).get("next") === "/admin") router.push("/admin");
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user) return;
    setSaving(true); setError(""); setNotice("");
    const { error: saveError } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: profile.full_name.trim() || "Indexingo user",
      website: profile.website?.trim() || null,
      avatar_url: profile.avatar_url?.trim() || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
    if (saveError) setError(saveError.message);
    else setNotice("Your profile has been updated.");
    setSaving(false);
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) setError(updateError.message);
    else { setRecovery(false); setNewPassword(""); setNotice("Your password has been updated."); }
    setBusy(false);
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user) return;
    if (deleteConfirmation !== "DELETE") { setError("Type DELETE exactly to confirm account deletion."); return; }
    setDeleting(true); setError(""); setNotice("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (sessionError || !token) throw new Error("Your session has expired. Sign in again before deleting your account.");
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ password: deletePassword, confirmation: deleteConfirmation }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Account deletion failed.");
      await supabase.auth.signOut();
      setUser(null);
      setProfile({ full_name: "", website: "", avatar_url: "" });
      setDeleteOpen(false);
      setNotice("Your account has been permanently deleted.");
      router.replace("/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Account deletion failed. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  async function logout() {
    if (!supabase) return;
    setBusy(true);
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else { setUser(null); setNotice("You have been signed out."); }
    setBusy(false);
  }

  return (
    <main className="account-page">
      <div className="account-wrap">
        <SiteHeader />
        <section className="account-intro">
          <span className="account-kicker">YOUR INDEXINGO SPACE</span>
          <h1>One account.<br/><em>Your SEO workspace.</em></h1>
          <p>Keep your profile, saved preferences and connected search tools together in one secure place.</p>
        </section>
        <section className="account-panel">
          {!supabase ? <div className="account-empty"><h2>Account setup required</h2><p>Supabase public URL and publishable key are not available in this deployment.</p></div> :
          recovery ? <form className="account-form" onSubmit={updatePassword}>
            <span className="account-kicker">SECURITY</span><h2>Choose a new password</h2>
            <label>New password<input type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required/></label>
            <button className="account-primary" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
          </form> :
          user ? <div className="profile-view">
            <div className="profile-heading"><div className="avatar-mark">{(profile.full_name || user.email || "I").slice(0,1).toUpperCase()}</div><div><span className="account-kicker">ACCOUNT ACTIVE</span><h2>Your profile</h2><p>{user.email}</p></div><button className="account-logout" onClick={logout} disabled={busy}>Sign out ↗</button></div>
            <form className="account-form profile-form" onSubmit={saveProfile}>
              <label>Full name<input value={profile.full_name} onChange={e=>setProfile({...profile,full_name:e.target.value})} placeholder="Your name" required maxLength={80}/></label>
              <label>Email address<input value={user.email || ""} readOnly aria-readonly="true"/></label>
              <label>Website<input type="url" value={profile.website || ""} onChange={e=>setProfile({...profile,website:e.target.value})} placeholder="https://yourwebsite.com"/></label>
              <label>Avatar image URL <span className="field-hint">Optional · use a public image URL</span><input type="url" value={profile.avatar_url || ""} onChange={e=>setProfile({...profile,avatar_url:e.target.value})} placeholder="https://…"/></label>
              <button className="account-primary" disabled={saving}>{saving ? "Saving profile…" : "Save profile changes"}</button>
            </form>
            <div className="account-shortcuts"><Link href="/workspace">Open URL audit workspace ↗</Link><Link href="/indexing-guide">Read indexing guide ↗</Link></div>
            <section className="account-danger-zone" aria-labelledby="delete-account-title">
              <div><span className="danger-kicker">ACCOUNT CONTROL</span><h3 id="delete-account-title">Delete your account</h3><p>Permanently remove your Indexingo login and profile. This action cannot be undone.</p></div>
              {!deleteOpen ? <button type="button" className="account-delete-trigger" onClick={()=>{setDeleteOpen(true);setError("");setNotice("");}}>Delete account</button> :
              <form className="account-delete-form" onSubmit={deleteAccount}>
                <p><strong>Important:</strong> You will be signed out and will not be able to restore this account. Some financial or legally required records may need to be retained where applicable.</p>
                <label>Current password<input type="password" value={deletePassword} onChange={e=>setDeletePassword(e.target.value)} autoComplete="current-password" required/></label>
                <label>Type DELETE to confirm<input value={deleteConfirmation} onChange={e=>setDeleteConfirmation(e.target.value)} autoComplete="off" required/></label>
                <div className="delete-actions"><button type="button" className="delete-cancel" disabled={deleting} onClick={()=>{setDeleteOpen(false);setDeletePassword("");setDeleteConfirmation("");}}>Cancel</button><button type="submit" className="account-delete-trigger" disabled={deleting||deleteConfirmation!=="DELETE"}>{deleting?"Deleting account…":"Permanently delete"}</button></div>
              </form>}
            </section>
          </div> :
          <div className="auth-layout">
            <div className="auth-aside"><span className="account-kicker">MEMBER ACCESS</span><h2>Make better SEO decisions with a workspace that remembers you.</h2><ul><li>Personal profile and account settings</li><li>Google Search Console workflow access</li><li>One place for your SEO tools</li></ul><div className="auth-note">Your account details are protected by Supabase authentication and row-level database access rules.</div></div>
            <div className="auth-box">
              <div className="auth-tabs"><button className={mode==="signin"?"active":""} onClick={()=>{setMode("signin");setError("");setNotice("");}}>Sign in</button><button className={mode==="signup"?"active":""} onClick={()=>{setMode("signup");setError("");setNotice("");}}>Create account</button></div>
              <form className="account-form" onSubmit={submitAuth}>
                <h2>{mode==="signup"?"Create your account":mode==="forgot"?"Reset your password":"Welcome back"}</h2>
                {mode==="signup" && <label>Full name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" maxLength={80} required/></label>}
                <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label>
                {mode!=="forgot" && <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} autoComplete={mode==="signup"?"new-password":"current-password"} required/></label>}
                {mode==="signin" && <button type="button" className="forgot-link" onClick={()=>{setMode("forgot");setError("");setNotice("");}}>Forgot password?</button>}
                <button className="account-primary" disabled={busy}>{busy ? "Please wait…" : mode==="signup"?"Create account":mode==="forgot"?"Send reset link":"Sign in securely"}</button>
              </form>
              {mode==="forgot" && <button className="back-link" onClick={()=>setMode("signin")}>← Back to sign in</button>}
              <p className="auth-terms">By continuing, you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>
            </div>
          </div>}
          {error && <p className="account-message error" role="alert">{error}</p>}
          {notice && <p className="account-message success" role="status">{notice}</p>}
        </section>
        <SiteFooter />
      </div>
    </main>
  );
}
