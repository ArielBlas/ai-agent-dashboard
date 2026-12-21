import { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { verifyJobSignature } from "@/lib/widgets/jobs";
import { refreshWidget } from "@/lib/widgets/refresh";
import { widgetJson,widgetError } from "@/lib/widgets/http";
export const runtime="nodejs";
export const maxDuration=300;
export async function POST(request:NextRequest){
  if(Number(request.headers.get("content-length"))>2048)return widgetJson({message:"Invalid job body."},413);
  const body=await request.text();if(!verifyJobSignature(body,request.headers.get("x-cloudhike-signature")))return widgetJson({message:"Invalid job signature."},401);
  const runId=request.headers.get("x-cloudhike-run-id");if(!runId||!z.string().uuid().safeParse(runId).success)return widgetJson({message:"Invalid job ID."},400);
  try{
    const {widgetId}=z.object({widgetId:z.string().uuid()}).strict().parse(JSON.parse(body));
    const [widget]=await db.execute(sql`SELECT owner_id FROM widgets WHERE id=${widgetId}::uuid AND deleted_at IS NULL AND schedule_status='active'`);
    if(!widget)return widgetJson({status:"skipped"});
    return widgetJson(await refreshWidget(String(widget.owner_id),widgetId,`cloudhike:${runId}`,AbortSignal.any([request.signal,AbortSignal.timeout(240_000)])));
  }catch(error){return widgetError(error);}
}
