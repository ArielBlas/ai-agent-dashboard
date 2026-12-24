import { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { verifyJobSignature } from "@/lib/widgets/jobs";
import { executeTask } from "@/lib/scheduling/execute";
import { widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
export const maxDuration=300;
export async function POST(request:NextRequest){
  if(Number(request.headers.get("content-length"))>2048)return widgetJson({message:"Invalid job body."},413);
  const body=await request.text();if(!verifyJobSignature(body,request.headers.get("x-cloudhike-signature")))return widgetJson({message:"Invalid job signature."},401);
  const runId=request.headers.get("x-cloudhike-run-id");if(!runId||!z.string().uuid().safeParse(runId).success)return widgetJson({message:"Invalid job ID."},400);
  try{
    const {widgetId}=z.object({widgetId:z.string().uuid()}).strict().parse(JSON.parse(body));
    const [task]=await db.execute(sql`SELECT t.id,t.owner_id,t.revision FROM agent_scheduled_tasks t JOIN widgets w ON w.id=t.widget_id WHERE w.id=${widgetId}::uuid AND w.deleted_at IS NULL AND t.kind='widget' AND t.enabled=true AND t.confirmed_at IS NOT NULL AND t.revision=1 AND t.bindings @> '[{"legacy":true}]'::jsonb`);
    if(!task)return widgetJson({status:"skipped"});
    return widgetJson(await executeTask(String(task.owner_id),String(task.id),Number(task.revision),`cloudhike:${runId}`,AbortSignal.any([request.signal,AbortSignal.timeout(240_000)])));
  }catch(error){return widgetError(error);}
}
