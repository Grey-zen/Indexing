import { NextRequest, NextResponse } from "next/server";
import { getAdminContext } from "@/lib/supabase/admin-request";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request:NextRequest){
 const context=await getAdminContext(request);
 if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});
 const {data,error}=await context.supabase.rpc("admin_list_users",{p_limit:150});
 if(error)return NextResponse.json({error:error.message},{status:400});
 return NextResponse.json({users:data||[]},{headers:{"Cache-Control":"no-store"}});
}
export async function PATCH(request:NextRequest){
 const context=await getAdminContext(request);
 if(!context.ok)return NextResponse.json({error:context.error},{status:context.status});
 if(context.role!=="owner")return NextResponse.json({error:"Only an owner can change administrator roles."},{status:403});
 const body=await request.json().catch(()=>null);
 if(typeof body?.user_id!=="string"||typeof body?.role!=="string")return NextResponse.json({error:"User and role are required."},{status:400});
 const {data,error}=await context.supabase.rpc("admin_set_user_role",{p_user_id:body.user_id,p_role:body.role,p_active:body.is_active!==false});
 if(error)return NextResponse.json({error:error.message},{status:400});
 return NextResponse.json({result:data});
}
