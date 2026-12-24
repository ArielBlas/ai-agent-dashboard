import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getUserAgents } from "@/lib/agents";
import { prepareAgentRun } from "@/lib/agent-runtime/runner";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { refreshWidget } from "@/lib/widgets/refresh";
import { getTask } from "./store";
import { localInstant,nextOccurrence,occurrenceKey } from "./time";
import { stopTaskBindings } from "./jobs";
import type { TaskResult } from "./contracts";
export async function executeTask(owner:string,id:string,revision:number,deliveryId:string,signal:AbortSignal){
  const task=await getTask(owner,id);const start=localInstant(task.timing.startDate,task.timing.time,task.timing.timezone);
  if(!task.confirmedAt||!task.enabled||task.revision!==revision||task.status!=="active"||new Date()<start)return {status:"skipped"};
  if(task.timing.frequency==='once'&&Date.now()>start.getTime()+86400000){
    const missed=await db.transaction(async tx=>{const rows=await tx.execute(sql`UPDATE agent_scheduled_tasks SET enabled=false,status='needs_review',once_claimed=true,next_run_at=NULL,error='The scheduled time was missed. Choose a new date before running it.' WHERE id=${id}::uuid AND owner_id=${owner} AND revision=${revision} AND enabled=true AND once_claimed=false RETURNING id`);if(!rows.length)return false;await tx.execute(sql`INSERT INTO agent_task_runs(id,task_id,revision,status,error,finished_at) VALUES (${deliveryId},${id}::uuid,${revision},'missed','The scheduled time was missed.',now()) ON CONFLICT(id) DO NOTHING`);return true;});
    if(missed)await stopTaskBindings(owner,id,revision);return {status:missed?'missed':'skipped'};
  }
  const key=occurrenceKey(task.timing);const lease=randomUUID();
  const acquired=await db.transaction(async tx=>{
    await tx.execute(sql`SELECT id FROM agent_scheduled_tasks WHERE id=${id}::uuid AND owner_id=${owner} FOR UPDATE`);
    if((await tx.execute(sql`SELECT id FROM agent_task_runs WHERE id=${deliveryId} OR (task_id=${id}::uuid AND revision=${revision} AND occurrence_key=${key})`)).length)return false;
    const rows=await tx.execute(sql`UPDATE agent_scheduled_tasks SET lease_id=${lease}::uuid,lease_expires_at=now()+interval '6 minutes',once_claimed=CASE WHEN ${task.timing.frequency}='once' THEN true ELSE once_claimed END WHERE id=${id}::uuid AND owner_id=${owner} AND revision=${revision} AND enabled=true AND confirmed_at IS NOT NULL AND (lease_expires_at IS NULL OR lease_expires_at<now()) AND (${task.timing.frequency}<>'once' OR once_claimed=false) RETURNING id`);
    if(!rows.length)return false;
    await tx.execute(sql`UPDATE agent_task_runs SET status='interrupted',finished_at=now(),error='The worker stopped before confirming a result. Review before repeating any action.' WHERE task_id=${id}::uuid AND status='running'`);
    await tx.execute(sql`INSERT INTO agent_task_runs(id,task_id,revision,occurrence_key) VALUES (${deliveryId},${id}::uuid,${revision},${key})`);return true;
  });
  if(!acquired)return {status:"already_handled"};
  const cancellation=new AbortController();const runSignal=AbortSignal.any([signal,cancellation.signal]);
  let checking=false;const timer=setInterval(async()=>{if(checking)return;checking=true;try{const current=await getTask(owner,id);if(!current.enabled||current.revision!==revision)cancellation.abort();}catch{cancellation.abort();}finally{checking=false;}},2500);
  const result:TaskResult={answer:"",sources:[],appCards:[]};let attention="";let prepared:Awaited<ReturnType<typeof prepareAgentRun>>|undefined;
  try{
    if(task.widgetId){
      const refreshed=await refreshWidget(owner,task.widgetId,deliveryId,runSignal,{prompt:task.prompt,allowBrowser:task.allowBrowser,taskGuard:{id,revision},onAttention:reason=>{attention=reason;}});
      result.answer=refreshed.answer||"Widget refreshed using the latest verified information.";result.widgetUpdated=refreshed.status==='updated';
    }else{
      const agent=(await getUserAgents(owner)).find(item=>item.id===task.agentId);if(!agent)throw new Error("Agent missing");
      prepared=await prepareAgentRun(owner,agent,{messages:[{role:"user",content:`Execute this user-confirmed scheduled task. Local timezone: ${task.timing.timezone}. Current UTC time: ${new Date().toISOString()}. Task: ${JSON.stringify(task.prompt)}. Return the actual result and distinguish failures/partial results. No human is present: do not wait for approvals, invent data or perform unapproved writes.`}],responseStyle:"detailed"},runSignal,{readOnly:true,unattended:true,...(!task.allowBrowser?{browser:null}:{}),onAttention:reason=>{attention=reason;},onSources:sources=>{result.sources=sources;},onUsage:usage=>{result.usage=usage;},onAppCard:card=>{result.appCards=[...(result.appCards||[]).filter(item=>item.id!==card.id),card];if(card.status==='connection_required'||card.status==='error'||card.code==='READ_ONLY_TASK')attention=card.message;}});
      for await(const delta of prepared.text()){runSignal.throwIfAborted();result.answer+=delta;if(result.answer.length>128000)throw new Error("Result too large");}
      await prepared.close();
    }
    runSignal.throwIfAborted();
    await db.transaction(async tx=>{
      const [current]=await tx.execute(sql`SELECT revision,enabled FROM agent_scheduled_tasks WHERE id=${id}::uuid AND owner_id=${owner} FOR UPDATE`);
      if(!current||Number(current.revision)!==revision||!current.enabled)throw new AgentRuntimeError("TASK_CHANGED","This task was paused or edited during execution. Its result was discarded.",409);
      await tx.execute(sql`UPDATE agent_task_runs SET status=${attention?'needs_review':'complete'},result=${JSON.stringify(result)}::jsonb,error=${attention||null},finished_at=now() WHERE id=${deliveryId} AND task_id=${id}::uuid`);
      await tx.execute(sql`UPDATE agent_scheduled_tasks SET lease_id=NULL,lease_expires_at=NULL,next_run_at=${nextOccurrence(task.timing)?.toISOString()??null}::timestamptz,enabled=CASE WHEN ${task.timing.frequency}='once' THEN false ELSE enabled END,status=CASE WHEN ${task.timing.frequency}='once' THEN ${attention?'needs_review':'complete'} ELSE status END,error=${attention||null} WHERE id=${id}::uuid AND lease_id=${lease}::uuid`);
    });
    if(task.timing.frequency==='once'){if(task.kind==='widget'&&task.widgetId)await db.execute(sql`UPDATE widgets SET schedule_status='complete' WHERE id=${task.widgetId}::uuid AND owner_id=${owner} AND EXISTS(SELECT 1 FROM agent_scheduled_tasks WHERE id=${id}::uuid AND revision=${revision})`);await stopTaskBindings(owner,id,revision);}return {status:attention?'needs_review':'complete'};
  }catch(error){
    const message=error instanceof AgentRuntimeError?error.message:runSignal.aborted?"Task stopped or timed out. Review the partial result before retrying.":"The task failed. Check its model, browser or app connections; no successful completion was recorded.";
    await db.transaction(async tx=>{
      await tx.execute(sql`UPDATE agent_task_runs SET status=${attention?'needs_review':runSignal.aborted?'interrupted':'error'},result=${JSON.stringify(result)}::jsonb,error=${attention||message},finished_at=now() WHERE id=${deliveryId} AND task_id=${id}::uuid`);
      await tx.execute(sql`UPDATE agent_scheduled_tasks SET lease_id=NULL,lease_expires_at=NULL WHERE id=${id}::uuid AND lease_id=${lease}::uuid`);
      await tx.execute(sql`UPDATE agent_scheduled_tasks SET error=${attention||message},next_run_at=${nextOccurrence(task.timing)?.toISOString()??null}::timestamptz,status=CASE WHEN ${task.timing.frequency}='once' THEN 'needs_review' ELSE status END,enabled=CASE WHEN ${task.timing.frequency}='once' THEN false ELSE enabled END WHERE id=${id}::uuid AND revision=${revision}`);
    });
    if(task.timing.frequency==='once'){if(task.kind==='widget'&&task.widgetId)await db.execute(sql`UPDATE widgets SET schedule_status='complete' WHERE id=${task.widgetId}::uuid AND owner_id=${owner} AND EXISTS(SELECT 1 FROM agent_scheduled_tasks WHERE id=${id}::uuid AND revision=${revision})`);await stopTaskBindings(owner,id,revision);}return {status:attention?'needs_review':'error'};
  }finally{clearInterval(timer);await prepared?.close();}
}
