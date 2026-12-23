import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getWidget } from "./store";
import { ensureWidgetTask } from "@/lib/scheduling/store";
import { syncTask,stopTaskBindings } from "@/lib/scheduling/jobs";
export {publicAppUrl,cronFor,verifyJobSignature} from "./scheduling";
export async function syncWidgetSchedule(owner:string,id:string){
  const task=await ensureWidgetTask(owner,id);if(task.confirmedAt)await syncTask(owner,task.id);
  return getWidget(owner,id);
}
export async function stopWidgetSchedule(owner:string,id:string){
  const rows=await db.execute(sql`UPDATE agent_scheduled_tasks SET enabled=false,status='paused',revision=revision+1 WHERE widget_id=${id}::uuid AND owner_id=${owner} RETURNING id`);
  for(const row of rows)await stopTaskBindings(owner,String(row.id));
}
