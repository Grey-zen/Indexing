import {NextRequest,NextResponse} from "next/server";
import {getAdminContext} from "@/lib/supabase/admin-request";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:NextRequest){const context=await getAdminContext(request);if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});const {data,error}=await context.supabase.from("platform_audit_logs").select("id,actor_id,action,entity_type,entity_id,details,created_at").order("created_at",{ascending:false}).limit(150);if(error)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({logs:data||[]},{headers:{"Cache-Control":"no-store"}});}
