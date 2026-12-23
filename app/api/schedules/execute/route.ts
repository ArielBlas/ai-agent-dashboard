import { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { executeTask } from "@/lib/scheduling/execute";
import { verifyJobSignature } from "@/lib/widgets/scheduling";
import { widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime='nodejs';export const maxDuration=300;
export async function POST(request:NextRequest){
  const raw=await request.text();if(raw.length>2048)return widgetJson({message:'Invalid job body.'},413);
  if(!verifyJobSignature(raw,request.headers.get('x-cloudhike-signature')))return widgetJson({message:'Invalid job signature.'},401);
  const id=request.headers.get('x-cloudhike-run-id');if(!z.string().uuid().safeParse(id).success)return widgetJson({message:'Invalid run ID.'},400);
  try{const {taskId,revision}=z.object({taskId:z.string().uuid(),revision:z.number().int().positive()}).strict().parse(JSON.parse(raw));const [row]=await db.execute(sql`SELECT owner_id FROM agent_scheduled_tasks WHERE id=${taskId}::uuid AND deleted_at IS NULL`);if(!row)return widgetJson({status:'skipped'});return widgetJson(await executeTask(String(row.owner_id),taskId,revision,`cloudhike:${id}`,AbortSignal.any([request.signal,AbortSignal.timeout(240000)])));}catch(error){return widgetError(error);}
}
