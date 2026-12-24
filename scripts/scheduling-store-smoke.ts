import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
async function main(){
  createRequire(`${process.cwd()}/package.json`)("@next/env").loadEnvConfig(process.cwd());
  const {db}=await import('../db');const {sql}=await import('drizzle-orm');const {getUserAgents}=await import('../lib/agents');
  const {beginChatRun,saveAssistant}=await import('../lib/chat/history');const store=await import('../lib/scheduling/store');const {executeTask}=await import('../lib/scheduling/execute');const {syncTask}=await import('../lib/scheduling/jobs');const {defaultTiming}=await import('../lib/scheduling/time');
  const owners=[`schedule-test-${randomUUID()}`,`schedule-test-${randomUUID()}`];const saved={key:process.env.OPENAI_API_KEY,url:process.env.APP_URL,publicUrl:process.env.NEXT_PUBLIC_APP_URL};
  try{
    delete process.env.OPENAI_API_KEY;delete process.env.APP_URL;process.env.NEXT_PUBLIC_APP_URL='http://localhost:3000';
    for(const owner of owners){await db.execute(sql`INSERT INTO user_profiles(id,email,name) VALUES (${owner},${owner+'@example.com'},'Schedule test')`);await db.execute(sql`INSERT INTO ai_agents(owner_id,name,avatar,color,provider,connection_type,request_id) VALUES (${owner},'Schedule test','mochi','#3455e9','platform-openai','platform',${randomUUID()}::uuid)`);}
    const agent=(await getUserAgents(owners[0]))[0];const run=await beginChatRun(owners[0],agent,{requestId:randomUUID(),prompt:'Schedule my report',responseStyle:'concise',browserPreferred:false});
    const timing={...defaultTiming('America/New_York'),startDate:'2026-01-01'};const input={title:'Daily briefing',prompt:'Summarize the latest verified information.',timing,allowBrowser:false,widgetId:null};
    const draft=await store.suggestTask(owners[0],agent.id,run.runId,input);assert.equal(draft.enabled,false);assert.equal(draft.confirmedAt,null);
    const repeat=await store.suggestTask(owners[0],agent.id,run.runId,input);assert.equal(repeat.id,draft.id);
    await saveAssistant(owners[0],run.runId,'Review this schedule',{scheduleProposals:[draft]},'complete');
    await assert.rejects(store.getTask(owners[1],draft.id),{code:'TASK_NOT_FOUND'});await assert.rejects(store.setTaskEnabled(owners[0],draft.id,true,1),{code:'CONFIRM_REQUIRED'});
    assert.equal((await executeTask(owners[0],draft.id,1,randomUUID(),new AbortController().signal)).status,'skipped');
    const confirmed=await store.confirmTask(owners[0],draft.id,input,1);assert.ok(confirmed.confirmedAt);assert.equal(confirmed.enabled,true);assert.equal(confirmed.revision,2);assert.ok(confirmed.nextRunAt);
    assert.equal((await store.confirmTask(owners[0],draft.id,input,1)).revision,2);
    await assert.rejects(store.confirmTask(owners[0],draft.id,{...input,prompt:'Conflicting edit'},1),{code:'TASK_CHANGED'});
    const setup=await syncTask(owners[0],draft.id);assert.equal(setup.status,'needs_setup');
    await db.execute(sql`UPDATE agent_scheduled_tasks SET status='active' WHERE id=${draft.id}::uuid`);
    const delivery=randomUUID();assert.equal((await executeTask(owners[0],draft.id,2,delivery,new AbortController().signal)).status,'error');
    assert.equal((await executeTask(owners[0],draft.id,2,delivery,new AbortController().signal)).status,'already_handled');
    assert.equal((await executeTask(owners[0],draft.id,2,randomUUID(),new AbortController().signal)).status,'already_handled');
    const history=await store.listTasks(owners[0],agent.id);assert.equal(history.runs.length,1);assert.equal(history.runs[0].status,'error');assert.ok(history.runs[0].error);
    const paused=await store.setTaskEnabled(owners[0],draft.id,false,2);assert.equal(paused.enabled,false);assert.equal(paused.status,'paused');
    assert.equal((await executeTask(owners[0],draft.id,paused.revision,randomUUID(),new AbortController().signal)).status,'skipped');
    const resumed=await store.setTaskEnabled(owners[0],draft.id,true,paused.revision);assert.equal(resumed.enabled,true);assert.equal(resumed.revision,4);
    assert.equal((await executeTask(owners[0],draft.id,2,randomUUID(),new AbortController().signal)).status,'skipped');
    const once={...input,timing:{...timing,frequency:'once' as const,startDate:'2026-01-01'}};await assert.rejects(store.confirmTask(owners[0],draft.id,once,4),{code:'INVALID_SCHEDULE'});
    const onceRun=await beginChatRun(owners[0],agent,{requestId:randomUUID(),prompt:'Schedule once',responseStyle:'concise',browserPreferred:false});
    const future=new Date(Date.now()+180000);const onceTiming={...timing,frequency:'once' as const,timezone:'UTC',startDate:future.toISOString().slice(0,10),time:future.toISOString().slice(11,16)};
    const one=await store.suggestTask(owners[0],agent.id,onceRun.runId,{...input,timing:onceTiming});await saveAssistant(owners[0],onceRun.runId,'Review once',{},'complete');
    const onceConfirmed=await store.confirmTask(owners[0],one.id,{...input,timing:onceTiming},one.revision);
    const due=new Date(Date.now()-120000);const dueTiming={...onceTiming,startDate:due.toISOString().slice(0,10),time:due.toISOString().slice(11,16)};
    await db.execute(sql`UPDATE agent_scheduled_tasks SET timing=${JSON.stringify(dueTiming)}::jsonb,status='active' WHERE id=${one.id}::uuid`);
    assert.equal((await executeTask(owners[0],one.id,onceConfirmed.revision,randomUUID(),new AbortController().signal)).status,'error');
    assert.equal((await store.getTask(owners[0],one.id)).enabled,false);assert.equal((await executeTask(owners[0],one.id,onceConfirmed.revision,randomUUID(),new AbortController().signal)).status,'skipped');
    const onceState=await store.getTask(owners[0],one.id);const newOnce=await store.confirmTask(owners[0],one.id,{...input,timing:onceTiming},onceState.revision);
    const missedAt=new Date(Date.now()-2*86400000);const missedTiming={...onceTiming,startDate:missedAt.toISOString().slice(0,10),time:missedAt.toISOString().slice(11,16)};
    await db.execute(sql`UPDATE agent_scheduled_tasks SET timing=${JSON.stringify(missedTiming)}::jsonb,status='active' WHERE id=${one.id}::uuid`);
    assert.equal((await executeTask(owners[0],one.id,newOnce.revision,randomUUID(),new AbortController().signal)).status,'missed');assert.equal((await store.getTask(owners[0],one.id)).enabled,false);
    assert.ok((await store.listTasks(owners[0],agent.id)).runs.some(item=>item.status==='missed'));
    console.log('PASS: persisted schedule drafts, explicit confirmation, owner isolation, idempotent confirmation, revision conflicts, setup failures, execution/result persistence, per-delivery/occurrence deduplication, pause/resume and stale-delivery rejection.');
  }finally{for(const owner of owners)await db.execute(sql`DELETE FROM user_profiles WHERE id=${owner}`);await db.$client.end();for(const [name,value] of Object.entries({OPENAI_API_KEY:saved.key,APP_URL:saved.url,NEXT_PUBLIC_APP_URL:saved.publicUrl})){if(value===undefined)delete process.env[name];else process.env[name]=value;}console.log('Temporary schedule records removed.');}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Schedule DB checks failed');process.exitCode=1;});
