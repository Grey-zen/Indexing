"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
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
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      const current = data.session?.user;
      if (current) {
        setUser({ id: current.id, email: current.email });
        if (data.session?.access_token) {
          fetch("/api/admin/access", { headers: { Authorization: "Bearer " + data.session.access_token }, cache: "no-store" })
            .then(async (response) => {
              const result = await response.json().catch(() => ({}));
              if (alive) setIsAdmin(Boolean(response.ok && result.isAdmin));
            })
            .catch(() => { if (alive) setIsAdmin(false); });
        }
        if (!email && current.email) setEmail(current.email);
        const { data: row } = await supabase.from("profiles").select("full_name,website,avatar_url").eq("id", current.id).maybeSingle();
        if (alive && row) setProfile({ full_name: row.full_name || "", website: row.website || "", avatar_url: row.avatar_url || "" });
        else if (alive) setProfile({ full_name: String(current.user_metadata?.full_name || ""), website: "", avatar_url: "" });
      }
    };
    void load();
    const { data: listener } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (!alive) return;
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
      if (!session?.user) setProfile({ full_name: "", website: "", avatar_url: "" });
    });
    const params = new URLSearchParams(window.location.search);
    if (params.get("recovery") === "1") setRecovery(true);
    if (params.get("verified") === "1") setNotice("Email verified. You can now sign in.");
    if (params.has("authError")) setError("The sign-in link could not be completed. Please try again.");
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !user) { setIsAdmin(false); return; }
    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      const token = data.session?.access_token;
      if (!token) { if (active) setIsAdmin(false); return; }
      const response = await fetch("/api/admin/access", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (active) setIsAdmin(Boolean(response.ok && result.isAdmin));
    }).catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, [supabase, user?.id]);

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
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent("/account?verified=1") } });
        if (authError) throw authError;
        if (data.user && data.session) {
          await ensureProfile(data.user.id, name.trim());
          setUser({ id: data.user.id, email: data.user.email });
          setNotice("Your account is ready. Welcome to Indexingo!");
        } else {
          setVerificationPending(true);
          setNotice("Check your inbox and confirm your email before signing in. You can request a fresh verification email below.");
          setMode("signin");
        }
      } else if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent("/account?recovery=1") });
        if (resetError) throw resetError;
        setNotice("If an account exists for this email, a password reset link has been sent.");
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
        if (data.user) {
          await ensureProfile(data.user.id, String(data.user.user_metadata?.full_name || ""));
          setUser({ id: data.user.id, email: data.user.email });
          setNotice("You are signed in.");
          setVerificationPending(false);
          const next = new URLSearchParams(window.location.search).get("next");
          if (next && next.startsWith("/") && !next.startsWith("//")) router.replace(next);
          else router.replace("/workspace");
        }
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Something went wrong. Please try again.";
      if (/email not confirmed|email_not_confirmed/i.test(message)) setVerificationPending(true);
      setError(message);
    } finally { setBusy(false); }
  }

  async function signInWithGoogle() {
    if (!supabase) { setError("Account service is not configured."); return; }
    setGoogleBusy(true); setError(""); setNotice("");
    const next = new URLSearchParams(window.location.search).get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/workspace";
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent(safeNext), queryParams: { access_type: "offline", prompt: "select_account" } },
    });
    if (oauthError) { setError(oauthError.message); setGoogleBusy(false); }
  }

  async function resendVerification() {
    if (!supabase || !email.trim()) { setError("Enter your email address first."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent("/account?verified=1") },
    });
    if (resendError) setError(resendError.message);
    else setNotice("A new verification email has been sent. Check your inbox and spam folder.");
    setBusy(false);
  }

  async function uploadAvatar(file?: File) {
    if (!supabase || !user || !file) return;
    if (!file.type.startsWith("image/")) { setError("Please choose an image file."); return; }
    setUploadingAvatar(true); setError(""); setNotice("");
    try {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.src = objectUrl;
      await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("Could not read this image.")); });
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image compression is unavailable in this browser.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      let blob: Blob | null = null;
      for (let quality = 0.86; quality >= 0.3; quality -= 0.08) {
        blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
        if (blob && blob.size <= 50 * 1024) break;
      }
      if (!blob || blob.size > 50 * 1024) throw new Error("This image could not be compressed below 50 KB. Please choose a simpler or smaller image.");
      const path = user.id + "/" + Date.now() + ".webp";
      const { error: uploadError } = await supabase.storage.from("indexingo-avatars").upload(path, blob, { contentType: "image/webp", upsert: true });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("indexingo-avatars").getPublicUrl(path);
      setProfile(current => ({ ...current, avatar_url: data.publicUrl }));
      setNotice("Image compressed to " + Math.ceil(blob!.size / 1024) + " KB. Save profile changes to publish it.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Image upload failed.");
    } finally { setUploadingAvatar(false); }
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

  async function logout() {
    if (!supabase) return;
    setBusy(true);
    const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
    if (signOutError) setError(signOutError.message);
    else { setUser(null); setNotice("You have been signed out."); }
    setBusy(false);
  }

  return (
    <main className="account-page">
      <div className="account-wrap">
        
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
            <div className="profile-heading"><div className="avatar-mark">{profile.avatar_url ? <img src={profile.avatar_url} alt="Profile avatar"/> : (profile.full_name || user.email || "I").slice(0,1).toUpperCase()}</div><div><span className="account-kicker">ACCOUNT ACTIVE</span><h2>Your profile</h2><p>{user.email}</p></div><button className="account-logout" onClick={logout} disabled={busy}>Sign out ↗</button></div>
            <form className="account-form profile-form" onSubmit={saveProfile}>
              <label>Full name<input value={profile.full_name} onChange={e=>setProfile({...profile,full_name:e.target.value})} placeholder="Your name" required maxLength={80}/></label>
              <label>Email address<input value={user.email || ""} readOnly aria-readonly="true"/></label>
              <label>Website<input type="url" value={profile.website || ""} onChange={e=>setProfile({...profile,website:e.target.value})} placeholder="https://yourwebsite.com"/></label>
              <label>Avatar image URL <span className="field-hint">Optional · upload is automatically compressed to under 50 KB</span><input type="url" value={profile.avatar_url || ""} onChange={e=>setProfile({...profile,avatar_url:e.target.value})} placeholder="https://…"/><input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingAvatar} onChange={e=>void uploadAvatar(e.target.files?.[0])}/>{uploadingAvatar && <span className="field-hint">Compressing and uploading image…</span>}</label>
              <button className="account-primary" disabled={saving}>{saving ? "Saving profile…" : "Save profile changes"}</button>
            </form>
            <div className="account-shortcuts"><Link href="/account/profile">Complete profile & privacy settings ↗</Link><Link href="/workspace">Open URL audit workspace ↗</Link><Link href="/account/security">Security & password ↗</Link><Link href="/indexing-guide">Read indexing guide ↗</Link>{isAdmin && <Link href="/admin">Open Admin Dashboard ↗</Link>}</div>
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
              {mode !== "forgot" && <button type="button" className="account-google-button" onClick={signInWithGoogle} disabled={googleBusy || busy}>{googleBusy ? "Connecting to Google…" : "Continue with Google"}</button>}
              {verificationPending && <button type="button" className="back-link" onClick={resendVerification} disabled={busy}>{busy ? "Sending…" : "Resend verification email"}</button>}
              {mode==="forgot" && <button className="back-link" onClick={()=>setMode("signin")}>← Back to sign in</button>}
              <p className="auth-terms">By continuing, you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</p><p className="auth-terms"><Link href="/admin/login">Administrator login ↗</Link></p>
            </div>
          </div>}
          {error && <p className="account-message error" role="alert">{error}</p>}
          {notice && <p className="account-message success" role="status">{notice}</p>}
        </section>
        
      </div>
    </main>
  );
}
