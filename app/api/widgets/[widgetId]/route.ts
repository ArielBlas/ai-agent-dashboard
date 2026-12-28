import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getWidget,updateWidgetDesign,deleteWidget } from "@/lib/widgets/store";
import { syncWidgetSchedule,stopWidgetSchedule } from "@/lib/widgets/jobs";
import { refreshWidget } from "@/lib/widgets/refresh";
import { appearanceSchema } from "@/lib/widgets/design";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { widgetSize } from "@/lib/widgets/contracts";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
export const maxDuration=300;
type Context={params:Promise<{widgetId:string}>};
export async function GET(request:NextRequest,{params}:Context){try{return widgetJson({widget:await getWidget(await widgetOwner(request),widgetId((await params).widgetId))});}catch(error){return widgetError(error);}}
export async function PATCH(request:NextRequest,{params}:Context){
  try {
    const owner=await widgetOwner(request,true),id=widgetId((await params).widgetId);
    const body=z.object({size:widgetSize.optional(),appearance:appearanceSchema.nullable().optional()}).strict().refine(value=>value.size!==undefined||value.appearance!==undefined).parse(await request.json());
    return widgetJson({widget:await updateWidgetDesign(owner,id,body)});
  } catch(error){return widgetError(error);}
}

export async function POST(request:NextRequest,{params}:Context){
  try{const owner=await widgetOwner(request,true),id=widgetId((await params).widgetId);const body=z.object({action:z.enum(["refresh","retry_schedule","duplicate"])}).strict().parse(await request.json());
    if(body.action==="duplicate"){await getWidget(owner,id);const [copy]=await db.execute(sql`INSERT INTO widgets(owner_id,agent_id,dashboard_id,data,design,layouts,size,schedule,appearance) SELECT owner_id,agent_id,dashboard_id,data,design,layouts,size,jsonb_set(schedule,'{frequency}','"none"'::jsonb),appearance FROM widgets WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL RETURNING id`);return widgetJson({widget:await getWidget(owner,String(copy.id))});}
    if(body.action==="retry_schedule")return widgetJson({widget:await syncWidgetSchedule(owner,id)});
    await refreshWidget(owner,id,`manual:${randomUUID()}`,AbortSignal.any([request.signal,AbortSignal.timeout(240_000)]));return widgetJson({widget:await getWidget(owner,id)});
  }catch(error){return widgetError(error);}
}
export async function DELETE(request:NextRequest,{params}:Context){try{const owner=await widgetOwner(request,true),id=widgetId((await params).widgetId);await deleteWidget(owner,id);await stopWidgetSchedule(owner,id);return widgetJson({deleted:true});}catch(error){return widgetError(error);}}
