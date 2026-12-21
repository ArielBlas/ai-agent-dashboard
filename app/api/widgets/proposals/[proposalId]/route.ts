import { NextRequest } from "next/server";
import { z } from "zod";
import { decideProposal,getProposal,selectDesign } from "@/lib/widgets/store";
import { syncWidgetSchedule } from "@/lib/widgets/jobs";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
type Context={params:Promise<{proposalId:string}>};
export async function GET(request:NextRequest,{params}:Context){try{return widgetJson({proposal:await getProposal(await widgetOwner(request),widgetId((await params).proposalId))});}catch(error){return widgetError(error);}}
export async function POST(request:NextRequest,{params}:Context){
  try{const owner=await widgetOwner(request,true),id=widgetId((await params).proposalId);
    const body=z.discriminatedUnion("action",[z.object({action:z.literal("accept")}).strict(),z.object({action:z.literal("dismiss")}).strict(),z.object({action:z.literal("select"),choice:z.number().int().min(0).max(1)}).strict()]).parse(await request.json());
    if(body.action!=="select")return widgetJson({proposal:await decideProposal(owner,id,body.action)});
    const widget=await selectDesign(owner,id,body.choice);
    return widgetJson({widget:await syncWidgetSchedule(owner,widget.id),proposal:await getProposal(owner,id)});
  }catch(error){return widgetError(error);}
}
