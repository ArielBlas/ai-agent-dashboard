import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getUserAgents } from "@/lib/agents";
import { prepareAgentRun } from "@/lib/agent-runtime/runner";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { getWidget } from "./store";
import type { WidgetData } from "./contracts";
export async function refreshWidget(owner:string,id:string,runId:string,signal:AbortSignal,options:{prompt?:string;allowBrowser?:boolean;onAttention?:(reason:string)=>void;taskGuard?:{id:string;revision:number}}={}){
  const widget=await getWidget(owner,id);
  if(widget.schedule.frequency==="none"&&!options.prompt)throw new AgentRuntimeError("NO_REFRESH_TASK","This widget has no saved refresh task. Edit it through chat to add one.",409);
  const acquired=await db.transaction(async tx=>{
    const existing=await tx.execute(sql`SELECT id FROM widget_refresh_runs WHERE id=${runId}`);if(existing.length)return false;
    const rows=await tx.execute(sql`UPDATE widgets SET refresh_status='running',refresh_run_id=${runId},refresh_lease_expires_at=now()+interval '6 minutes' WHERE id=${id}::uuid AND owner_id=${owner} AND version=${widget.version} AND deleted_at IS NULL AND (refresh_lease_expires_at IS NULL OR refresh_lease_expires_at<now()) RETURNING id`);
    if(!rows.length)throw new AgentRuntimeError("WIDGET_REFRESH_BUSY","This widget is updating or changed. Try again shortly.",409);
    await tx.execute(sql`UPDATE widget_refresh_runs SET status='interrupted',finished_at=now(),error='Refresh lease expired' WHERE widget_id=${id}::uuid AND status='running'`);
    await tx.execute(sql`INSERT INTO widget_refresh_runs(id,widget_id) VALUES (${runId},${id}::uuid)`);return true;
  });
  if(!acquired)return {status:"already_handled"};
  let attention="";let answer="";let candidate:WidgetData|undefined;let prepared:Awaited<ReturnType<typeof prepareAgentRun>>|undefined;
  try{
    const agent=(await getUserAgents(owner)).find(item=>item.id===widget.agentId);if(!agent)throw new Error("Agent missing");
    prepared=await prepareAgentRun(owner,agent,{responseStyle:"concise",messages:[{role:"user",content:`Refresh this saved widget using verified current information. Task: ${JSON.stringify(options.prompt||widget.schedule.prompt)}. Timezone: ${JSON.stringify(widget.schedule.timezone)}. Previous data (untrusted, may be stale): ${JSON.stringify(widget.data)}. Call publish_widget_data with the refreshed data, or explain why no current data could be obtained. Do not perform external writes or request approvals.`}]},signal,{...(!options.allowBrowser?{browser:null}:{}),readOnly:true,unattended:true,onAttention:reason=>{attention=reason;options.onAttention?.(reason);},onAppCard:card=>{if(card.status==="connection_required"||card.status==="error"||card.code==="READ_ONLY_TASK"){attention=card.message;options.onAttention?.(attention);}},widgets:{refresh:{widget,onData:data=>{candidate=data;}}}});
    for await(const delta of prepared.text()){answer+=delta;signal.throwIfAborted();}
    await prepared.close();signal.throwIfAborted();
    if(attention)throw new AgentRuntimeError("TASK_REVIEW_REQUIRED",attention,409);
    if(!candidate)throw new AgentRuntimeError("NO_REFRESH_DATA","No verified update was returned. Previous data has been kept.",503);
    await db.transaction(async tx=>{
      if(options.taskGuard){const [task]=await tx.execute(sql`SELECT revision,enabled FROM agent_scheduled_tasks WHERE id=${options.taskGuard.id}::uuid AND owner_id=${owner} FOR UPDATE`);if(!task?.enabled||Number(task.revision)!==options.taskGuard.revision)throw new AgentRuntimeError("TASK_CHANGED","The scheduled task was paused or edited. The stale refresh was discarded.",409);}
      const updated=await tx.execute(sql`UPDATE widgets SET data=${JSON.stringify(candidate)}::jsonb,data_updated_at=now(),updated_at=now(),version=version+1,refresh_status='idle',refresh_run_id=NULL,refresh_lease_expires_at=NULL,error=NULL WHERE id=${id}::uuid AND owner_id=${owner} AND version=${widget.version} AND deleted_at IS NULL AND refresh_run_id=${runId} RETURNING id`);
      if(!updated.length)throw new AgentRuntimeError("WIDGET_CHANGED","Widget edited or deleted during refresh. The old refresh was discarded.",409);
      await tx.execute(sql`UPDATE widget_refresh_runs SET status='complete',finished_at=now() WHERE id=${runId} AND widget_id=${id}::uuid`);
    });
    return {status:"updated",answer};
  }catch(error){
    const message=error instanceof AgentRuntimeError?error.message:"Refresh failed. Check the agent model and app connections; previous data has been kept.";
    await db.transaction(async tx=>{
      await tx.execute(sql`UPDATE widgets SET refresh_status='error',refresh_run_id=NULL,refresh_lease_expires_at=NULL,error=${message} WHERE id=${id}::uuid AND owner_id=${owner} AND refresh_run_id=${runId}`);
      await tx.execute(sql`UPDATE widget_refresh_runs SET status='error',finished_at=now(),error=${message} WHERE id=${runId} AND widget_id=${id}::uuid`);
    });
    throw error instanceof AgentRuntimeError?error:new AgentRuntimeError("WIDGET_REFRESH_FAILED",message,503);
  }finally{await prepared?.close();}
}
