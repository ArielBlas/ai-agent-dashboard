import assert from "node:assert/strict";
import { randomUUID,randomBytes } from "node:crypto";
import { createRequire } from "node:module";
async function main(){
  createRequire(`${process.cwd()}/package.json`)("@next/env").loadEnvConfig(process.cwd());
  const {db}=await import("../db/index");const {sql}=await import("drizzle-orm");const {appApprovalStore,decideAppApproval,stateHash}=await import("../lib/apps/store");const {completeAppConnection,appConnections}=await import("../lib/apps/service");
  const owners=[`apps-smoke-a-${randomUUID()}`,`apps-smoke-b-${randomUUID()}`];
  try{
    const agents:string[]=[];
    for(const owner of owners){await db.execute(sql`INSERT INTO user_profiles(id,email,name) VALUES (${owner},${owner+"@example.com"},'Apps smoke')`);const rows=await db.execute(sql`INSERT INTO ai_agents(owner_id,name,avatar,color,provider,connection_type,request_id) VALUES (${owner},'Apps test','mochi','#3455e9','platform-openai','platform',${randomUUID()}::uuid) RETURNING id`);agents.push(rows[0].id as string);}
    const runId=randomUUID();const args={subject:"Test-only approval"};
    const approval=await appApprovalStore.request(owners[0],agents[0],runId,"gmail","Gmail action",args);
    assert.equal(await appApprovalStore.decision(owners[0],runId,approval.id),"pending");
    assert.equal(await decideAppApproval(owners[1],agents[0],approval.id,"approved"),false);assert.equal(await decideAppApproval(owners[0],agents[1],approval.id,"approved"),false);
    assert.equal(await decideAppApproval(owners[0],agents[0],approval.id,"approved"),true);assert.equal(await decideAppApproval(owners[0],agents[0],approval.id,"approved"),false);
    const expired=await appApprovalStore.request(owners[0],agents[0],runId,"gmail","Expired",args);await db.execute(sql`UPDATE app_action_approvals SET expires_at=now()-interval '1 second' WHERE id=${expired.id}::uuid`);assert.equal(await appApprovalStore.decision(owners[0],runId,expired.id),"denied");
    await assert.rejects(appApprovalStore.request(owners[1],agents[0],randomUUID(),"gmail","Foreign",args),{code:"APP_RUN_EXPIRED"});
    const token=randomBytes(32).toString("hex");await db.execute(sql`INSERT INTO app_connection_attempts(state_hash,owner_id,app_id,account_id,session_id) VALUES (${stateHash(token)},${owners[0]},'gmail','fixture-account','fixture-session')`);
    await assert.rejects(completeAppConnection(owners[1],token),{code:"CONNECTION_EXPIRED"});
    await db.execute(sql`UPDATE app_connection_attempts SET expires_at=now()-interval '1 second' WHERE state_hash=${stateHash(token)}`);await assert.rejects(completeAppConnection(owners[0],token),{code:"CONNECTION_EXPIRED"});
    await db.execute(sql`INSERT INTO app_connections(owner_id,app_id,account_id) VALUES (${owners[0]},'gmail','fake-cache-must-not-authorize')`);
    const states=await appConnections(owners[0]);assert.equal(states.configured,true);assert.equal(states.error,undefined);assert.equal(states.connections.length,20);assert.notEqual(states.connections.find(item=>item.appId==="gmail")?.status,"connected");
    await appApprovalStore.close(owners[0],runId);assert.equal(await appApprovalStore.decision(owners[0],runId,approval.id),"denied");
    console.log("PASS: app approval owner/agent isolation, replay/expiry, run cleanup, OAuth state binding and remote verification instead of cached authorization.");
  }finally{for(const owner of owners)await db.execute(sql`DELETE FROM user_profiles WHERE id=${owner}`);await db.$client.end();console.log("Temporary app profiles, agents, state and approvals removed.");}
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Apps smoke failed");process.exitCode=1;});
