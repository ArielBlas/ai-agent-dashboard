import { NextRequest } from "next/server";
import { listWidgets,listRefreshHistory } from "@/lib/widgets/store";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
export async function GET(request:NextRequest){
  try{const owner=await widgetOwner(request);const agent=request.nextUrl.searchParams.get("agentId"),dashboard=request.nextUrl.searchParams.get("dashboardId");const agentId=agent?widgetId(agent):undefined,dashboardId=dashboard?widgetId(dashboard):undefined;const [widgets,runs]=await Promise.all([listWidgets(owner,agentId,dashboardId),listRefreshHistory(owner,agentId,dashboardId)]);return widgetJson({widgets,runs});}catch(error){return widgetError(error);}
}
