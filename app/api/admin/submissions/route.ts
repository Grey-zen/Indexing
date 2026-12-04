import { NextRequest, NextResponse } from "next/server";
import { getAdminContext } from "@/lib/supabase/admin-request";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
 const context=await getAdminContext(request);
 if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});
 const view=request.nextUrl.searchParams.get("view")||"queue";
 let query=context.supabase.from("backlink_submissions").select("id,user_id,source_url,target_url,anchor_text,category,description,moderation_status,publication_status,rejection_reason,submitted_at,reviewed_at,deleted_at");
 if(view==="bin")query=query.not("deleted_at","is",null);
 else {query=query.is("deleted_at",null);if(view==="pending")query=query.eq("moderation_status","pending");if(view==="published")query=query.eq("publication_status","published");if(view==="unpublished")query=query.eq("publication_status","unpublished");}
 const {data,error}=await query.order("submitted_at",{ascending:false}).limit(200);
 if(error)return NextResponse.json({error:error.message},{status:500});
 return NextResponse.json({submissions:data||[]},{headers:{"Cache-Control":"no-store"}});
}
export async function PATCH(request:NextRequest){
 const context=await getAdminContext(request);
 if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});
 const body=await request.json().catch(()=>null);
 const id=typeof body?.id==="string"?body.id:"";
 const action=typeof body?.action==="string"?body.action:"";
 const note=typeof body?.note==="string"?body.note.slice(0,500):null;
 const allowed=["approve","reject","publish","unpublish","move_to_bin","restore","permanent_delete","edit"];
 if(!id||!allowed.includes(action))return NextResponse.json({error:"A valid submission ID and action are required."},{status:400});
 if(action==="permanent_delete"&&body?.confirm!=="PERMANENTLY DELETE")return NextResponse.json({error:"Permanent deletion requires explicit confirmation."},{status:400});
 if(action==="edit"){const changes=body?.changes||{};const {data,error}=await context.supabase.rpc("admin_edit_backlink_submission",{p_submission_id:id,p_source_url:changes.source_url,p_target_url:changes.target_url,p_anchor_text:changes.anchor_text,p_category:changes.category,p_description:changes.description});if(error)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({result:data});}
 const {data,error}=await context.supabase.rpc("admin_moderate_backlink_submission",{p_submission_id:id,p_action:action,p_note:note});
 if(error)return NextResponse.json({error:error.message},{status:400});
 return NextResponse.json({result:data});
}
