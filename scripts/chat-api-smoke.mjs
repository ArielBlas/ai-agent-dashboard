// Loopback model fixture + real Next.js API/Postgres. Requires auth-test-server.mjs.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as pause } from "node:timers/promises";
const require=createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const sql=require("postgres")(process.env.DATABASE_URL,{max:1,prepare:false});
const calls=[];
const model=createServer(async(req,res)=>{
  let raw="";for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw);calls.push(body);
  const last=JSON.stringify(body.input.at(-1));
  const text=last.includes("cancel-test")?"Partial saved reply":"Fixture reply "+calls.length;
  const message={id:"msg_test",type:"message",role:"assistant",status:"completed",content:[{type:"output_text",text,annotations:[]}]};
  const response={id:"resp_test",object:"response",created_at:1,status:"completed",model:"fixture-model",output:[message],usage:{input_tokens:12,output_tokens:6,total_tokens:18,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:2}}};
  res.writeHead(200,{"content-type":"text/event-stream"});
  const emit=event=>res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  emit({type:"response.created",response:{...response,status:"in_progress",output:[]}});
  emit({type:"response.output_item.added",output_index:0,item:{...message,status:"in_progress",content:[]}});
  emit({type:"response.output_text.delta",output_index:0,item_id:"msg_test",content_index:0,delta:text});
  if(last.includes("cancel-test")){const timer=setTimeout(()=>{emit({type:"response.completed",response});res.end();},30_000);res.on("close",()=>clearTimeout(timer));}
  else {emit({type:"response.completed",response});res.end();}
});
await new Promise(resolve=>model.listen(4200,"127.0.0.1",resolve));
const app=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--port","3002"],{env:{...process.env,AUTH_URL:"http://127.0.0.1:4100/auth",AUTH_PUBLISHABLE_KEY:"dashboard-test-key",AUTH_SECRET_KEY:"dashboard-test-secret",OPENAI_API_KEY:"loopback-fixture-only",OPENAI_BASE_URL:"http://127.0.0.1:4200/v1",OPENAI_AGENT_MODEL:"fixture-model",OPENAI_WEB_SEARCH_ENABLED:"false",BROWSERBASE_API_KEY:"",BROWSERBASE_PROJECT_ID:""},stdio:"ignore"});
const origin="http://localhost:3002";
let owner,cookie;
async function request(path,body,signal){return fetch(origin+path,{method:body===undefined?"GET":"POST",headers:{origin,"content-type":"application/json",...(cookie?{cookie}:{})},body:body===undefined?undefined:JSON.stringify(body),signal});}
try {
  let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch(origin+"/api/agents")).status===401;}catch{}if(ready)break;await pause(500);}assert.ok(ready,"Fixture app did not start; stop other Next dev servers first.");
  const signup=await request("/api/auth/sign-up/email",{name:"Chat API test",email:`dashboard-smoke-chat-${randomUUID()}@example.com`,password:randomUUID()+"Aa1!"});
  assert.equal(signup.status,200);owner=(await signup.json()).user.id;cookie=signup.headers.get("set-cookie").split(";")[0];
  assert.equal((await request("/api/dashboards",{name:"Chat fixture",icon:"layout",color:"#3455e9",template:"blank"})).status,201);
  const created=await request("/api/agents",{requestId:randomUUID(),name:"Chat fixture",avatar:"mochi",color:"#3455e9",provider:"platform-openai",instructions:"Be concise"});
  assert.equal(created.status,201);const data=await created.json();const agent=data.agent||data;
  assert.ok(agent.id);const path=`/api/agents/${agent.id}`;
  const first={requestId:randomUUID(),prompt:"Remember my first question"};
  const firstResponse=await request(path+"/chat",first);assert.equal(firstResponse.status,200);
  const firstEvents=await firstResponse.text();assert.match(firstEvents,/Fixture reply 1/);assert.match(firstEvents,/"type":"done"/);
  const initial=await (await request(path+"/history")).json();assert.equal(initial.messages.length,2);assert.equal(initial.messages[1].text,"Fixture reply 1");assert.equal(initial.messages[1].status,"complete");assert.equal(initial.messages[1].metadata.usage.totalTokens,18);
  assert.equal((await (await request(path+"/chat",first)).json()).replay,true);assert.equal(calls.length,1);
  await (await request(path+"/chat",{requestId:randomUUID(),prompt:"Continue"})).text();
  assert.equal(calls[1].input.length,3);assert.match(JSON.stringify(calls[1].input),/Fixture reply 1/);
  const reset=await (await request(path+"/history",{})).json();assert.notEqual(reset.conversationId,initial.conversationId);
  await (await request(path+"/chat",{requestId:randomUUID(),prompt:"Fresh context"})).text();assert.equal(calls[2].input.length,1);
  const controller=new AbortController();const response=await request(path+"/chat",{requestId:randomUUID(),prompt:"cancel-test"},controller.signal);
  const reader=response.body.getReader();let partial="";while(!partial.includes("Partial saved reply")){const {value,done}=await reader.read();assert.ok(!done);partial+=new TextDecoder().decode(value);}controller.abort();await reader.cancel().catch(()=>{});
  let history;for(let i=0;i<25;i++){history=await (await request(path+"/history")).json();if(history.messages.at(-1)?.status==="interrupted")break;await pause(500);}
  assert.equal(history.messages.at(-1).status,"interrupted");assert.equal(history.messages.at(-1).text,"Partial saved reply");assert.equal(history.messages.length,8);
  console.log("PASS: real SDK streaming saves assistant text/usage, reload restores history, retries execute once, DB-owned context persists/resets, and cancellation saves partial output.");
} finally {
  if(owner){await fetch(`http://127.0.0.1:4100/auth/admin/users/${encodeURIComponent(owner)}`,{method:"DELETE",headers:{"x-api-key":"dashboard-test-secret"}});await sql`DELETE FROM user_profiles WHERE id=${owner}`;}
  await sql.end();app.kill("SIGTERM");model.closeAllConnections();await new Promise(resolve=>model.close(resolve));
  console.log("Fixture app/model and temporary chat accounts removed.");
}
