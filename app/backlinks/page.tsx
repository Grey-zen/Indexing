"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import "./backlinks.css";

type Kind = { id: string; label: string; group: string; hint: string; file?: "pdf"|"image"|"ppt"; editor?: boolean; fields: string[]; maxWords: number };
const KINDS: Kind[] = [
 {id:"profile",label:"Profile Creation",group:"Profiles & listings",hint:"Create a profile on a platform that accepts genuine member profiles.",fields:["title","destination","source","anchor","description"],maxWords:120},
 {id:"business-listing",label:"Business Listing",group:"Profiles & listings",hint:"Add accurate business information to a relevant directory.",fields:["title","destination","source","category","description"],maxWords:180},
 {id:"directory",label:"Directory Submission",group:"Profiles & listings",hint:"Submit a concise, accurate website or organisation listing.",fields:["title","destination","source","category","description"],maxWords:180},
 {id:"article",label:"Article Submission",group:"Editorial publishing",hint:"Write original, useful editorial content for the destination platform.",fields:["title","destination","source","anchor","category","editor"],editor:true,maxWords:900},
 {id:"blog-post",label:"Blog Post",group:"Editorial publishing",hint:"Create a helpful post with relevant contextual links.",fields:["title","destination","source","anchor","category","editor"],editor:true,maxWords:900},
 {id:"guest-post",label:"Guest Post",group:"Editorial publishing",hint:"Prepare an original guest article for a publisher that accepts contributions.",fields:["title","destination","source","anchor","category","editor"],editor:true,maxWords:900},
 {id:"comment",label:"Blog Comment",group:"Community",hint:"Write a relevant, substantive comment. Do not post promotional or irrelevant comments.",fields:["title","destination","source","anchor","description"],maxWords:100},
 {id:"faq",label:"FAQ Submission",group:"Community",hint:"Provide a useful question and answer for a relevant FAQ resource.",fields:["title","destination","source","anchor","description"],maxWords:250},
 {id:"social-bookmarking",label:"Social Bookmarking",group:"Community",hint:"Share a useful page with a natural summary on an appropriate bookmarking service.",fields:["title","destination","source","anchor","description"],maxWords:150},
 {id:"classified",label:"Classified Submission",group:"Community",hint:"Create a truthful, non-misleading classified listing.",fields:["title","destination","source","category","description"],maxWords:180},
 {id:"pdf",label:"PDF Submission",group:"File publishing",hint:"Upload a small PDF. Keep it useful, accessible and free of unnecessary personal data.",fields:["title","destination","source","anchor","description","pdf"],file:"pdf",maxWords:160},
 {id:"image",label:"Image Submission",group:"File publishing",hint:"Upload an optimised image and provide descriptive alt text.",fields:["title","destination","source","anchor","description","image"],file:"image",maxWords:100},
 {id:"ppt",label:"Presentation Submission",group:"File publishing",hint:"Upload a concise PowerPoint presentation.",fields:["title","destination","source","description","ppt"],file:"ppt",maxWords:180},
 {id:"html",label:"HTML / Code Submission",group:"Developer content",hint:"Add a small HTML fragment. Scripts and unsafe markup are removed from the preview.",fields:["title","destination","source","anchor","description","editor"],editor:true,maxWords:500},
 {id:"web2",label:"Web 2.0 Publishing",group:"Editorial publishing",hint:"Create original content on a platform where you have publishing permission.",fields:["title","destination","source","anchor","category","editor"],editor:true,maxWords:900},
];
const MAX_FILE = 200 * 1024;
const MAX_IMAGE = 100 * 1024;
const CONSENT_VERSION = "2026-12-07-v1";
const WORD_REGEX = /\b[\p{L}\p{N}’'-]+\b/gu;

function wordCount(value: string) { return (value.replace(/<[^>]*>/g," ").match(WORD_REGEX) || []).length; }
function cleanHtml(value: string) {
 if (typeof window === "undefined") return value.replace(/<script[\s\S]*?<\/script>/gi,"");
 const doc = new DOMParser().parseFromString(value, "text/html");
 doc.querySelectorAll("script,style,iframe,object,embed,form,input,button,link,meta,base").forEach(n=>n.remove());
 doc.querySelectorAll("*").forEach(el=>{
   [...el.attributes].forEach(a=>{
     if (/^on/i.test(a.name) || a.name === "srcdoc") el.removeAttribute(a.name);
     if (["href","src"].includes(a.name) && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
     if (a.name === "style" && /(expression\s*\(|url\s*\(\s*['"]?\s*javascript:)/i.test(a.value)) el.removeAttribute(a.name);
   });
 });
 return doc.body.innerHTML;
}
function safeUrl(value: string) { try { const u = new URL(value); return ["http:","https:"].includes(u.protocol) ? u.toString() : ""; } catch { return ""; } }

export default function BacklinkStudio() {
 const [kindId,setKindId]=useState("article");
 const [title,setTitle]=useState("");
 const [destination,setDestination]=useState("");
 const [source,setSource]=useState("");
 const [anchor,setAnchor]=useState("");
 const [category,setCategory]=useState("");
 const [description,setDescription]=useState("");
 const [content,setContent]=useState("");
 const [css,setCss]=useState("");
 const [cssMode,setCssMode]=useState(false);
 const [question,setQuestion]=useState("");
 const [altText,setAltText]=useState("");
 const [htmlMode,setHtmlMode]=useState(false);
 const [preview,setPreview]=useState(false);
 const [file,setFile]=useState<File|null>(null);
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const fileRef=useRef<HTMLInputElement>(null);
 const editorRef=useRef<HTMLDivElement>(null);
 const kind={...KINDS.find(k=>k.id===kindId)!,editor:true};
 const words=wordCount(content || description);
 const contentPreview=useMemo(()=>cleanHtml(content),[content]);
 const groups=Array.from(new Set(KINDS.map(k=>k.group)));
 function insertFormat(command:string,value?:string){ editorRef.current?.focus(); document.execCommand(command,false,value); setContent(editorRef.current?.innerHTML||""); }
 function chooseKind(id:string){setKindId(id);setFile(null);setMessage("");setError("");setPreview(false);}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setError("");setMessage("");
  if(!title.trim()||title.trim().length<3){setError("Please enter a title with at least 3 characters.");return;}
  const target=safeUrl(destination.trim());if(!target){setError("Enter a valid http or https destination URL.");return;}
  if(source.trim()&&!safeUrl(source.trim())){setError("The source page URL must begin with http:// or https://.");return;}
  if(!content.replace(/<[^>]*>/g," ").trim() && !description.trim()){setError("Please add useful content before submitting.");return;}
  if(words>kind.maxWords){setError("Please reduce your content to "+kind.maxWords+" words.");return;}
  if(kind.file&&!file){setError("Upload the required file for this submission type.");return;}
  if(file){
    const mimeOk=kind.file==="pdf"?file.type==="application/pdf":kind.file==="image"?["image/jpeg","image/png","image/webp"].includes(file.type):["application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation"].includes(file.type);
    if(!mimeOk){setError("This file format is not allowed for the selected submission type.");return;}
    if(file.size>(kind.file==="image"?MAX_IMAGE:MAX_FILE)){setError(kind.file==="image"?"Image exceeds 100 KB. Please compress it.":"Document exceeds 200 KB. Please compress it.");return;}
  }
  if(kind.id==="faq"&&!question.trim()){setError("Please enter the FAQ question.");return;}
  if(kind.id==="image"&&!altText.trim()){setError("Please enter descriptive image alt text.");return;}
  if(css.length>10000 || /@import|url\\s*\\(|expression\\s*\\(|javascript\\s*:/i.test(css)){setError("Remove external CSS imports, url() and unsafe CSS rules.");return;}
  if(!consent){setError("Please confirm the privacy notice and submission consent.");return;}
  const supabase=getSupabaseBrowserClient(); if(!supabase){setError("Account service is unavailable. Please try again later.");return;}
  setBusy(true);
  try{
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError||!user){setError("Please sign in to submit a backlink.");return;}
    let storagePath:string|null=null;
    if(file){
      const ext=file.name.split(".").pop()?.toLowerCase()||"bin";
      storagePath=user.id+"/"+crypto.randomUUID()+"."+ext;
      const {error:uploadError}=await supabase.storage.from("backlink-submissions").upload(storagePath,file,{contentType:file.type,upsert:false});
      if(uploadError)throw new Error(uploadError.message);
    }
    const {error:insertError}=await supabase.from("backlink_submissions").insert({
      user_id:user.id,submission_type:kind.id,title:title.trim(),destination_url:target,
      source_page_url:source.trim()?safeUrl(source.trim()):null,anchor_text:anchor.trim()||null,
      description:description.trim()||null,content_html:cleanHtml(content).slice(0,50000)||null,
      content_css:css.slice(0,10000)||null,
      submission_data:{question:question.trim().slice(0,300)||null,alt_text:altText.trim().slice(0,250)||null},
      content_text:content.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,20000)||null,
      category:category.trim()||null,storage_path:storagePath,storage_mime:file?.type||null,storage_size_bytes:file?.size||null,
      consent_version:CONSENT_VERSION,status:"pending"
    });
    if(insertError)throw new Error(insertError.message);
    setMessage("Submission received. It is pending admin review; it will not be published until approved.");
    setTitle("");setDestination("");setSource("");setAnchor("");setCategory("");setDescription("");setContent("");setCss("");setCssMode(false);setQuestion("");setAltText("");setFile(null);setConsent(false);if(fileRef.current)fileRef.current.value="";
  }catch(err){setError(err instanceof Error?err.message:"Submission could not be saved.");}
  finally{setBusy(false);}
 }
 return <main className="backlink-page"><div className="backlink-wrap"><SiteHeader/>
  <header className="backlink-hero"><span className="backlink-eyebrow">INDEXINGO · PUBLISHING WORKSPACE</span><h1>Create a backlink<br/><span>submission, properly.</span></h1><p>Choose a submission type, add only the details that publisher format requires, and send it for review. Drafts and uploads stay private until approval.</p><div className="backlink-meta"><span>15 submission formats</span><span>100 KB images · 200 KB documents</span><span>Manual approval</span></div></header>
  <div className="backlink-layout">
   <aside className="backlink-sidebar"><div className="sidebar-heading"><b>Submission types</b><small>{KINDS.length} formats</small></div>{groups.map(group=><div className="kind-group" key={group}><span>{group}</span>{KINDS.filter(k=>k.group===group).map(k=><button key={k.id} className={kindId===k.id?"kind-option active":"kind-option"} onClick={()=>chooseKind(k.id)} type="button"><i>{k.file==="pdf"?"▤":k.file==="image"?"▧":k.file==="ppt"?"▥":k.editor?"✎":"↗"}</i>{k.label}<b>›</b></button>)}</div>)}<Link className="backlink-audit-link" href="/workspace">Open backlink URL audit ↗</Link></aside>
   <section className="backlink-form-card"><div className="form-top"><div><span className="backlink-eyebrow">NEW SUBMISSION</span><h2>{kind.label}</h2><p>{kind.hint}</p></div><span className="pending-pill">Admin review</span></div>
    <form onSubmit={submit}>
     {kind.fields.includes("title")&&<label className="field">Submission title <em>*</em><input required minLength={3} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Enter a clear, descriptive title"/></label>}
     {kind.fields.includes("destination")&&<label className="field">Your destination URL <em>*</em><input required type="url" value={destination} onChange={e=>setDestination(e.target.value)} placeholder="https://yourwebsite.com/relevant-page"/><small>The page you want this submission to reference.</small></label>}
     {kind.fields.includes("source")&&<label className="field">Publisher / target submission page <span>Optional</span><input type="url" value={source} onChange={e=>setSource(e.target.value)} placeholder="https://publisher.example/submit"/></label>}
     {true&&<label className="field">Anchor text <span>Optional</span><input maxLength={100} value={anchor} onChange={e=>setAnchor(e.target.value)} placeholder="Natural words describing the destination"/></label>}
     {kind.fields.includes("category")&&<label className="field">Category <span>Optional</span><input maxLength={60} value={category} onChange={e=>setCategory(e.target.value)} placeholder="e.g. Technology, Education, Local business"/></label>}
     {kind.fields.includes("description")&&<label className="field">Description / contribution <em>*</em><textarea required maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Write original, relevant information for the publisher…"/><small>{wordCount(description)} / {kind.maxWords} words</small></label>}
     {kind.id==="faq"&&<label className="field">FAQ question <em>*</em><input required maxLength={300} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="What question should this answer solve?"/></label>}
     {kind.id==="image"&&<label className="field">Image alt text <em>*</em><input required maxLength={250} value={altText} onChange={e=>setAltText(e.target.value)} placeholder="Describe the image clearly for accessibility"/></label>}
     {kind.editor&&<div className="field"><div className="editor-label">Content editor <em>*</em><span>{words} / {kind.maxWords} words</span></div><div className="editor-shell">
       <div className="editor-tabs"><button type="button" className={!htmlMode?"selected":""} onClick={()=>{if(editorRef.current)setContent(editorRef.current.innerHTML);setHtmlMode(false);}}>Visual editor</button><button type="button" className={htmlMode?"selected":""} onClick={()=>{if(editorRef.current)setContent(editorRef.current.innerHTML);setHtmlMode(true);setCssMode(false);}}>HTML source</button><button type="button" className={cssMode?"selected":""} onClick={()=>{if(editorRef.current)setContent(editorRef.current.innerHTML);setCssMode(true);setHtmlMode(false);setPreview(false);}}>CSS styles</button><button type="button" onClick={()=>setPreview(!preview)}>{preview?"Edit content":"Preview"}</button></div>
       {!htmlMode&&!preview&&<div className="editor-toolbar"><button type="button" onClick={()=>insertFormat("bold")}><b>B</b></button><button type="button" onClick={()=>insertFormat("italic")}><i>I</i></button><button type="button" onClick={()=>insertFormat("underline")}><u>U</u></button><button type="button" onClick={()=>insertFormat("formatBlock","h2")}>H2</button><button type="button" onClick={()=>insertFormat("insertUnorderedList")}>• List</button><button type="button" onClick={()=>{const url=window.prompt("Enter an https:// link");if(url&&safeUrl(url))insertFormat("createLink",safeUrl(url));}}>↗ Link</button><button type="button" onClick={()=>insertFormat("formatBlock","blockquote")}>Quote</button></div>}
       {preview?<div className="editor-preview" dangerouslySetInnerHTML={{__html:contentPreview}}/>:htmlMode?<textarea className="html-source" value={content} onChange={e=>setContent(e.target.value)} spellCheck={false} placeholder="<h2>Your article heading</h2><p>Write useful original content…</p>"/>:cssMode?<textarea className="html-source css-source" value={css} onChange={e=>setCss(e.target.value)} spellCheck={false} placeholder="h2 { color: #334155; }&#10;p { line-height: 1.8; }"/>:<div ref={editorRef} className="rich-editor" contentEditable suppressContentEditableWarning dangerouslySetInnerHTML={{__html:contentPreview}} onInput={e=>setContent(e.currentTarget.innerHTML)} data-placeholder="Start writing your content here…" />}
      </div><small className="field-help">Blogger-style formatting, HTML source and CSS source are available. Scripts and unsafe HTML are stripped before saving.</small></div>}
     {kind.file&&<div className="field"><span className="file-heading">{kind.file==="pdf"?"PDF document":kind.file==="image"?"Image file":"PowerPoint presentation"} <em>*</em></span><button type="button" className="upload-zone" onClick={()=>fileRef.current?.click()}><span className="upload-symbol">{kind.file==="pdf"?"▤":kind.file==="image"?"▧":"▥"}</span><b>{file?file.name:"Choose a file to upload"}</b><small>{file?(file.size/1024).toFixed(1)+" KB · selected":"Maximum "+(kind.file==="image"?"100 KB":"200 KB")+" · "+(kind.file==="pdf"?"PDF":kind.file==="image"?"JPG, PNG, WebP":"PPT, PPTX")}</small></button><input ref={fileRef} hidden type="file" accept={kind.file==="pdf"?".pdf,application/pdf":kind.file==="image"?"image/jpeg,image/png,image/webp":".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"} onChange={e=>setFile(e.target.files?.[0]||null)}/>{file&&<button type="button" className="remove-file" onClick={()=>{setFile(null);if(fileRef.current)fileRef.current.value="";}}>Remove file</button>}<small className="field-help">Keep files small. Private upload bucket has a hard 200 KB limit; images are limited to 100 KB in this form.</small></div>}
     <label className="privacy-check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I have read the <Link href="/privacy" target="_blank">Privacy Notice</Link> and consent to processing the information and file I submit for review. I confirm I have permission to share this content.</span></label>
     {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
     <div className="submit-row"><p>Submission remains private and pending until a moderator approves it.</p><button className="submit-backlink" type="submit" disabled={busy}>{busy?"Submitting…":"Submit for review →"}</button></div>
    </form>
   </section>
  </div>
  <SiteFooter/>
 </div></main>;
}
