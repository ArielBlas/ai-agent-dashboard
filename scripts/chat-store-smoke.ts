import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
async function main() {
  createRequire(`${process.cwd()}/package.json`)("@next/env").loadEnvConfig(process.cwd());
  const {db}=await import("../db/index");
  const {sql}=await import("drizzle-orm");
  const {beginChatRun,loadHistory,resetConversation,saveAssistant,savedContext}=await import("../lib/chat/history");
  const owners=["a","b"].map(label=>`chat-smoke-${label}-${randomUUID()}`);
  try {
    for(const owner of owners)await db.execute(sql`INSERT INTO user_profiles(id,email,name) VALUES (${owner},${owner+"@example.com"},'Chat test')`);
    const agents=[];
    for(const owner of owners){
      const [row]=await db.execute(sql`INSERT INTO ai_agents(owner_id,name,avatar,color,provider,connection_type,request_id) VALUES (${owner},'Chat test','mochi','#3455e9','platform-openai','platform',${randomUUID()}::uuid) RETURNING id`);
      agents.push({id:row.id as string,name:"Chat test",avatar:"mochi",color:"#3455e9",provider:"platform-openai",connectionType:"platform",instructions:"Be helpful",createdAt:new Date().toISOString()} as import("../lib/agent-options").AgentDetails);
    }
    const input=()=>({requestId:randomUUID(),prompt:"Test question",responseStyle:"concise" as const,browserPreferred:false});
    const original=input();
    const [a,b]=await Promise.all([beginChatRun(owners[0],agents[0],original),beginChatRun(owners[0],agents[0],original)]);
    assert.equal(a.runId,b.runId);assert.notEqual(a.replay,b.replay);
    await assert.rejects(beginChatRun(owners[0],agents[0],input()),{code:"CHAT_BUSY"});
    await assert.rejects(beginChatRun(owners[0],agents[0],{...original,prompt:"Different"}),{code:"REQUEST_CONFLICT"});
    await assert.rejects(loadHistory(owners[1],agents[0].id),{code:"NOT_FOUND"});
    await saveAssistant(owners[0],a.runId,"Partial",{provider:"openai",model:"test"});
    assert.equal((await loadHistory(owners[0],agents[0].id)).messages[1].text,"Partial");
    await saveAssistant(owners[0],a.runId,"Completed",{sources:[{title:"Example",url:"https://example.com"}]},"complete");
    for(let i=0;i<12;i++){
      const run=await beginChatRun(owners[0],agents[0],{...input(),prompt:`Question ${i}`});
      await saveAssistant(owners[0],run.runId,`Answer ${i}`,{},"complete");
    }
    const first=await loadHistory(owners[0],agents[0].id);assert.equal(first.messages.length,10);assert.ok(first.nextCursor);
    const extra=await beginChatRun(owners[0],agents[0],input());await saveAssistant(owners[0],extra.runId,"Newest",{},"complete");
    const second=await loadHistory(owners[0],agents[0].id,first.nextCursor);assert.equal(second.messages.length,10);
    const third=await loadHistory(owners[0],agents[0].id,second.nextCursor);assert.equal(third.messages.length,6);assert.equal(third.nextCursor,null);
    const pages=[...third.messages,...second.messages,...first.messages];assert.equal(new Set(pages.map(message=>message.id)).size,26);
    assert.equal(pages[0].text,"Test question");assert.equal(pages[1].metadata.sources?.[0].title,"Example");
    assert.deepEqual((await loadHistory(owners[1],agents[1].id)).messages,[]);
    const context=await savedContext(owners[0],agents[0].id,a.conversationId,"Next");assert.equal(context.at(-2)?.content,"Newest");assert.equal(context.at(-1)?.content,"Next");
    const newId=await resetConversation(owners[0],agents[0].id);assert.notEqual(newId,a.conversationId);
    assert.deepEqual(await savedContext(owners[0],agents[0].id,newId,"Fresh"),[{role:"user",content:"Fresh"}]);
    assert.equal((await loadHistory(owners[0],agents[0].id)).messages.length,10);
    const interrupted=await beginChatRun(owners[0],agents[0],input());
    await saveAssistant(owners[0],interrupted.runId,"Saved partial",{});
    await db.execute(sql`UPDATE agent_chat_state SET lease_expires_at=now()-interval '1 second' WHERE agent_id=${agents[0].id}::uuid`);
    const recovered=await loadHistory(owners[0],agents[0].id);assert.equal(recovered.messages.at(-1)?.status,"interrupted");assert.equal(recovered.messages.at(-1)?.text,"Saved partial");
    await assert.rejects(saveAssistant(owners[1],interrupted.runId,"Overwrite",{},"complete"),{code:"CHAT_RUN_ENDED"});
    const last=await beginChatRun(owners[0],agents[0],input());await saveAssistant(owners[0],last.runId,"",{error:{code:"TEST",message:"Test error"}},"error");
    assert.equal((await loadHistory(owners[0],agents[0].id)).messages.at(-1)?.metadata.error?.code,"TEST");
    console.log("PASS: 10-message cursor pages, stable inserts, owner isolation, idempotent concurrency, saved context, reset/history retention, checkpoints, stale recovery and errors.");
  } finally {
    for(const owner of owners)await db.execute(sql`DELETE FROM user_profiles WHERE id=${owner}`);
    await db.$client.end();console.log("Temporary chat records removed.");
  }
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Chat DB test failed");process.exitCode=1;});
