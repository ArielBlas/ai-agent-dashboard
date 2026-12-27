import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ScriptedModel,modelResponse,functionCall,assistantMessage } from "@openai/agents/testing";
import { prepareAgentRun } from "../lib/agent-runtime/runner";
import type { AppToolDependencies } from "../lib/agent-runtime/app-tools";
import { appResult,appResponseFailed,safeAppData } from "../lib/apps/result";
import { buildAgentInstructions } from "../lib/agent-runtime/instructions";
import { apps } from "../lib/apps/catalog";
import type { AppCard,AppApproval } from "../lib/apps/contracts";
import type { AgentDetails } from "../lib/agent-options";
const agent:AgentDetails={id:randomUUID(),name:"Luna",avatar:"mochi",color:"#3455e9",provider:"claude",connectionType:"subscription",instructions:"",createdAt:new Date(0).toISOString()};
function fixture(readOnly=true){
  let connected=true;let decision:"pending"|"approved"|"denied"="approved";
  const log={verifies:0,executions:0,approvals:0,closed:0,cards:[] as AppCard[]};
  const deps:AppToolDependencies={pollMs:1,provider:{account:async(owner,id)=>{assert.equal(owner,"owner-a");log.verifies++;return connected?{id:"account-a",appId:id}:null;},search:async()=>[{slug:"GMAIL_TEST",name:"Gmail test",description:"Test action",inputSchema:{type:"object",properties:{query:{type:"string"}},required:["query"],additionalProperties:false},readOnly}],execute:async(owner,account,_def,args,signal)=>{assert.equal(owner,"owner-a");assert.equal(account.id,"account-a");assert.equal(signal.aborted,false);log.executions++;return {data:{messages:[{subject:"Weekly update",snippet:String(args.query)}]}};}},approvals:{request:async(_owner,_agent,_run,appId,toolName,args)=>{log.approvals++;return {id:randomUUID(),appId,toolName,arguments:args,expiresAt:new Date(Date.now()+1000).toISOString()};},decision:async()=>decision,close:async()=>{log.closed++;}},onCard:card=>log.cards.push(card),onApproval:()=>{}};
  return {deps,log,setConnected:(value:boolean)=>{connected=value;},setDecision:(value:typeof decision)=>{decision=value;}};
}
const search=()=>modelResponse([functionCall("find_app_tools",{appId:"gmail",query:"find emails"},{callId:"find"})]);
const execute=(args:Record<string,unknown>={query:"week"})=>modelResponse([functionCall("execute_app_tool",{appId:"gmail",toolSlug:"GMAIL_TEST",argumentsJson:JSON.stringify(args)},{callId:randomUUID()})]);
const done=()=>modelResponse([assistantMessage("Here are the verified results.")]);
async function prepare(model:ScriptedModel,deps:AppToolDependencies,signal=new AbortController().signal){return prepareAgentRun("owner-a",agent,{messages:[{role:"user",content:"Summarize my Gmail"}],responseStyle:"concise"},signal,{apps:deps,browser:null,search:null,connections:{resolve:async()=>({ownerId:"owner-a",provider:"claude",modelId:"fixture",transport:"sdk-model",model,capabilities:{tools:true,reasoning:false}})}});}
async function collect(run:Awaited<ReturnType<typeof prepare>>){try{let result="";for await(const delta of run.text())result+=delta;return result;}finally{await run.close();}}
test("catalog contains twenty unique supported app choices",()=>{assert.equal(apps.length,20);assert.equal(new Set(apps.map(app=>app.id)).size,20);for(const id of ["gmail","notion","slack"])assert.ok(apps.some(app=>app.id===id));});
test("missing connection emits a Connect card and never executes a provider action",async()=>{const f=fixture();f.setConnected(false);await collect(await prepare(new ScriptedModel([search(),done()]),f.deps));assert.equal(f.log.executions,0);assert.ok(f.log.cards.some(card=>card.status==="connection_required"&&card.appId==="gmail"));});
test("verified read operations return structured data cards without a write approval",async()=>{const f=fixture();const model=new ScriptedModel([search(),execute(),done()]);await collect(await prepare(model,f.deps));assert.equal(f.log.executions,1);assert.equal(f.log.approvals,0);assert.equal(f.log.verifies,2);const card=f.log.cards.find(card=>card.status==="success");assert.equal(card?.result?.rows?.[0].subject,"Weekly update");});
test("writes require approval and duplicate attempts do not execute twice",async()=>{const f=fixture(false);await collect(await prepare(new ScriptedModel([search(),execute(),execute(),done()]),f.deps));assert.equal(f.log.approvals,1);assert.equal(f.log.executions,1);assert.equal(f.log.closed,1);assert.ok(f.log.cards.some(card=>card.code==="WRITE_ALREADY_ATTEMPTED"));});
test("declined and unavailable approvals never execute writes",async()=>{for(const available of [true,false]){const f=fixture(false);f.setDecision("denied");if(!available)delete f.deps.onApproval;await collect(await prepare(new ScriptedModel([search(),execute(),done()]),f.deps));assert.equal(f.log.executions,0);}});
test("schema validation and undiscovered tools cannot reach MCP execution",async()=>{const f=fixture();await collect(await prepare(new ScriptedModel([execute(),search(),execute({wrong:1}),done()]),f.deps));assert.equal(f.log.executions,0);});
test("revocation between discovery and execution stops the action",async()=>{const f=fixture();let verified=0;f.deps.provider.account=async()=>++verified===1?{id:"account-a",appId:"gmail"}:null;await collect(await prepare(new ScriptedModel([search(),execute(),done()]),f.deps));assert.equal(f.log.executions,0);assert.ok(f.log.cards.some(card=>card.status==="connection_required"));});
test("provider failures update the running card, sanitize errors and block write retries",async()=>{const f=fixture(false);f.deps.provider.execute=async()=>{f.log.executions++;throw new Error("secret credential upstream");};await collect(await prepare(new ScriptedModel([search(),execute(),execute(),done()]),f.deps));assert.equal(f.log.executions,1);const running=f.log.cards.find(card=>card.status==="running");assert.ok(f.log.cards.some(card=>card.status==="error"&&card.id===running?.id));assert.doesNotMatch(JSON.stringify(f.log.cards),/secret credential/);});
test("cancellation during app approval cleans up without performing a write",async()=>{const f=fixture(false);const controller=new AbortController();f.setDecision("pending");f.deps.onApproval=()=>controller.abort();await assert.rejects(collect(await prepare(new ScriptedModel([search(),execute(),done()]),f.deps,controller.signal)));assert.equal(f.log.executions,0);assert.equal(f.log.closed,1);});
test("structured responses unwrap MCP data, exclude secrets and recognize provider failures",()=>{const result=appResult({content:[{type:"text",text:JSON.stringify({data:{messages:[{subject:"Hello",access_token:"hidden"}]}})}]});assert.equal(result.rows?.[0].subject,"Hello");assert.doesNotMatch(JSON.stringify(result),/hidden|access_token/);assert.deepEqual(safeAppData({authorization:"secret",title:"Safe"}),{title:"Safe"});assert.equal(appResponseFailed({content:[{type:"text",text:'{"successful":false,"error":"private upstream"}'}]}),true);assert.equal(appResponseFailed({data:{messages:[]}}),false);});
test("scheduled read-only tasks reject writes without showing or bypassing approvals",async()=>{const f=fixture(false);f.deps.readOnly=true;await collect(await prepare(new ScriptedModel([search(),execute(),done()]),f.deps));assert.equal(f.log.executions,0);assert.equal(f.log.approvals,0);assert.ok(f.log.cards.some(card=>card.code==="READ_ONLY_TASK"));});

