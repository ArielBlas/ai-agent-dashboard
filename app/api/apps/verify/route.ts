import { NextRequest } from "next/server";
import { completeAppConnection } from "@/lib/apps/service";
import { appUser,appJson,appFailure } from "@/lib/apps/http";
export const runtime="nodejs";
export async function POST(request:NextRequest) {
  try {const userId=await appUser(request,true);const body=await request.json().catch(()=>null);if(typeof body?.state!=="string")return appJson({code:"INVALID_STATE",message:"A valid connection state is required."},400);return appJson(await completeAppConnection(userId,body.state));}catch(error){return appFailure(error);}
}
