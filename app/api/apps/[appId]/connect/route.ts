import { NextRequest } from "next/server";
import { startAppConnection } from "@/lib/apps/service";
import { appUser,appJson,appFailure } from "@/lib/apps/http";
import { appById } from "@/lib/apps/catalog";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(request:NextRequest,{params}:{params:Promise<{appId:string}>}) {
  try {const userId=await appUser(request,true);const app=appById((await params).appId);if(!app)return appJson({code:"APP_NOT_FOUND",message:"App not found."},404);return appJson(await startAppConnection(userId,app.id,request.nextUrl.origin));}catch(error){return appFailure(error);}
}
