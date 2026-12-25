import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getWidget,resizeWidget,deleteWidget } from "@/lib/widgets/store";
import { syncWidgetSchedule,stopWidgetSchedule } from "@/lib/widgets/jobs";
import { refreshWidget } from "@/lib/widgets/refresh";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { arrange,type Cell } from "@/lib/widgets/design";
import { appearanceSchema } from "@/lib/widgets/design";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { widgetSize } from "@/lib/widgets/contracts";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
export const maxDuration=300;
type Context={params:Promise<{widgetId:string}>};
export async function GET(request:NextRequest,{params}:Context){try{return widgetJson({widget:await getWidget(await widgetOwner(request),widgetId((await params).widgetId))});}catch(error){return widgetError(error);}}
export async function PATCH(request:NextRequest,{params}:Context){try{const owner=await widgetOwner(request,true),id=widgetId((await params).widgetId);const body=z.object({size:widgetSize.optional(),appearance:appearanceSchema.nullable().optional()}).strict().parse(await request.json());const original=await getWidget(owner,id);if(body.size){if(original.cell?.locked)throw new AgentRuntimeError("WIDGET_LOCKED","Unlock this widget before resizing it.",409);await resizeWidget(owner,id,body.size);await db.transaction(async tx=>{await tx.execute(sql`SELECT id FROM dashboards WHERE owner_id=${owner} FOR UPDATE`);const rows=await tx.execute(sql`SELECT id,grid_cell FROM widgets WHERE owner_id=${owner} AND deleted_at IS NULL ORDER BY created_at,id`);const cells=rows.map((r,i)=>(r.grid_cell as Cell|null)||{id:String(r.id),x:0,y:i*5,w:6,h:5,locked:false});const current=cells.find(c=>c.id===id)!;const w=body.size==='small'?4:body.size==='large'?12:6;const changed={...current,x:Math.min(current.x,12-w),w,h:body.size==='small'?3:body.size==='large'?7:5};for(const cell of arrange(cells,changed))await tx.execute(sql`UPDATE widgets SET grid_cell=${JSON.stringify(cell)}::jsonb WHERE id=${cell.id}::uuid AND owner_id=${owner}`);});}if(body.appearance!==undefined)await db.execute(sql`UPDATE widgets SET appearance=${JSON.stringify(body.appearance)}::jsonb WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL`);return widgetJson({widget:await getWidget(owner,id)});}catch(error){return widgetError(error);}}

export async function POST(request:NextRequest,{params}:Context){
  try{const owner=await widgetOwner(request,true),id=widgetId((await params).widgetId);const body=z.object({action:z.enum(["refresh","retry_schedule","duplicate"])}).strict().parse(await request.json());
    if(body.action==="duplicate"){await getWidget(owner,id);const [copy]=await db.execute(sql`INSERT INTO widgets(owner_id,agent_id,dashboard_id,data,design,layouts,size,schedule,appearance) SELECT owner_id,agent_id,dashboard_id,data,design,layouts,size,jsonb_set(schedule,'{frequency}','"none"'::jsonb),appearance FROM widgets WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL RETURNING id`);return widgetJson({widget:await getWidget(owner,String(copy.id))});}
    if(body.action==="retry_schedule")return widgetJson({widget:await syncWidgetSchedule(owner,id)});
    await refreshWidget(owner,id,`manual:${randomUUID()}`,AbortSignal.any([request.signal,AbortSignal.timeout(240_000)]));return widgetJson({widget:await getWidget(owner,id)});
  }catch(error){return widgetError(error);}
}
export async function DELETE(request:NextRequest,{params}:Context){try{const owner=await widgetOwner(request,true),id=widgetId((await params).widgetId);await deleteWidget(owner,id);await stopWidgetSchedule(owner,id);return widgetJson({deleted:true});}catch(error){return widgetError(error);}}
