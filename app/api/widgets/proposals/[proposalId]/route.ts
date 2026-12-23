import { NextRequest } from "next/server";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { decideProposal,getProposal,selectDesign,getWidget } from "@/lib/widgets/store";
import { timingSchema } from "@/lib/scheduling/contracts";
import { validateTiming } from "@/lib/scheduling/time";
import { ensureWidgetTask,confirmTask,setTaskEnabled } from "@/lib/scheduling/store";
import { syncTask } from "@/lib/scheduling/jobs";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
type Context={params:Promise<{proposalId:string}>};
export async function GET(request:NextRequest,{params}:Context){try{return widgetJson({proposal:await getProposal(await widgetOwner(request),widgetId((await params).proposalId))});}catch(error){return widgetError(error);}}
export async function POST(request:NextRequest,{params}:Context){
  try{const owner=await widgetOwner(request,true),id=widgetId((await params).proposalId);
    const body=z.discriminatedUnion("action",[z.object({action:z.literal("accept")}).strict(),z.object({action:z.literal("dismiss")}).strict(),z.object({action:z.literal("select"),choice:z.number().int().min(0).max(1),automaticUpdates:z.boolean().optional(),timing:timingSchema.optional()}).strict()]).parse(await request.json());
    if(body.action!=="select")return widgetJson({proposal:await decideProposal(owner,id,body.action)});
    if(body.timing)validateTiming(body.timing,new Date(),true);
    const prior=await getProposal(owner,id);const widget=await selectDesign(owner,id,body.choice);
    if(prior.status!=='applied'){
      const task=await ensureWidgetTask(owner,widget.id,body.timing?.timezone);
      if(body.automaticUpdates===false){
        if(task.confirmedAt&&task.enabled){await setTaskEnabled(owner,task.id,false,task.revision);await syncTask(owner,task.id);}
        await db.execute(sql`UPDATE widgets SET schedule=jsonb_set(schedule,'{frequency}','"none"'::jsonb),schedule_status='off' WHERE id=${widget.id}::uuid AND owner_id=${owner}`);
      }else if(body.timing){
        await confirmTask(owner,task.id,{title:widget.data.title,prompt:prior.schedule.prompt||task.prompt,timing:body.timing,allowBrowser:true,widgetId:widget.id},task.revision);await syncTask(owner,task.id);
      }else await db.execute(sql`UPDATE widgets SET schedule_status='draft' WHERE id=${widget.id}::uuid AND owner_id=${owner}`);
    }
    return widgetJson({widget:await getWidget(owner,widget.id),proposal:await getProposal(owner,id)});
  }catch(error){return widgetError(error);}
}
