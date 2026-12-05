"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import "../account.css";

type PublicProfile = {
  full_name: string; username: string; bio: string; website: string;
  avatar_url: string; location: string; is_public: boolean;
  social_links: Record<string, string>;
};
type PrivateDetails = {
  date_of_birth: string; phone: string; address_line: string;
  city: string; state: string; postal_code: string; country: string;
};
const emptyPublic: PublicProfile = {
  full_name: "", username: "", bio: "", website: "", avatar_url: "",
  location: "", is_public: false, social_links: {},
};
const emptyPrivate: PrivateDetails = {
  date_of_birth: "", phone: "", address_line: "", city: "", state: "",
  postal_code: "", country: "",
};
const networks = ["linkedin", "instagram", "facebook", "x", "youtube", "github"] as const;

async function compressProfileImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    let scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 14; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image processing is not available in this browser.");
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const quality = Math.max(0.34, 0.86 - attempt * 0.045);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.size <= 50 * 1024) return blob;
      scale *= 0.82;
    }
    throw new Error("This image could not be compressed below 50 KB. Please choose a simpler image.");
  } finally { bitmap.close(); }
}

function validOptionalUrl(value: string) {
  if (!value.trim()) return true;
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; }
  catch { return false; }
}

export default function AccountProfilePage() {
  const supabase = getSupabaseBrowserClient();
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<PublicProfile>(emptyPublic);
  const [privateDetails, setPrivateDetails] = useState<PrivateDetails>(emptyPrivate);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageNote, setImageNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) { if (active) { setError("Account service is not configured."); setLoading(false); } return; }
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { window.location.href = "/account?next=%2Faccount%2Fprofile"; return; }
      const id = auth.user.id;
      const [publicResult, privateResult] = await Promise.all([
        supabase.from("profiles").select("full_name,username,bio,website,avatar_url,location,is_public,social_links").eq("id", id).maybeSingle(),
        supabase.from("profile_private_details").select("date_of_birth,phone,address_line,city,state,postal_code,country").eq("user_id", id).maybeSingle(),
      ]);
      if (!active) return;
      if (publicResult.error) setError(publicResult.error.message);
      else if (publicResult.data) setProfile({
        full_name: publicResult.data.full_name || "", username: publicResult.data.username || "",
        bio: publicResult.data.bio || "", website: publicResult.data.website || "",
        avatar_url: publicResult.data.avatar_url || "", location: publicResult.data.location || "",
        is_public: Boolean(publicResult.data.is_public), social_links: publicResult.data.social_links || {},
      });
      if (privateResult.error) setError(privateResult.error.message);
      else if (privateResult.data) setPrivateDetails({
        date_of_birth: privateResult.data.date_of_birth || "", phone: privateResult.data.phone || "",
        address_line: privateResult.data.address_line || "", city: privateResult.data.city || "",
        state: privateResult.data.state || "", postal_code: privateResult.data.postal_code || "",
        country: privateResult.data.country || "",
      });
      setUserId(id); setEmail(auth.user.email || ""); setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [supabase]);

  async function uploadAvatar(file?: File) {
    if (!file || !supabase || !userId) return;
    setUploadingImage(true); setError(""); setImageNote("");
    try {
      if (!file.type.startsWith("image/")) throw new Error("Please select an image file.");
      const compressed = await compressProfileImage(file);
      if (compressed.size > 50 * 1024) throw new Error("Compressed image is larger than 50 KB.");
      const path = userId + "/" + crypto.randomUUID() + ".webp";
      const { error: uploadError } = await supabase.storage.from("indexingo-avatars").upload(path, compressed, {
        contentType: "image/webp", cacheControl: "31536000", upsert: false,
      });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("indexingo-avatars").getPublicUrl(path);
      setProfile(current => ({ ...current, avatar_url: data.publicUrl }));
      setImageNote("Image compressed to " + (compressed.size / 1024).toFixed(1) + " KB and uploaded successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Image upload failed.");
    } finally { setUploadingImage(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId) return;
    setSaving(true); setError(""); setMessage("");
    const username = profile.username.trim().toLowerCase();
    if (profile.is_public && !username) { setError("Add a username before making your profile public."); setSaving(false); return; }
    if (username && !/^[a-z0-9_]{3,30}$/.test(username)) {
      setError("Username must be 3–30 characters and use only letters, numbers or underscores."); setSaving(false); return;
    }
    if (profile.bio.length > 1200) { setError("About section must be 1,200 characters or fewer."); setSaving(false); return; }
    if (privateDetails.date_of_birth && privateDetails.date_of_birth > new Date().toISOString().slice(0, 10)) { setError("Date of birth cannot be in the future."); setSaving(false); return; }
    const urls = [profile.website, profile.avatar_url, ...networks.map((key) => profile.social_links[key] || "")];
    if (!urls.every(validOptionalUrl)) { setError("Please use valid http:// or https:// links for website, avatar and social profiles."); setSaving(false); return; }
    const { error: publicError } = await supabase.from("profiles").upsert({
      id: userId, full_name: profile.full_name.trim(), username: username || null,
      bio: profile.bio.trim(), website: profile.website.trim() || null,
      avatar_url: profile.avatar_url.trim() || null, location: profile.location.trim() || null,
      is_public: profile.is_public,
      social_links: Object.fromEntries(Object.entries(profile.social_links).filter(([, value]) => value.trim()).map(([key, value]) => [key, value.trim()])),
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
    if (publicError) { setError(publicError.message); setSaving(false); return; }
    const { error: privateError } = await supabase.from("profile_private_details").upsert({
      user_id: userId, ...privateDetails, date_of_birth: privateDetails.date_of_birth || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (privateError) setError(privateError.message);
    else setMessage("Profile saved. Private personal details are not displayed on your public profile.");
    setSaving(false);
  }

  const updatePublic = (key: keyof PublicProfile, value: string | boolean) =>
    setProfile((current) => ({ ...current, [key]: value }));
  const updatePrivate = (key: keyof PrivateDetails, value: string) =>
    setPrivateDetails((current) => ({ ...current, [key]: value }));

  if (loading) return <main className="account-page"><div className="account-wrap"><section className="account-panel">Loading profile settings…</section></div></main>;

  return <main className="account-page"><div className="account-wrap">
    <section className="account-intro"><span className="account-kicker">INDEXINGO · PROFILE SETTINGS</span><h1>Your profile.<br/><em>Your privacy.</em></h1><p>Choose what appears publicly. Sensitive personal information stays private and is only available to your signed-in account.</p></section>
    <section className="account-panel">
      <div className="profile-heading"><div className="avatar-mark">{(profile.full_name || email || "I").slice(0,1).toUpperCase()}</div><div><span className="account-kicker">SIGNED-IN ACCOUNT</span><h2>Profile details</h2><p>{email}</p></div><Link className="account-logout" href="/account">Back to account</Link></div>
      <form className="account-form profile-form" onSubmit={save}>
        <h2>Public profile details</h2>
        <label>Display name<input maxLength={80} value={profile.full_name} onChange={e=>updatePublic("full_name",e.target.value)} required/></label>
        <label>Username <span className="field-hint">3–30 letters, numbers or underscores</span><input maxLength={30} value={profile.username} onChange={e=>updatePublic("username",e.target.value)} placeholder="your_username"/></label>
        <label>Website<input type="url" value={profile.website} onChange={e=>updatePublic("website",e.target.value)} placeholder="https://example.com"/></label>
        <label>Profile image <span className="field-hint">Upload JPG, PNG or WebP · automatically compressed to 50 KB or less</span><input type="file" accept="image/*" disabled={uploadingImage} onChange={e=>{void uploadAvatar(e.currentTarget.files?.[0]);e.currentTarget.value="";}}/></label>
        {profile.avatar_url && <div className="profile-avatar-preview"><img src={profile.avatar_url} alt="Your uploaded profile" width="88" height="88"/><button type="button" onClick={()=>updatePublic("avatar_url","")}>Remove image</button></div>}
        {uploadingImage && <p className="field-hint">Compressing and uploading image…</p>}
        {imageNote && <p className="field-hint" role="status">{imageNote}</p>}
        <label>Public location<input maxLength={120} value={profile.location} onChange={e=>updatePublic("location",e.target.value)} placeholder="City, Country (optional)"/></label>
        <label>About <span className="field-hint">{profile.bio.length}/1200 characters · concise, useful introduction</span><textarea rows={5} maxLength={1200} value={profile.bio} onChange={e=>updatePublic("bio",e.target.value)} placeholder="Tell visitors what you do and what you work on."/></label>
        <div className="profile-socials"><h2>Social links</h2>{networks.map((network)=><label key={network}>{network[0].toUpperCase()+network.slice(1)}<input type="url" value={profile.social_links[network] || ""} onChange={e=>setProfile(current=>({...current,social_links:{...current.social_links,[network]:e.target.value}}))} placeholder="https://…"/></label>)}</div>
        <div className="profile-privacy">
          <label className="privacy-toggle"><input type="checkbox" checked={profile.is_public} onChange={e=>updatePublic("is_public",e.target.checked)}/><span><strong>Make my profile public</strong><small>Off by default. When enabled, your display name, username, bio, website, location and social links may be visible to anyone.</small></span></label>
        </div>
        <h2>Private personal details</h2>
        <p className="field-hint">These fields are private. They are not included in the public profile, even when public visibility is enabled.</p>
        <label>Date of birth<input type="date" value={privateDetails.date_of_birth} onChange={e=>updatePrivate("date_of_birth",e.target.value)}/></label>
        <label>Phone number<input type="tel" maxLength={25} value={privateDetails.phone} onChange={e=>updatePrivate("phone",e.target.value)} autoComplete="tel"/></label>
        <label>Address<input maxLength={180} value={privateDetails.address_line} onChange={e=>updatePrivate("address_line",e.target.value)} autoComplete="street-address"/></label>
        <label>City<input maxLength={80} value={privateDetails.city} onChange={e=>updatePrivate("city",e.target.value)} autoComplete="address-level2"/></label>
        <label>State / Province<input maxLength={80} value={privateDetails.state} onChange={e=>updatePrivate("state",e.target.value)} autoComplete="address-level1"/></label>
        <label>Postal code<input maxLength={20} value={privateDetails.postal_code} onChange={e=>updatePrivate("postal_code",e.target.value)} autoComplete="postal-code"/></label>
        <label>Country<input maxLength={80} value={privateDetails.country} onChange={e=>updatePrivate("country",e.target.value)} autoComplete="country-name"/></label>
        <button className="account-primary" disabled={saving}>{saving ? "Saving profile…" : "Save all profile details"}</button>
      </form>
      {error && <p className="account-message error" role="alert">{error}</p>}
      {message && <p className="account-message success" role="status">{message}</p>}
    </section>
  </div></main>;
}
