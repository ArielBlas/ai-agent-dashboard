import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { getWidget } from "@/lib/widgets/store";
import { taskInputSchema,type TaskInput,type TaskRecord,type TaskRun } from "./contracts";
import { defaultTiming,nextOccurrence,validateTiming } from "./time";
type Row=Record<string,unknown>;
export const taskDto=(r:Row):TaskRecord=>({id:String(r.id),agentId:String(r.agent_id),kind:r.kind as TaskRecord["kind"],widgetId:r.widget_id as string|null,title:String(r.title),prompt:String(r.prompt),timing:r.timing as TaskRecord["timing"],allowBrowser:r.allow_browser===true,enabled:r.enabled===true,status:String(r.status),confirmedAt:r.confirmed_at?new Date(String(r.confirmed_at)).toISOString():null,revision:Number(r.revision),nextRunAt:r.next_run_at?new Date(String(r.next_run_at)).toISOString():null,error:r.error as string|null,updatedAt:new Date(String(r.updated_at)).toISOString()});
export async function getTask(owner:string,id:string,agentId?:string){
  const [r]=await db.execute(sql`SELECT t.* FROM agent_scheduled_tasks t WHERE t.id=${id}::uuid AND t.owner_id=${owner} AND t.deleted_at IS NULL ${agentId?sql`AND t.agent_id=${agentId}::uuid`:sql``} AND (t.kind='regular' OR t.widget_id IS NULL OR EXISTS(SELECT 1 FROM widgets w WHERE w.id=t.widget_id AND w.deleted_at IS NULL))`);
  if(!r)throw new AgentRuntimeError("TASK_NOT_FOUND","Scheduled task not found.",404);return taskDto(r);
}
export async function listTasks(owner:string,agentId:string){
  await db.execute(sql`UPDATE agent_task_runs r SET status='interrupted',finished_at=now(),error='The worker stopped before confirming a result.' FROM agent_scheduled_tasks t WHERE r.task_id=t.id AND t.owner_id=${owner} AND t.agent_id=${agentId}::uuid AND r.status='running' AND t.lease_expires_at<now()`);
  await db.execute(sql`UPDATE agent_scheduled_tasks SET enabled=false,status='needs_review',lease_id=NULL,lease_expires_at=NULL,error='The worker stopped after claiming this one-time task. Review its outcome before rescheduling.' WHERE owner_id=${owner} AND agent_id=${agentId}::uuid AND timing->>'frequency'='once' AND once_claimed=true AND lease_expires_at<now()`);
  const tasks=await db.execute(sql`SELECT t.* FROM agent_scheduled_tasks t WHERE t.owner_id=${owner} AND t.agent_id=${agentId}::uuid AND t.deleted_at IS NULL AND (t.kind='regular' OR t.widget_id IS NULL OR EXISTS(SELECT 1 FROM widgets w WHERE w.id=t.widget_id AND w.deleted_at IS NULL)) ORDER BY t.created_at DESC LIMIT 200`);
  const runs=await db.execute(sql`SELECT * FROM (
    SELECT r.id,r.task_id,r.status,r.started_at,r.finished_at,r.result,r.error,t.title,t.kind FROM agent_task_runs r JOIN agent_scheduled_tasks t ON t.id=r.task_id WHERE t.owner_id=${owner} AND t.agent_id=${agentId}::uuid
    UNION ALL
    SELECT r.id,t.id AS task_id,r.status,r.started_at,r.finished_at,NULL::jsonb AS result,r.error,w.data->>'title' AS title,'widget' AS kind FROM widget_refresh_runs r JOIN widgets w ON w.id=r.widget_id JOIN agent_scheduled_tasks t ON t.widget_id=w.id AND t.kind='widget' WHERE w.owner_id=${owner} AND w.agent_id=${agentId}::uuid AND NOT EXISTS(SELECT 1 FROM agent_task_runs a WHERE a.id=r.id)
  ) history ORDER BY started_at DESC LIMIT 50`);
  return {tasks:tasks.map(taskDto),runs:runs.map(r=>({id:String(r.id),taskId:String(r.task_id),title:String(r.title),kind:String(r.kind),status:String(r.status),startedAt:new Date(String(r.started_at)).toISOString(),finishedAt:r.finished_at?new Date(String(r.finished_at)).toISOString():null,result:r.result as TaskRun["result"],error:r.error as string|null}))};
}
export async function suggestTask(owner:string,agentId:string,runId:string,input:TaskInput){
  taskInputSchema.parse(input);validateTiming(input.timing);
  if(input.widgetId)await getWidget(owner,input.widgetId,agentId);
  const rows=await db.execute(sql`INSERT INTO agent_scheduled_tasks(owner_id,agent_id,chat_run_id,kind,widget_id,title,prompt,timing,allow_browser)
    SELECT ${owner},${agentId}::uuid,r.id,'regular',${input.widgetId}::uuid,${input.title},${input.prompt},${JSON.stringify(input.timing)}::jsonb,${input.allowBrowser} FROM agent_chat_runs r WHERE r.id=${runId}::uuid AND r.owner_id=${owner} AND r.agent_id=${agentId}::uuid AND r.status='running'
    ON CONFLICT(chat_run_id) DO NOTHING RETURNING id`);
  const [row]=rows.length?rows:await db.execute(sql`SELECT id FROM agent_scheduled_tasks WHERE chat_run_id=${runId}::uuid AND owner_id=${owner} AND agent_id=${agentId}::uuid`);
  if(!row)throw new AgentRuntimeError("CHAT_RUN_ENDED","Suggest schedules from an active chat request.",409);return getTask(owner,String(row.id));
}
export async function ensureWidgetTask(owner:string,id:string,timezone?:string){
  const widget=await getWidget(owner,id);const existing=await db.execute(sql`SELECT id FROM agent_scheduled_tasks WHERE widget_id=${id}::uuid AND kind='widget' AND deleted_at IS NULL`);
  if(existing.length)return getTask(owner,String(existing[0].id));
  const timing=defaultTiming(timezone||widget.schedule.timezone||"UTC");
  const [row]=await db.execute(sql`INSERT INTO agent_scheduled_tasks(owner_id,agent_id,widget_id,kind,title,prompt,timing,allow_browser) VALUES (${owner},${widget.agentId}::uuid,${id}::uuid,'widget',${widget.data.title},${widget.schedule.prompt||`Refresh ${widget.data.title} using verified current information.`},${JSON.stringify(timing)}::jsonb,true) ON CONFLICT(widget_id) WHERE kind='widget' AND deleted_at IS NULL DO UPDATE SET widget_id=EXCLUDED.widget_id RETURNING id`);
  return getTask(owner,String(row.id));
}
export async function confirmTask(owner:string,id:string,value:TaskInput,expectedRevision:number){
  const input=taskInputSchema.parse(value);try{validateTiming(input.timing,new Date(),true);}catch(error){throw new AgentRuntimeError("INVALID_SCHEDULE",error instanceof Error?error.message:"Invalid schedule.",400);}
  const current=await getTask(owner,id);
  if(current.revision!==expectedRevision&&current.confirmedAt&&JSON.stringify({title:current.title,prompt:current.prompt,timing:taskInputSchema.shape.timing.parse(current.timing),allowBrowser:current.allowBrowser,widgetId:current.widgetId})===JSON.stringify(input))return current;
  if(current.kind==="widget"&&input.widgetId!==current.widgetId)throw new AgentRuntimeError("INVALID_WIDGET","This refresh belongs to its original widget.",400);
  if(input.widgetId)await getWidget(owner,input.widgetId,current.agentId);
  const next=nextOccurrence(input.timing);if(!next)throw new AgentRuntimeError("INVALID_SCHEDULE","No future run exists for this schedule.",400);
  const rows=await db.execute(sql`UPDATE agent_scheduled_tasks SET title=${input.title},prompt=${input.prompt},timing=${JSON.stringify(input.timing)}::jsonb,allow_browser=${input.allowBrowser},widget_id=${input.widgetId}::uuid,enabled=true,status='provisioning',confirmed_at=now(),revision=revision+1,next_run_at=${next.toISOString()}::timestamptz,once_claimed=false,error=NULL,updated_at=now() WHERE id=${id}::uuid AND owner_id=${owner} AND revision=${expectedRevision} AND deleted_at IS NULL RETURNING id`);
  if(!rows.length)throw new AgentRuntimeError("TASK_CHANGED","This schedule changed. Reload it before confirming.",409);
  if(current.kind==="widget"&&input.widgetId)await db.execute(sql`UPDATE widgets SET schedule=${JSON.stringify({frequency:input.timing.frequency,timezone:input.timing.timezone,prompt:input.prompt})}::jsonb,schedule_status='provisioning',version=version+1 WHERE id=${input.widgetId}::uuid AND owner_id=${owner} AND deleted_at IS NULL`);
  return getTask(owner,id);
}
export async function setTaskEnabled(owner:string,id:string,enabled:boolean,revision:number){
  const task=await getTask(owner,id);if(!task.confirmedAt)throw new AgentRuntimeError("CONFIRM_REQUIRED","Review the schedule and click Confirm first.",409);
  if(enabled&&task.widgetId)await getWidget(owner,task.widgetId,task.agentId);
  if(enabled&&task.timing.frequency==="once"&&!nextOccurrence(task.timing))throw new AgentRuntimeError("SCHEDULE_PAST","Choose a new future date before resuming this one-time task.",400);
  const rows=await db.execute(sql`UPDATE agent_scheduled_tasks SET enabled=${enabled},status=${enabled?"provisioning":"paused"},revision=revision+1,updated_at=now() WHERE id=${id}::uuid AND owner_id=${owner} AND revision=${revision} AND deleted_at IS NULL RETURNING id`);
  if(!rows.length)throw new AgentRuntimeError("TASK_CHANGED","This schedule changed. Please reload.",409);
  if(task.kind==="widget"&&task.widgetId)await db.execute(sql`UPDATE widgets SET schedule_status=${enabled?"provisioning":"paused"} WHERE id=${task.widgetId}::uuid AND owner_id=${owner}`);
  return getTask(owner,id);
}
