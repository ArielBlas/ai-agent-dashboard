import { NextRequest } from "next/server";
import { listWidgets } from "@/lib/widgets/store";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
export async function GET(request:NextRequest){
  try{const owner=await widgetOwner(request);const agent=request.nextUrl.searchParams.get("agentId"),dashboard=request.nextUrl.searchParams.get("dashboardId");return widgetJson({widgets:await listWidgets(owner,agent?widgetId(agent):undefined,dashboard?widgetId(dashboard):undefined)});}catch(error){return widgetError(error);}
}
