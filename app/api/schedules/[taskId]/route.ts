import { NextRequest } from "next/server";
import { z } from "zod";
import { taskInputSchema } from "@/lib/scheduling/contracts";
import { getTask,confirmTask,setTaskEnabled } from "@/lib/scheduling/store";
import { syncTask } from "@/lib/scheduling/jobs";
import { widgetOwner,widgetId,widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime='nodejs';
type Context={params:Promise<{taskId:string}>};
export async function GET(request:NextRequest,{params}:Context){try{return widgetJson({task:await getTask(await widgetOwner(request),widgetId((await params).taskId))});}catch(error){return widgetError(error);}}
export async function POST(request:NextRequest,{params}:Context){try{
  const owner=await widgetOwner(request,true),id=widgetId((await params).taskId);
  const input=z.discriminatedUnion('action',[z.object({action:z.literal('confirm'),revision:z.number().int().positive(),input:taskInputSchema}).strict(),z.object({action:z.literal('toggle'),revision:z.number().int().positive(),enabled:z.boolean()}).strict(),z.object({action:z.literal('retry')}).strict()]).parse(await request.json());
  if(input.action==='confirm')await confirmTask(owner,id,input.input,input.revision);
  if(input.action==='toggle')await setTaskEnabled(owner,id,input.enabled,input.revision);
  return widgetJson({task:await syncTask(owner,id)});
}catch(error){return widgetError(error);}}
