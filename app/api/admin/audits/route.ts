import { NextRequest, NextResponse } from "next/server";
import { getAdminContext } from "@/lib/supabase/admin-request";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request:NextRequest){
 const context=await getAdminContext(request);
 if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});
 const {data,error}=await context.supabase.from("audit_runs").select("id,user_id,audit_type,status,total_urls,completed_urls,created_at,completed_at,error_message").order("created_at",{ascending:false}).limit(100);
 if(error)return NextResponse.json({error:error.message},{status:400});
 return NextResponse.json({audits:data||[]},{headers:{"Cache-Control":"no-store"}});
}
