import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getUserAgents } from "@/lib/agents";
import { AgentRuntimeError, publicRuntimeError } from "@/lib/agent-runtime/errors";
import { loadHistory, resetConversation } from "@/lib/chat/history";
import { validHistoryCursor } from "@/lib/chat/contracts";
export const runtime = "nodejs";
const json = (body:unknown,status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function owner(params:Promise<{agentId:string}>) {
  const session=await getSession();
  if(!session)throw new AgentRuntimeError("UNAUTHENTICATED","Please sign in to view conversations.",401);
  const {agentId}=await params;
  if(!(await getUserAgents(session.user.id)).some(agent=>agent.id===agentId))throw new AgentRuntimeError("NOT_FOUND","Agent not found.",404);
  return {userId:session.user.id,agentId};
}
export async function GET(request:NextRequest,{params}:{params:Promise<{agentId:string}>}) {
  try {
    const {userId,agentId}=await owner(params);
    const cursor=request.nextUrl.searchParams.get("before");
    if(!validHistoryCursor(cursor))return json({message:"Invalid history cursor."},400);
    return json(await loadHistory(userId,agentId,cursor));
  }catch(error){const safe=publicRuntimeError(error instanceof AgentRuntimeError?error:new AgentRuntimeError("HISTORY_UNAVAILABLE","Chat history is unavailable. Please try again shortly.",503));return json({code:safe.code,message:safe.message},safe.status);}
}
export async function POST(request:NextRequest,{params}:{params:Promise<{agentId:string}>}) {
  if(request.headers.get("origin")!==request.nextUrl.origin)return json({message:"Invalid request origin."},403);
  try {const {userId,agentId}=await owner(params);return json({conversationId:await resetConversation(userId,agentId)});}
  catch(error){const safe=publicRuntimeError(error instanceof AgentRuntimeError?error:new AgentRuntimeError("HISTORY_UNAVAILABLE","Chat history is unavailable. Please try again shortly.",503));return json({code:safe.code,message:safe.message},safe.status);}
}
