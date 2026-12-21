import "server-only";
import { NextRequest,NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { z } from "zod";
export const widgetJson=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export function widgetError(error:unknown){return widgetJson({code:error instanceof AgentRuntimeError?error.code:"WIDGET_FAILED",message:error instanceof AgentRuntimeError?error.message:"The widget request failed. Please try again."},error instanceof AgentRuntimeError?error.status:error instanceof z.ZodError?400:503);}
export async function widgetOwner(request:NextRequest,mutation=false){
  if(mutation&&request.headers.get("origin")!==request.nextUrl.origin)throw new AgentRuntimeError("INVALID_ORIGIN","Invalid request origin.",403);
  const session=await getSession();if(!session)throw new AgentRuntimeError("UNAUTHENTICATED","Please sign in to manage widgets.",401);return session.user.id;
}
export function widgetId(value:string){if(!z.string().uuid().safeParse(value).success)throw new AgentRuntimeError("NOT_FOUND","Widget not found.",404);return value;}
