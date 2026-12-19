import { NextRequest } from "next/server";
import { appUser,appJson,appFailure } from "@/lib/apps/http";
import { appById } from "@/lib/apps/catalog";
import { composioClient,listAccounts } from "@/lib/apps/provider";
import { db } from "@/db";
import { sql } from "drizzle-orm";
export const runtime="nodejs";
export async function DELETE(request:NextRequest,{params}:{params:Promise<{appId:string}>}) {
  try {
    const userId=await appUser(request,true);const app=appById((await params).appId);if(!app)return appJson({code:"APP_NOT_FOUND",message:"App not found."},404);
    const c=composioClient();const accounts=await listAccounts(userId,app.id);
    for(const account of accounts) await c.connectedAccounts.delete(account.id,{signal:AbortSignal.timeout(10_000)});
    await db.execute(sql`DELETE FROM app_connections WHERE owner_id=${userId} AND app_id=${app.id}`);
    return appJson({ok:true,message:`${app.name} disconnected.`});
  }catch(error){return appFailure(error);}
}
