import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { AppId } from "./catalog";
import type { AppApprovalStore } from "./contracts";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
export const stateHash=(state:string)=>createHash("sha256").update(state).digest("hex");
export async function saveAccount(userId:string,appId:AppId,accountId:string) {
  await db.execute(sql`INSERT INTO app_connections(owner_id,app_id,account_id) VALUES (${userId},${appId},${accountId}) ON CONFLICT(owner_id,app_id) DO UPDATE SET account_id=excluded.account_id,verified_at=now()`);
}
export const appApprovalStore:AppApprovalStore={
  async request(userId,agentId,runId,appId,toolName,args) {
    await db.execute(sql`DELETE FROM app_agent_runs WHERE owner_id=${userId} AND expires_at<now()`);
    await db.execute(sql`INSERT INTO app_agent_runs(id,owner_id,agent_id) SELECT ${runId}::uuid,${userId},${agentId}::uuid FROM ai_agents WHERE id=${agentId}::uuid AND owner_id=${userId} ON CONFLICT DO NOTHING`);
    const id=randomUUID();
    const rows=await db.execute(sql`INSERT INTO app_action_approvals(id,run_id,app_id,tool_name,payload_hash) SELECT ${id}::uuid,${runId}::uuid,${appId},${toolName},${stateHash(JSON.stringify(args))} FROM app_agent_runs WHERE id=${runId}::uuid AND owner_id=${userId} AND agent_id=${agentId}::uuid AND expires_at>now() RETURNING expires_at`);
    if(!rows.length) throw new AgentRuntimeError("APP_RUN_EXPIRED","This task expired. Start a new request.",409);
    return {id,appId,toolName,arguments:args,expiresAt:new Date(rows[0].expires_at as string).toISOString()};
  },
  async decision(userId,runId,id) {
    const rows=await db.execute(sql`SELECT a.decision FROM app_action_approvals a JOIN app_agent_runs r ON r.id=a.run_id WHERE a.id=${id}::uuid AND r.id=${runId}::uuid AND r.owner_id=${userId} AND r.expires_at>now() AND a.expires_at>now()`);
    return (rows[0]?.decision as "pending"|"approved"|"denied"|undefined)??"denied";
  },
  async close(userId,runId) {await db.execute(sql`DELETE FROM app_agent_runs WHERE id=${runId}::uuid AND owner_id=${userId}`);},
};
export async function decideAppApproval(userId:string,agentId:string,id:string,decision:"approved"|"denied") {
  const rows=await db.execute(sql`UPDATE app_action_approvals a SET decision=${decision} FROM app_agent_runs r WHERE a.run_id=r.id AND a.id=${id}::uuid AND r.owner_id=${userId} AND r.agent_id=${agentId}::uuid AND r.expires_at>now() AND a.expires_at>now() AND a.decision='pending' RETURNING a.id`);
  return rows.length>0;
}
