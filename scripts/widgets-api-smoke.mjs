// Real Next/SDK/Postgres with loopback model and Jobs fixtures; no paid calls.
import assert from "node:assert/strict";
import { randomUUID,createHmac } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
const require=createRequire(import.meta.url);require("@next/env").loadEnvConfig(process.cwd());
const sql=require("postgres")(process.env.DATABASE_URL,{max:1,prepare:false});
const designs=[{name:"Cobalt studio",style:"editorial",accent:"blue"},{name:"Violet spotlight",style:"spotlight",accent:"violet"}];
const sample={title:"Weekly momentum",description:"Fixture data · tasks completed this week",kind:"chart",icon:"chart",summary:"",metrics:[],points:[{label:"Mon",value:8},{label:"Tue",value:13},{label:"Wed",value:17},{label:"Thu",value:12},{label:"Fri",value:22}],items:[],sources:[]};
const timing={frequency:"twice_daily",timezone:"UTC",startDate:"2026-01-01",time:"08:00",secondTime:"18:00",weekdays:[1]};
const schedule={frequency:"daily",timezone:"UTC",prompt:"Read the current task completion counts and update the chart."};
let slowTask=false;let failRefresh=false;let modelCalls=0;const schedules=[];
async function body(req){let raw="";for await(const chunk of req)raw+=chunk;return raw?JSON.parse(raw):{};}
const model=createServer(async(req,res)=>{
  const input=await body(req);modelCalls++;const last=input.input.at(-1);const text=JSON.stringify(last);let call;
  if(last.role==="user"){
    const edit=text.match(/edit-widget-fixture:([a-f0-9-]{36})/)||text.match(/user selected widget ([a-f0-9-]{36})/);const proposal=text.match(/(?:design-fixture:|suggestion )([a-f0-9-]{36})/);
    if(text.includes("schedule-fixture"))call={name:"suggest_schedule",arguments:{title:"Daily briefing",prompt:"Prepare a useful read-only briefing.",timing,allowBrowser:false,widgetId:null}};
    else if(text.includes("Refresh this saved widget")&&!failRefresh)call={name:"publish_widget_data",arguments:{data:{...sample,points:sample.points.map(point=>({...point,value:point.value+10}))}}};
    else if(proposal)call={name:"design_widget",arguments:{proposalId:proposal[1],designs}};
    else if(edit||text.includes("widget-fixture"))call={name:"suggest_widget",arguments:{data:edit?{...sample,title:"Updated weekly momentum"}:sample,schedule,targetWidgetId:edit?.[1]??null}};
  }
  if(slowTask&&text.includes("Execute this user-confirmed scheduled task"))await pause(6000);
  const item=call?{id:`fc_${modelCalls}`,call_id:`call_${modelCalls}`,type:"function_call",name:call.name,arguments:JSON.stringify(call.arguments),status:"completed"}:{id:`msg_${modelCalls}`,type:"message",role:"assistant",status:"completed",content:[{type:"output_text",text:"Your request is ready. Review the details below.",annotations:[]}]};
  const response={id:`resp_${modelCalls}`,object:"response",created_at:1,status:"completed",model:"fixture-model",output:[item],usage:{input_tokens:20,output_tokens:10,total_tokens:30,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:0}}};
  res.writeHead(200,{"content-type":"text/event-stream"});const emit=event=>res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  emit({type:"response.created",response:{...response,status:"in_progress",output:[]}});
  emit({type:"response.output_item.added",output_index:0,item:call?{...item,status:"in_progress",arguments:""}:{...item,status:"in_progress",content:[]}});
  if(call){emit({type:"response.function_call_arguments.delta",output_index:0,item_id:item.id,delta:item.arguments});emit({type:"response.function_call_arguments.done",output_index:0,item_id:item.id,arguments:item.arguments});emit({type:"response.output_item.done",output_index:0,item});}
  else emit({type:"response.output_text.delta",output_index:0,item_id:item.id,content_index:0,delta:item.content[0].text});
  emit({type:"response.completed",response});res.end();
});
const jobs=createServer(async(req,res)=>{
  const data=await body(req);res.setHeader("content-type","application/json");
  const id=req.url.split("/").at(-1);
  if(req.method==="POST"){const entry={...data,id:randomUUID()};schedules.push(entry);res.end(JSON.stringify(entry));}
  else if(req.method==="PATCH"){const entry=schedules.find(item=>item.id===id);Object.assign(entry,data);res.end(JSON.stringify(entry));}
  else if(req.method==="DELETE"){const index=schedules.findIndex(item=>item.id===id);if(index>=0)schedules.splice(index,1);res.end("{}");}
  else res.end(JSON.stringify({schedules}));
});
await Promise.all([new Promise(resolve=>model.listen(4200,"127.0.0.1",resolve)),new Promise(resolve=>jobs.listen(4201,"127.0.0.1",resolve))]);
const app=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--port","3002"],{env:{...process.env,AUTH_URL:"http://127.0.0.1:4100/auth",AUTH_PUBLISHABLE_KEY:"dashboard-test-key",AUTH_SECRET_KEY:"dashboard-test-secret",OPENAI_API_KEY:"loopback-only",OPENAI_BASE_URL:"http://127.0.0.1:4200/v1",OPENAI_AGENT_MODEL:"fixture-model",OPENAI_WEB_SEARCH_ENABLED:"false",BROWSERBASE_API_KEY:"",BROWSERBASE_PROJECT_ID:"",JOBS_API_URL:"http://127.0.0.1:4201",JOBS_API_KEY:"jobs-fixture-key",APP_URL:"https://widgets.example.test"},stdio:"ignore"});
const origin="http://localhost:3002";let owner,cookie,agent;
async function request(path,data,method=data===undefined?"GET":"POST",headers={}){return fetch(origin+path,{method,headers:{origin,"content-type":"application/json",...(cookie?{cookie}:{}),...headers},body:data===undefined?undefined:JSON.stringify(data)});}
async function turn(prompt,options={}){const response=await request(`/api/agents/${agent.id}/chat`,{requestId:randomUUID(),prompt,...options});const raw=await response.text();assert.equal(response.status,200,raw);const events=raw.split("\n\n").filter(part=>part.startsWith("data: ")).map(part=>JSON.parse(part.slice(6)));assert.ok(events.some(event=>event.type==="done"),raw);return events.find(event=>event.type==="widget_proposal")?.proposal||events.find(event=>event.type==="schedule_proposal")?.task;}
try{
  let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(origin+"/api/agents")).status===401;}catch{}if(ready)break;await pause(500);}assert.ok(ready,"Stop other Next dev servers and start auth-test-server.mjs first.");
  const email=`dashboard-smoke-widget-${randomUUID()}@example.com`;
  const signup=await request("/api/auth/sign-up/email",{name:"Widget Studio",email,password:"Fixture-password-2026!"});assert.equal(signup.status,200);owner=(await signup.json()).user.id;cookie=signup.headers.get("set-cookie").split(";")[0];
  await request("/api/dashboards",{name:"Studio workspace",icon:"layout",color:"#3455e9",template:"blank"});
  const created=await request("/api/agents",{requestId:randomUUID(),name:"Luna",avatar:"mochi",color:"#3455e9",provider:"platform-openai",instructions:"Be concise"});agent=(await created.json()).agent;assert.ok(agent.id);
  assert.equal((await fetch(origin+`/api/schedules?agentId=${agent.id}`)).status,401);
  const regular=await turn("schedule-fixture: schedule a twice-daily briefing");assert.equal(regular.enabled,false);assert.equal(schedules.length,0);
  const regularPath=`/api/schedules/${regular.id}`;
  assert.equal((await request(regularPath,{action:"confirm",revision:regular.revision,input:{title:regular.title,prompt:regular.prompt,timing,allowBrowser:false,widgetId:null}},"POST",{origin:"https://bad.example"})).status,403);
  const confirmed=await (await request(regularPath,{action:"confirm",revision:regular.revision,input:{title:regular.title,prompt:regular.prompt,timing,allowBrowser:false,widgetId:null}})).json();assert.equal(confirmed.task.status,"active");assert.equal(schedules[0].cron,"0 8,18 * * *");
  async function deliver(taskId,revision,runId=randomUUID()) {const payload={taskId,revision};const stamp=String(Math.floor(Date.now()/1000));const sig=createHmac('sha256','jobs-fixture-key').update(`${stamp}.${JSON.stringify(payload)}`).digest('hex');return request('/api/schedules/execute',payload,'POST',{'x-cloudhike-signature':`t=${stamp},v1=${sig}`,'x-cloudhike-run-id':runId});}
  const regularDelivery=randomUUID();assert.equal((await (await deliver(regular.id,confirmed.task.revision,regularDelivery)).json()).status,'complete');const afterRegular=modelCalls;
  assert.equal((await (await deliver(regular.id,confirmed.task.revision,regularDelivery)).json()).status,'already_handled');assert.equal((await (await deliver(regular.id,confirmed.task.revision)).json()).status,'already_handled');assert.equal(modelCalls,afterRegular);
  const paused=await (await request(regularPath,{action:'toggle',revision:confirmed.task.revision,enabled:false})).json();assert.equal(paused.task.enabled,false);assert.equal(schedules[0].enabled,false);
  assert.equal((await (await deliver(regular.id,confirmed.task.revision)).json()).status,'skipped');
  const resumed=await (await request(regularPath,{action:'toggle',revision:paused.task.revision,enabled:true})).json();assert.equal(resumed.task.status,'active');assert.equal(schedules.length,1);
  slowTask=true;const inFlight=deliver(regular.id,resumed.task.revision);
  for(let attempt=0;attempt<30;attempt++){const current=await (await request(`/api/schedules?agentId=${agent.id}`)).json();if(current.runs.some(run=>run.taskId===regular.id&&run.status==='running'))break;await pause(300);}
  const pausedRunning=await (await request(regularPath,{action:'toggle',revision:resumed.task.revision,enabled:false})).json();
  const enabledAgain=await (await request(regularPath,{action:'toggle',revision:pausedRunning.task.revision,enabled:true})).json();await inFlight;slowTask=false;
  const afterCancellation=await (await request(regularPath)).json();assert.equal(afterCancellation.task.enabled,true);assert.equal(afterCancellation.task.revision,enabledAgain.task.revision);assert.equal(afterCancellation.task.status,'active');
  await request(regularPath,{action:'toggle',revision:enabledAgain.task.revision,enabled:false});
  const baseline=schedules.length;
  const taskHistory=await (await request(`/api/schedules?agentId=${agent.id}`)).json();assert.ok(taskHistory.runs.some(run=>run.result?.answer));
  const suggestion=await turn("widget-fixture: create a daily task chart");assert.equal(suggestion.status,"suggested");
  const proposalPath=`/api/widgets/proposals/${suggestion.id}`;
  assert.equal((await request(proposalPath,{action:"select",choice:0})).status,409);
  assert.equal((await request(proposalPath,{action:"accept"},"POST",{origin:"https://bad.example"})).status,403);
  assert.equal((await request(proposalPath,{action:"accept"})).status,200);
  const designed=await turn("Yes, show me two widget designs.",{widgetProposalId:suggestion.id});assert.equal(designed.designs.length,2);
  const saved=await (await request(proposalPath,{action:"select",choice:1,automaticUpdates:true,timing})).json();assert.ok(saved.widget,saved.message);assert.equal(saved.widget.size,"medium");assert.equal(saved.widget.scheduleStatus,"active");assert.equal(schedules.length,baseline+1);
  assert.deepEqual(Object.keys(saved.widget.layouts).sort(),["large","medium","small"]);
  assert.equal((await (await request(proposalPath,{action:"select",choice:1,automaticUpdates:true,timing})).json()).widget.id,saved.widget.id);assert.equal(schedules.length,baseline+1);
  const widgetPath=`/api/widgets/${saved.widget.id}`;
  for(const size of ["small","large","medium"]){const changed=await (await request(widgetPath,{size},"PATCH")).json();assert.equal(changed.widget.size,size);}
  const refresh=await request(widgetPath,{action:"refresh"});assert.equal(refresh.status,200,await refresh.clone().text());assert.equal((await refresh.json()).widget.data.points[0].value,18);
  const taskList=await (await request(`/api/schedules?agentId=${agent.id}`)).json();const widgetTask=taskList.tasks.find(task=>task.widgetId===saved.widget.id);assert.ok(widgetTask);
  const id=randomUUID(),jobBody={taskId:widgetTask.id,revision:widgetTask.revision},t=String(Math.floor(Date.now()/1000));
  const signature=createHmac("sha256","jobs-fixture-key").update(`${t}.${JSON.stringify(jobBody)}`).digest("hex");
  const headers={"x-cloudhike-signature":`t=${t},v1=${signature}`,"x-cloudhike-run-id":id};
  assert.equal((await request("/api/schedules/execute",jobBody)).status,401);
  const delivered=await request("/api/schedules/execute",jobBody,"POST",headers);assert.equal(delivered.status,200,await delivered.clone().text());const before=modelCalls;
  assert.equal((await (await request("/api/schedules/execute",jobBody,"POST",headers)).json()).status,"already_handled");assert.equal(modelCalls,before);
  failRefresh=true;
  const prior=await (await request(widgetPath)).json();
  assert.equal((await request(widgetPath,{action:"refresh"})).status,503);
  const retained=await (await request(widgetPath)).json();assert.deepEqual(retained.widget.data,prior.widget.data);assert.equal(retained.widget.dataUpdatedAt,prior.widget.dataUpdatedAt);assert.equal(retained.widget.refreshStatus,"error");
  failRefresh=false;
  const edit=await turn("Edit this widget.",{widgetContextId:saved.widget.id});await request(`/api/widgets/proposals/${edit.id}`,{action:"accept"});await turn("Yes, show me two widget designs.",{widgetProposalId:edit.id});
  const edited=await (await request(`/api/widgets/proposals/${edit.id}`,{action:"select",choice:0,automaticUpdates:true,timing})).json();assert.equal(edited.widget.id,saved.widget.id);assert.equal(edited.widget.data.title,"Updated weekly momentum");assert.equal(schedules.length,baseline+1);
  const dashboardWidgets=await (await request(`/api/widgets?dashboardId=${saved.widget.dashboardId}`)).json(),chatWidgets=await (await request(`/api/widgets?agentId=${agent.id}`)).json();assert.deepEqual(dashboardWidgets.widgets,chatWidgets.widgets);assert.ok(chatWidgets.runs.length>=3);assert.ok(chatWidgets.runs.some(run=>run.status==="error"));
  const history=await (await request(`/api/agents/${agent.id}/history`)).json();assert.ok(history.messages.some(message=>message.metadata.widgetProposals?.length));
  console.log("PASS: real SDK widget suggestions/design cards, consent, default sizes, authenticated mutations, schedule creation, signed refresh/deduplication, failure data retention, agent edits and shared persisted dashboard/chat data.");
  const appearance={background:{mode:'gradient',color:'#ffffff',second:'#ddeaff',image:''},radius:24,padding:20,shadow:'soft',border:'#e1e7f2',text:'#253550',fontSize:14,font:'inherit',align:'left',title:true,icon:true,updated:true,italic:false};
  assert.equal((await request(widgetPath,{appearance},'PATCH')).status,200);assert.deepEqual((await (await request(widgetPath)).json()).widget.appearance,appearance);
  const cell={id:saved.widget.id,x:2,y:3,w:4,h:5,locked:true};assert.equal((await request('/api/dashboard-design',{cells:[cell],background:appearance.background},'PATCH')).status,200);
  assert.deepEqual((await (await request(widgetPath)).json()).widget.cell,cell);assert.equal((await request(widgetPath,{size:'large'},'PATCH')).status,409);
  assert.deepEqual((await (await request('/api/dashboard-design')).json()).background,appearance.background);
  // Invalid snapshots must roll back appearance and background as well as layout.
  const changedAppearance={...appearance,radius:32};
  const stale=await request('/api/dashboard-design',{cells:[],widget:{id:saved.widget.id,appearance:changedAppearance},background:{...appearance.background,color:'#112233'}},'PATCH');
  assert.equal(stale.status,409);assert.equal((await stale.json()).code,'LAYOUT_CHANGED');
  assert.deepEqual((await (await request(widgetPath)).json()).widget.appearance,appearance);
  assert.deepEqual((await (await request('/api/dashboard-design')).json()).background,appearance.background);
  const blocked=await request('/api/dashboard-design',{cells:[{...cell,x:3}],widget:{id:saved.widget.id,appearance:changedAppearance}},'PATCH');
  assert.equal(blocked.status,409);assert.equal((await blocked.json()).code,'WIDGET_LOCKED');
  assert.deepEqual((await (await request(widgetPath)).json()).widget.cell,cell);
  assert.equal((await request('/api/dashboard-design',{cells:[cell],widget:{id:randomUUID(),appearance}},'PATCH')).status,404);
  assert.equal((await request('/api/dashboard-design',{cells:[cell],widget:{id:saved.widget.id,appearance:changedAppearance}},'PATCH',{origin:'https://bad.example'})).status,403);
  const unlocked={...cell,x:3,locked:false};
  assert.equal((await request('/api/dashboard-design',{cells:[unlocked],widget:{id:saved.widget.id,appearance:changedAppearance}},'PATCH')).status,200);
  const updatedDesign=(await (await request(widgetPath)).json()).widget;
  assert.deepEqual(updatedDesign.cell,unlocked);assert.deepEqual(updatedDesign.appearance,changedAppearance);
  assert.equal((await request(widgetPath,{size:'large'},'PATCH')).status,200);
  const resized=(await (await request(widgetPath)).json()).widget;assert.equal(resized.size,'large');assert.equal(resized.cell.w,12);assert.equal(resized.cell.h,7);
  const duplicate=await (await request(widgetPath,{action:'duplicate'})).json();assert.ok(duplicate.widget.id!==saved.widget.id);assert.equal(duplicate.widget.schedule.frequency,'none');
  const conflict=await request('/api/dashboard-design',{cells:[{...resized.cell,locked:true},{...resized.cell,id:duplicate.widget.id,locked:true}]},'PATCH');
  assert.equal(conflict.status,409);assert.equal((await conflict.json()).code,'LOCKED_WIDGET_OVERLAP');
  assert.deepEqual((await (await request(widgetPath)).json()).widget.cell,resized.cell);
  await request(`/api/widgets/${duplicate.widget.id}`,undefined,'DELETE');
  assert.equal((await request(widgetPath,{appearance:null},'PATCH')).status,200);assert.equal((await (await request(widgetPath)).json()).widget.appearance,null);
  console.log('PASS: persisted appearance, snapped layout, atomic rollback, lock enforcement, dashboard background, duplication without schedules and design reset.');
  if(process.env.WIDGET_VISUAL==="1"){
    console.log(`VISUAL_READY email=${email} agent=${agent.id} url=${origin} close=/tmp/finish-widget-visual`);
    for(let i=0;i<600&&!existsSync("/tmp/finish-widget-visual");i++)await pause(1000);
  }
  assert.equal((await request(widgetPath,undefined,"DELETE")).status,200);assert.equal(schedules.length,baseline);assert.equal((await (await request("/api/widgets")).json()).widgets.length,0);
}finally{
  if(owner){await fetch(`http://127.0.0.1:4100/auth/admin/users/${encodeURIComponent(owner)}`,{method:"DELETE",headers:{"x-api-key":"dashboard-test-secret"}});await sql`DELETE FROM user_profiles WHERE id=${owner}`;}
  await sql.end();app.kill("SIGTERM");model.closeAllConnections();jobs.closeAllConnections();await Promise.all([new Promise(resolve=>model.close(resolve)),new Promise(resolve=>jobs.close(resolve))]);console.log("Temporary widget fixtures and database records removed.");
}
