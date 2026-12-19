import { NextRequest } from "next/server";
import { appUser,appJson,appFailure } from "@/lib/apps/http";
import { decideAppApproval } from "@/lib/apps/store";
export const runtime="nodejs";
export async function POST(request:NextRequest,{params}:{params:Promise<{agentId:string;approvalId:string}>}) {
  try {
    const userId=await appUser(request,true);const {agentId,approvalId}=await params;
    if(![agentId,approvalId].every(value=>/^[a-f0-9-]{36}$/i.test(value)))return appJson({code:"NOT_FOUND",message:"Approval not found."},404);
    const body=await request.json().catch(()=>null);
    if(!["approved","denied"].includes(body?.decision)||Object.keys(body).some(key=>key!=="decision"))return appJson({code:"INVALID_DECISION",message:"Choose approve or decline."},400);
    const saved=await decideAppApproval(userId,agentId,approvalId,body.decision);
    return appJson({ok:saved,message:saved?"Decision saved.":"This approval expired or is no longer pending."},saved?200:404);
  }catch(error){return appFailure(error);}
}