test("send and publish instructions distinguish execution from drafts and require verified outcomes",()=>{
  const instructions=buildAgentInstructions(agent,["request_app_connection"],"concise");
  assert.match(instructions,/Sending and publishing are supported actions when the user requests them/);
  assert.match(instructions,/A request to draft, summarize or review does not authorize sending or publishing/);
  assert.match(instructions,/exact destination and content/);
  assert.match(instructions,/do not resend automatically/);
});
test("requested email sends and channel posts execute exact reviewed arguments once",async()=>{
  for(const action of [
    {appId:"gmail" as const,slug:"GMAIL_SEND_EMAIL",args:{to:"teammate@example.com",subject:"Update",body:"The release is ready."}},
    {appId:"slack" as const,slug:"SLACK_POST_MESSAGE",args:{channel:"C123",text:"The release is ready."}},
  ]){
    const f=fixture(false);let reviewed:unknown;let executed:unknown;
    f.deps.provider.search=async()=>[{slug:action.slug,name:action.slug,description:"Send requested content",readOnly:false,inputSchema:{type:"object",properties:Object.fromEntries(Object.keys(action.args).map(key=>[key,{type:"string"}])),required:Object.keys(action.args),additionalProperties:false}}];
    f.deps.onApproval=approval=>{assert.equal(f.log.executions,0);reviewed=approval.arguments;};
    f.deps.provider.execute=async(_owner,account,def,args)=>{assert.equal(account.appId,action.appId);assert.equal(def.slug,action.slug);executed=args;f.log.executions++;return {data:{id:"sent-123"}};};
    const discover=modelResponse([functionCall("find_app_tools",{appId:action.appId,query:"send or post requested message"},{callId:randomUUID()})]);
    const submit=()=>modelResponse([functionCall("execute_app_tool",{appId:action.appId,toolSlug:action.slug,argumentsJson:JSON.stringify(action.args)},{callId:randomUUID()})]);
    await collect(await prepare(new ScriptedModel([discover,submit(),submit(),done()]),f.deps));
    assert.deepEqual(reviewed,action.args);assert.deepEqual(executed,action.args);assert.equal(f.log.approvals,1);assert.equal(f.log.executions,1);
    assert.ok(f.log.cards.some(card=>card.status==="success"));
  }
});
