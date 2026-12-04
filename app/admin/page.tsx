"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import "./admin.css";

type View="submissions"|"bin"|"users"|"audits"|"settings"|"billing"|"logs";
type Submission={id:string;user_id:string;source_url:string;target_url:string;anchor_text:string;category:string;description:string;moderation_status:string;publication_status:string;rejection_reason:string|null;submitted_at:string;deleted_at:string|null};
type UserRow={user_id:string;email:string;created_at:string;last_sign_in_at:string|null;full_name:string|null;role:string;is_active:boolean};
type AuditRow={id:string;user_id:string;audit_type:string;status:string;total_urls:number;completed_urls:number;created_at:string};
type Setting={key:string;value:unknown;updated_at:string};
type LogRow={id:number;action:string;entity_type:string;entity_id:string|null;actor_id:string|null;created_at:string;details:unknown};
const views:{id:View;label:string}[]=[{id:"submissions",label:"Submissions"},{id:"bin",label:"Recycle Bin"},{id:"users",label:"Users"},{id:"audits",label:"Audit History"},{id:"settings",label:"Platform Settings"},{id:"billing",label:"Billing"},{id:"logs",label:"Activity Logs"}];

export default function AdminPage(){
 const router=useRouter();
 const [view,setView]=useState<View>("submissions");
 const [token,setToken]=useState("");
 const [role,setRole]=useState("");
 const [email,setEmail]=useState("");
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [submissions,setSubmissions]=useState<Submission[]>([]);
 const [users,setUsers]=useState<UserRow[]>([]);
 const [audits,setAudits]=useState<AuditRow[]>([]);
 const [settings,setSettings]=useState<Setting[]>([]);
 const [logs,setLogs]=useState<LogRow[]>([]);
 const [billing,setBilling]=useState<{id:string;user_id:string;plan_code:string;status:string;created_at:string}[]>([]);
 const [settingKey,setSettingKey]=useState("");
 const [settingValue,setSettingValue]=useState("{\n  \n}");

 const request=useCallback(async(path:string,init:RequestInit={})=>{
  const response=await fetch(path,{...init,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token,...init.headers},cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"Request failed");
  return data;
 },[token]);

 const load=useCallback(async(selected:View,authToken=token)=>{
  if(!authToken)return;
  setLoading(true);setError("");
  try{
   const endpoint=selected==="submissions"?"/api/admin/submissions?view=queue":selected==="bin"?"/api/admin/submissions?view=bin":selected==="users"?"/api/admin/users":selected==="audits"?"/api/admin/audits":selected==="settings"?"/api/admin/settings":selected==="billing"?"/api/admin/billing":"/api/admin/logs";
   const response=await fetch(endpoint,{headers:{Authorization:"Bearer "+authToken},cache:"no-store"});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to load this section.");
   if(selected==="submissions"||selected==="bin")setSubmissions(data.submissions||[]);
   if(selected==="users")setUsers(data.users||[]);
   if(selected==="audits")setAudits(data.audits||[]);
   if(selected==="settings")setSettings(data.settings||[]);
   if(selected==="billing")setBilling(data.subscriptions||[]);
   if(selected==="logs")setLogs(data.logs||[]);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load admin data.");}
  finally{setLoading(false);}
 },[token]);

 useEffect(()=>{
  let active=true;
  const init=async()=>{
   const supabase=getSupabaseBrowserClient();
   if(!supabase){router.replace("/admin/login");return;}
   const {data}=await supabase.auth.getSession();
   const session=data.session;
   if(!session){router.replace("/admin/login");return;}
   const response=await fetch("/api/admin/access",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
   const result=await response.json().catch(()=>({}));
   if(!response.ok||!result.isAdmin){await supabase.auth.signOut();if(active)router.replace("/admin/login");return;}
   if(active){setToken(session.access_token);setRole(result.role||"admin");setEmail(result.email||session.user.email||"");}
  };
  void init();return()=>{active=false;};
 },[router]);

 useEffect(()=>{if(token)void load(view,token);},[token,view,load]);

 async function action(row:Submission,actionName:string){
  if(actionName==="permanent_delete"){const confirm=window.prompt("Type PERMANENTLY DELETE to permanently remove this backlink record.");if(confirm!=="PERMANENTLY DELETE")return;}
  const note=actionName==="reject"?(window.prompt("Optional rejection reason:")||""):null;
  let changes:Record<string,string>|undefined;
  if(actionName==="edit"){
   const source_url=window.prompt("Source page URL:",row.source_url);if(source_url===null)return;
   const target_url=window.prompt("Destination URL:",row.target_url);if(target_url===null)return;
   const anchor_text=window.prompt("Anchor text:",row.anchor_text||"");if(anchor_text===null)return;
   const category=window.prompt("Category:",row.category||"general");if(category===null)return;
   const description=window.prompt("Description:",row.description||"");if(description===null)return;
   changes={source_url,target_url,anchor_text,category,description};
  }
  setBusy(true);setError("");setNotice("");
  try{await request("/api/admin/submissions",{method:"PATCH",body:JSON.stringify({id:row.id,action:actionName,note,changes,confirm:actionName==="permanent_delete"?"PERMANENTLY DELETE":undefined})});setNotice("Backlink submission updated successfully.");await load(view);}
  catch(e){setError(e instanceof Error?e.message:"Action failed.");}finally{setBusy(false);}
 }
 async function updateRole(user:UserRow,nextRole:string){
  setBusy(true);setError("");setNotice("");
  try{await request("/api/admin/users",{method:"PATCH",body:JSON.stringify({user_id:user.user_id,role:nextRole,is_active:true})});setNotice("User role updated.");await load("users");}
  catch(e){setError(e instanceof Error?e.message:"Unable to update role.");}finally{setBusy(false);}
 }
 async function saveSetting(){
  let value:unknown;try{value=JSON.parse(settingValue);}catch{setError("Setting value must be valid JSON.");return;}
  setBusy(true);setError("");setNotice("");
  try{await request("/api/admin/settings",{method:"PUT",body:JSON.stringify({key:settingKey.trim(),value})});setNotice("Platform setting saved and logged.");setSettingKey("");setSettingValue("{\n  \n}");await load("settings");}
  catch(e){setError(e instanceof Error?e.message:"Unable to save setting.");}finally{setBusy(false);}
 }
 async function signOut(){const supabase=getSupabaseBrowserClient();if(supabase)await supabase.auth.signOut();router.replace("/admin/login");}

 return <main className="admin-page"><div className="admin-wrap"><SiteHeader/>
  <section className="admin-hero"><span className="admin-eyebrow">INDEXINGO · SECURE CONTROL CENTER</span><h1>Admin <span>Dashboard</span></h1><p>Manage submissions, member access, saved audit history and platform configuration.</p><div className="admin-session"><span>Signed in: <strong>{email}</strong></span><span className="admin-role">{role}</span><button onClick={signOut}>Sign out ↗</button></div></section>
  <section className="admin-panel admin-console">
   <nav className="admin-tabs" aria-label="Admin sections">{views.map(item=><button key={item.id} className={view===item.id?"active":""} onClick={()=>setView(item.id)}>{item.label}</button>)}</nav>
   {error&&<p className="admin-alert admin-alert-error" role="alert">{error}</p>}{notice&&<p className="admin-alert admin-alert-success" role="status">{notice}</p>}
   {loading?<div className="admin-state">Loading secure admin data…</div>:<>
    {(view==="submissions"||view==="bin")&&<div className="admin-section"><div className="admin-section-heading"><div><span className="admin-eyebrow">{view==="bin"?"DELETED RECORDS":"MODERATION QUEUE"}</span><h2>{view==="bin"?"Recycle Bin":"Backlink submissions"}</h2><p>{view==="bin"?"Restore a listing or permanently delete it.":"Review user-submitted links before they can appear in the public directory."}</p></div><button onClick={()=>load(view)} className="admin-refresh">↻ Refresh</button></div>
     {submissions.length===0?<div className="admin-empty"><strong>No records in this view</strong><p>New user submissions will appear here for moderation.</p></div>:<div className="admin-submission-list">{submissions.map(row=><article className="admin-submission" key={row.id}><div className="admin-submission-heading"><span className="admin-status">{row.moderation_status}</span><span className="admin-status">{row.publication_status}</span><small>{new Date(row.submitted_at).toLocaleString()}</small></div><h3>{row.anchor_text||"Backlink listing"}</h3><dl><div><dt>Source URL</dt><dd><a href={row.source_url} target="_blank" rel="noopener noreferrer">{row.source_url}</a></dd></div><div><dt>Target URL</dt><dd><a href={row.target_url} target="_blank" rel="noopener noreferrer">{row.target_url}</a></dd></div><div><dt>Submitted by</dt><dd>{row.user_id}</dd></div></dl>{row.description&&<p>{row.description}</p>}{row.rejection_reason&&<p className="admin-rejection">{row.rejection_reason}</p>}
      <div className="admin-row-actions">{view==="bin"?<><button onClick={()=>action(row,"restore")} disabled={busy}>Restore</button><button className="danger" onClick={()=>action(row,"permanent_delete")} disabled={busy}>Permanent delete</button></>:<>{row.moderation_status==="pending"&&<><button onClick={()=>action(row,"approve")} disabled={busy}>Approve</button><button className="danger" onClick={()=>action(row,"reject")} disabled={busy}>Reject</button></>}{row.moderation_status==="approved"&&<>{row.publication_status==="published"?<button onClick={()=>action(row,"unpublish")} disabled={busy}>Unpublish</button>:<button onClick={()=>action(row,"publish")} disabled={busy}>Publish</button>}</>}<button className="muted" onClick={()=>action(row,"edit")} disabled={busy}>Edit</button><button className="muted" onClick={()=>action(row,"move_to_bin")} disabled={busy}>Move to Bin</button></>}</div>
     </article>)}</div>}
    </div>}
    {view==="users"&&<div className="admin-section"><div className="admin-section-heading"><div><span className="admin-eyebrow">MEMBER ACCESS</span><h2>User management</h2><p>Review registered accounts and manage administrator roles. Role changes are audit-logged.</p></div><button onClick={()=>load("users")} className="admin-refresh">↻ Refresh</button></div>{users.length===0?<div className="admin-empty">No registered users found.</div>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Member</th><th>Joined</th><th>Last sign-in</th><th>Role</th></tr></thead><tbody>{users.map(user=><tr key={user.user_id}><td><strong>{user.full_name||"Indexingo user"}</strong><small>{user.email}</small></td><td>{new Date(user.created_at).toLocaleDateString()}</td><td>{user.last_sign_in_at?new Date(user.last_sign_in_at).toLocaleDateString():"—"}</td><td>{role==="owner"?<select value={user.role} onChange={e=>updateRole(user,e.target.value)} disabled={busy}><option value="user">User</option><option value="support">Support</option><option value="moderator">Moderator</option><option value="admin">Admin</option><option value="owner">Owner</option></select>:<span>{user.role}</span>}</td></tr>)}</tbody></table></div>}</div>}
    {view==="audits"&&<div className="admin-section"><div className="admin-section-heading"><div><span className="admin-eyebrow">SAVED WORKSPACE RECORDS</span><h2>Audit history</h2><p>Saved audit runs from the existing Indexingo database.</p></div><button onClick={()=>load("audits")} className="admin-refresh">↻ Refresh</button></div>{audits.length===0?<div className="admin-empty">No saved audit runs yet. Audit history is connected to the existing audit tables.</div>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Type</th><th>Status</th><th>URLs</th><th>Owner</th><th>Created</th></tr></thead><tbody>{audits.map(a=><tr key={a.id}><td>{a.audit_type}</td><td>{a.status}</td><td>{a.completed_urls}/{a.total_urls}</td><td>{a.user_id}</td><td>{new Date(a.created_at).toLocaleString()}</td></tr>)}</tbody></table></div>}</div>}
    {view==="settings"&&<div className="admin-section"><div className="admin-section-heading"><div><span className="admin-eyebrow">PLATFORM CONFIGURATION</span><h2>Platform settings</h2><p>Values are stored in the existing site_settings table. Each change is logged.</p></div><button onClick={()=>load("settings")} className="admin-refresh">↻ Refresh</button></div><div className="admin-setting-editor"><label>Setting key<input value={settingKey} onChange={e=>setSettingKey(e.target.value)} placeholder="example: directory.default_category"/></label><label>JSON value<textarea rows={5} value={settingValue} onChange={e=>setSettingValue(e.target.value)}/></label><button onClick={saveSetting} disabled={busy||role==="support"||role==="moderator"}>Save setting</button></div>{settings.map(s=><article className="admin-setting-row" key={s.key}><strong>{s.key}</strong><pre>{JSON.stringify(s.value,null,2)}</pre><small>Updated {new Date(s.updated_at).toLocaleString()}</small></article>)}</div>}
    {view==="billing"&&<div className="admin-section"><div className="admin-section-heading"><div><span className="admin-eyebrow">SUBSCRIPTIONS &amp; PAYMENTS</span><h2>Billing records</h2><p>Subscription data structure is ready; payment processing is not activated.</p></div><button onClick={()=>load("billing")} className="admin-refresh">↻ Refresh</button></div><div className="admin-info-note">No payment provider or webhook has been connected. No payments are being collected. Configure a provider and secure webhook verification before activating plans or billing actions.</div>{billing.length===0?<div className="admin-empty">No billing subscriptions recorded.</div>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Plan</th><th>Status</th><th>Account</th><th>Created</th></tr></thead><tbody>{billing.map(b=><tr key={b.id}><td>{b.plan_code}</td><td>{b.status}</td><td>{b.user_id}</td><td>{new Date(b.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</div>}
    {view==="logs"&&<div className="admin-section"><div className="admin-section-heading"><div><span className="admin-eyebrow">SECURITY &amp; ACCOUNTABILITY</span><h2>Activity logs</h2><p>Administrative actions and moderation events.</p></div><button onClick={()=>load("logs")} className="admin-refresh">↻ Refresh</button></div>{logs.length===0?<div className="admin-empty">No administrative actions have been logged yet.</div>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Action</th><th>Entity</th><th>Actor</th><th>Date</th></tr></thead><tbody>{logs.map(l=><tr key={l.id}><td>{l.action}</td><td>{l.entity_type} · {l.entity_id||"—"}</td><td>{l.actor_id||"System"}</td><td>{new Date(l.created_at).toLocaleString()}</td></tr>)}</tbody></table></div>}</div>}
   </>}
  </section><SiteFooter/></div></main>;
}
