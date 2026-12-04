import {NextRequest,NextResponse} from "next/server";
import {getAdminContext} from "@/lib/supabase/admin-request";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:NextRequest){const context=await getAdminContext(request);if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});const {data,error}=await context.supabase.from("billing_subscriptions").select("id,user_id,plan_code,status,current_period_start,current_period_end,cancel_at_period_end,created_at").order("created_at",{ascending:false}).limit(100);if(error)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({subscriptions:data||[],providerConfigured:false},{headers:{"Cache-Control":"no-store"}});}
