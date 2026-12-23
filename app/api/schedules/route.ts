import { NextRequest } from "next/server";
import { getUserAgents } from "@/lib/agents";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { listTasks } from "@/lib/scheduling/store";
export const runtime="nodejs";
export async function GET(request:NextRequest){try{const owner=await widgetOwner(request),id=widgetId(request.nextUrl.searchParams.get('agentId')||'');if(!(await getUserAgents(owner)).some(agent=>agent.id===id))throw new AgentRuntimeError('NOT_FOUND','Agent not found.',404);return widgetJson(await listTasks(owner,id));}catch(error){return widgetError(error);}}
