import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac,randomUUID } from "node:crypto";
import { ScriptedModel,assistantMessage,functionCall,modelResponse } from "@openai/agents/testing";
import { prepareAgentRun } from "../lib/agent-runtime/runner";
import { widgetDataSchema,designsSchema,scheduleSchema,sizeLayouts,type WidgetData,type WidgetProposal,reconcileProposal } from "../lib/widgets/contracts";
import { cronFor,verifyJobSignature } from "../lib/widgets/scheduling";
const data:WidgetData={title:"Weekly overview",description:"Your verified tasks",icon:"tasks",kind:"list",summary:"",metrics:[],points:[],items:[{label:"Ship release",detail:"Friday",done:false}],sources:[]};
test("widget contracts reject executable content, unsafe links, empty visualizations and duplicate layouts",()=>{
  assert.ok(widgetDataSchema.safeParse(data).success);
  for(const value of [{...data,html:"<script/>"},{...data,items:[]},{...data,kind:"chart",points:[{label:"Bad",value:-1}]},{...data,sources:[{title:"Unsafe",url:"javascript:alert(1)"}]}])assert.equal(widgetDataSchema.safeParse(value).success,false);
  assert.equal(designsSchema.safeParse([{name:"A",style:"soft",accent:"blue"},{name:"B",style:"soft",accent:"teal"}]).success,false);
  assert.equal(scheduleSchema.safeParse({frequency:"daily",timezone:"Mars",prompt:"Read my tasks"}).success,false);
  assert.equal(scheduleSchema.safeParse({frequency:"daily",timezone:"UTC",prompt:""}).success,false);
  assert.deepEqual(Object.keys(sizeLayouts),["small","medium","large"]);assert.ok(sizeLayouts.large.itemLimit>sizeLayouts.medium.itemLimit);
});
test("scheduled jobs require a valid fresh signature, and supported frequencies have bounded cron rules",()=>{
  const body='{"widgetId":"test"}',key="fixture-key",now=1_800_000_000_000,t=String(now/1000);
  const signature=createHmac("sha256",key).update(`${t}.${body}`).digest("hex");
  assert.equal(verifyJobSignature(body,`t=${t},v1=${signature}`,key,now),true);
  assert.equal(verifyJobSignature(body+"x",`t=${t},v1=${signature}`,key,now),false);
  assert.equal(verifyJobSignature(body,`t=${t},v1=${signature}`,key,now+301_000),false);
  assert.equal(verifyJobSignature(body,"t=bad,v1=00",key,now),false);
  assert.equal(cronFor("hourly"),"0 * * * *");assert.equal(cronFor("weekly"),"0 9 * * 1");
});
test("real SDK emits a structured widget suggestion instead of creating records without consent",async()=>{
  const id=randomUUID();const emitted:WidgetProposal[]=[];
  const proposal:WidgetProposal={id,agentId:"agent",status:"suggested",data,schedule:{frequency:"none",timezone:"UTC",prompt:""},designs:[],targetWidgetId:null,widgetId:null,expectedVersion:null,removed:false};
  const model=new ScriptedModel([modelResponse([functionCall("suggest_widget",{data,schedule:proposal.schedule,targetWidgetId:null},{callId:"suggest"})]),modelResponse([assistantMessage("Would you like this on your dashboard?")])]);
  const repository={proposeWidget:async()=>proposal} as unknown as typeof import("../lib/widgets/store");
  const run=await prepareAgentRun("owner",{id:"agent",name:"Luna",avatar:"mochi",color:"#3455e9",provider:"claude",connectionType:"subscription",instructions:"",createdAt:""},{messages:[{role:"user",content:"Summarize my tasks"}],responseStyle:"concise"},new AbortController().signal,{apps:null,browser:null,search:null,widgets:{runId:randomUUID(),store:repository,onProposal:value=>emitted.push(value)},connections:{resolve:async()=>({ownerId:"owner",provider:"claude",modelId:"fixture",transport:"sdk-model",model,capabilities:{tools:true,reasoning:false}})}});
  try{for await(const text of run.text())assert.ok(text);}finally{await run.close();}
  assert.equal(emitted.length,1);assert.equal(emitted[0].status,"suggested");assert.match(String(model.firstCall?.request.systemInstructions),/explicit approval|explicit.*approval|card enforces/);
});

test("historical chat props cannot reopen applied, dismissed or removed widget cards",()=>{
  const proposal={id:"same",status:"applied",removed:false} as WidgetProposal;
  assert.equal(reconcileProposal(proposal,{...proposal,status:"designed"}).status,"applied");
  assert.equal(reconcileProposal({...proposal,status:"dismissed"},{...proposal,status:"accepted"}).status,"dismissed");
  assert.equal(reconcileProposal({...proposal,removed:true},proposal).removed,true);
});
