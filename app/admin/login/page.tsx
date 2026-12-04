"use client";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import "../admin.css";

export default function AdminLoginPage(){
 const router=useRouter();
 const supabase=useMemo(()=>getSupabaseBrowserClient(),[]);
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");
  if(!supabase){setError("Authentication is not configured.");setBusy(false);return;}
  const {data,error:signInError}=await supabase.auth.signInWithPassword({email:email.trim(),password});
  if(signInError||!data.session){setError(signInError?.message||"Unable to sign in.");setBusy(false);return;}
  const response=await fetch("/api/admin/access",{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.isAdmin){await supabase.auth.signOut();setError(result.error||"This account is not authorized for administrator access.");setBusy(false);return;}
  router.replace("/admin");
 }
 return <main className="admin-page"><div className="admin-wrap"><section className="admin-login-panel">
  <Link href="/" className="admin-login-brand"><img src="/indexingo-logo.svg" alt="Indexingo" width="44" height="44"/><span><strong>indexingo</strong><small>ADMINISTRATOR PORTAL</small></span></Link>
  <span className="admin-eyebrow">RESTRICTED ACCESS</span><h1>Administrator <span>sign in</span></h1>
  <p>This secure portal is separate from the regular member login. Only accounts with an active administrator role can continue.</p>
  <form className="admin-login-form" onSubmit={submit}>
   <label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
   <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>
   <button type="submit" disabled={busy}>{busy?"Verifying access…":"Sign in to Admin →"}</button>
  </form>
  {error&&<p className="admin-login-error" role="alert">{error}</p>}
  <Link className="admin-login-back" href="/account">Go to regular user login ↗</Link>
 </section></div></main>;
}
