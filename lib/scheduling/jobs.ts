import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { jobsRequest } from "@/lib/widgets/jobs-client";
import { publicAppUrl } from "@/lib/widgets/scheduling";
import { getTask } from "./store";
import { cronSlots,nextOccurrence } from "./time";
type Binding={id:string;kind:"schedule"|"run";slot?:number;revision?:number;legacy?:boolean};
async function remove(binding:Binding){await jobsRequest(`/${binding.kind==='run'?'runs':'schedules'}/${encodeURIComponent(binding.id)}${binding.kind==='run'?'/cancel':''}`,binding.kind==='run'?'POST':'DELETE');}
export async function syncTask(owner:string,id:string){
  const task=await getTask(owner,id);if(!task.confirmedAt)return task;
  const token=randomUUID();const [row]=await db.execute(sql`UPDATE agent_scheduled_tasks SET sync_lease_id=${token}::uuid,sync_lease_expires_at=now()+interval '2 minutes' WHERE id=${id}::uuid AND owner_id=${owner} AND (sync_lease_expires_at IS NULL OR sync_lease_expires_at<now()) RETURNING bindings`);
  if(!row)return task;
  const old=row.bindings as Binding[],bindings:Binding[]=[];
  try{
    if(!task.enabled){for(const binding of old){if(binding.kind==='schedule')await jobsRequest(`/schedules/${encodeURIComponent(binding.id)}`,'PATCH',{enabled:false});else await remove(binding);}await db.execute(sql`UPDATE agent_scheduled_tasks SET status='paused',error=NULL WHERE id=${id}::uuid AND revision=${task.revision}`);}
    else{
      const origin=publicAppUrl();if(!origin)throw new Error("PUBLIC_URL");
      const slots=cronSlots(task.timing);
      const remote=await jobsRequest('/schedules');const schedules=Array.isArray(remote)?remote:remote.schedules??[];
      // A stable per-revision named schedule also handles dates beyond Jobs'
      // seven-day delayed-run limit. The worker enforces the exact year/window.
      for(let slot=0;slot<slots.length;slot++){
        const name=`task:${id}:${task.revision}:${slot}`;const matches=schedules.filter((s:{name:string})=>s.name===name);if(matches.length>1)throw new Error("DUPLICATE_SCHEDULE");
        const config={name,cron:slots[slot],timezone:task.timing.timezone,enabled:true,url:`${origin}/api/schedules/execute`,method:"POST",body:{taskId:id,revision:task.revision},timeoutSeconds:240,retries:0,callbackUrl:null,storeResponse:false};
        const prior=matches[0]?.id;const created=await jobsRequest(prior?`/schedules/${encodeURIComponent(prior)}`:'/schedules',prior?'PATCH':'POST',config);
        const remoteId=prior||created.id;if(!remoteId)throw new Error("INVALID_SCHEDULE");bindings.push({id:remoteId,kind:'schedule',slot,revision:task.revision});
      }
      const updated=await db.execute(sql`UPDATE agent_scheduled_tasks SET bindings=${JSON.stringify(bindings)}::jsonb,status='active',error=NULL,next_run_at=${nextOccurrence(task.timing)?.toISOString()??null}::timestamptz WHERE id=${id}::uuid AND owner_id=${owner} AND revision=${task.revision} AND enabled=true AND deleted_at IS NULL RETURNING id`);
      if(!updated.length){for(const binding of bindings)await remove(binding).catch(()=>{});return getTask(owner,id);}
      for(const binding of old)if(!bindings.some(b=>b.id===binding.id))await remove(binding);
    }
    if(task.kind==='widget'&&task.widgetId)await db.execute(sql`UPDATE widgets SET schedule_status=${task.enabled?'active':'paused'},error=NULL WHERE id=${task.widgetId}::uuid AND owner_id=${owner} AND deleted_at IS NULL`);
  }catch{
    const message=publicAppUrl()?"CloudHike could not synchronize this schedule. Retry to reconcile it.":"Automatic scheduling is not configured for this workspace. Ask your administrator to finish setup.";
    await db.execute(sql`UPDATE agent_scheduled_tasks SET status='needs_setup',error=${message} WHERE id=${id}::uuid AND owner_id=${owner} AND revision=${task.revision}`);
    if(task.kind==='widget'&&task.widgetId)await db.execute(sql`UPDATE widgets SET schedule_status='needs_attention',error=${message} WHERE id=${task.widgetId}::uuid AND owner_id=${owner} AND deleted_at IS NULL`);
  }finally{await db.execute(sql`UPDATE agent_scheduled_tasks SET sync_lease_id=NULL,sync_lease_expires_at=NULL WHERE id=${id}::uuid AND sync_lease_id=${token}::uuid`);}
  return getTask(owner,id);
}
export async function stopTaskBindings(owner:string,id:string,revision?:number){
  const [row]=await db.execute(sql`SELECT bindings,revision FROM agent_scheduled_tasks WHERE id=${id}::uuid AND owner_id=${owner} ${revision===undefined?sql``:sql`AND revision=${revision}`}`);if(!row)return;
  const removed=await Promise.allSettled(((row.bindings??[]) as Binding[]).map(remove));
  if(removed.every(result=>result.status==='fulfilled'))await db.execute(sql`UPDATE agent_scheduled_tasks SET bindings='[]'::jsonb WHERE id=${id}::uuid AND owner_id=${owner} AND revision=${row.revision}`);
}
