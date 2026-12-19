import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
export function appJson(value:unknown,status=200){return NextResponse.json(value,{status,headers:{"Cache-Control":"no-store"}});}
export async function appUser(request:NextRequest,mutation=false) {
  if(mutation && request.headers.get("origin")!==request.nextUrl.origin) throw new AgentRuntimeError("INVALID_ORIGIN","Invalid request origin.",403);
  const session=await getSession();if(!session) throw new AgentRuntimeError("UNAUTHENTICATED","Sign in to connect your apps.",401);return session.user.id;
}
export function appFailure(error:unknown) {
  const safe=error instanceof AgentRuntimeError?error:new AgentRuntimeError("APP_SERVICE_UNAVAILABLE","The app service could not complete this request. Please retry shortly.",503);
  return appJson({ok:false,code:safe.code,message:safe.message},safe.status);
}
