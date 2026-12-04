import { NextRequest, NextResponse } from "next/server";
import { getAdminContext } from "@/lib/supabase/admin-request";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request:NextRequest){
 const context=await getAdminContext(request);
 if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});
 const {data,error}=await context.supabase.from("site_settings").select("key,value,updated_at").order("key");
 if(error)return NextResponse.json({error:error.message},{status:400});
 return NextResponse.json({settings:data||[]},{headers:{"Cache-Control":"no-store"}});
}
export async function PUT(request:NextRequest){
 const context=await getAdminContext(request);
 if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});
 if(!["owner","admin"].includes(context.role))return NextResponse.json({error:"You do not have permission to change platform settings."},{status:403});
 const body=await request.json().catch(()=>null);
 if(typeof body?.key!=="string"||!/^[a-z][a-z0-9_.-]{1,80}$/.test(body.key)||!body.value||typeof body.value!=="object")return NextResponse.json({error:"A valid setting key and JSON value are required."},{status:400});
 const {error}=await context.supabase.from("site_settings").upsert({key:body.key,value:body.value,updated_at:new Date().toISOString()},{onConflict:"key"});
 if(error)return NextResponse.json({error:error.message},{status:400});
 await context.supabase.from("platform_audit_logs").insert({actor_id:context.user.id,action:"settings.updated",entity_type:"site_setting",entity_id:body.key,details:{value:body.value}});
 return NextResponse.json({success:true});
}
