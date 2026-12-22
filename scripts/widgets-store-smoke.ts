import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
async function main(){
  createRequire(`${process.cwd()}/package.json`)("@next/env").loadEnvConfig(process.cwd());
  const {db}=await import("../db");const {sql}=await import("drizzle-orm");
  const store=await import("../lib/widgets/store");const {beginChatRun,saveAssistant}=await import("../lib/chat/history");
  const owners=[`widget-test-${randomUUID()}`,`widget-test-${randomUUID()}`];
  try{
    for(const owner of owners)await db.execute(sql`INSERT INTO user_profiles(id,email,name) VALUES (${owner},${owner+"@example.com"},'Widget test')`);
    const [dashboard]=await db.execute(sql`INSERT INTO dashboards(owner_id,name,icon,color) VALUES (${owners[0]},'Widget test','layout','#3455e9') RETURNING id`);
    const [row]=await db.execute(sql`INSERT INTO ai_agents(owner_id,name,avatar,color,provider,connection_type,request_id) VALUES (${owners[0]},'Widget test','mochi','#3455e9','platform-openai','platform',${randomUUID()}::uuid) RETURNING id`);
    const agent={id:row.id as string,name:"Widget test",avatar:"mochi",color:"#3455e9",provider:"platform-openai",connectionType:"platform",instructions:"",createdAt:""} as import("../lib/agent-options").AgentDetails;
    const data:import("../lib/widgets/contracts").WidgetData={title:"Release progress",description:"Verified status",icon:"chart",kind:"metrics",summary:"",metrics:[{label:"Tasks complete",value:"12",change:"+3 this week"}],points:[],items:[],sources:[]};
    const schedule:import("../lib/widgets/contracts").WidgetSchedule={frequency:"none",timezone:"UTC",prompt:""};
    const designs:import("../lib/widgets/contracts").WidgetDesign[]=[{name:"Studio",style:"editorial",accent:"blue"},{name:"Focus",style:"spotlight",accent:"violet"}];
    async function suggest(target:string|null=null){const run=await beginChatRun(owners[0],agent,{requestId:randomUUID(),prompt:"Make a widget",responseStyle:"concise",browserPreferred:false});const proposal=await store.proposeWidget(owners[0],agent.id,run.runId,data,schedule,target);await saveAssistant(owners[0],run.runId,"Review this widget",{widgetProposals:[proposal]},"complete");return proposal;}
    const proposal=await suggest();
    await assert.rejects(store.designProposal(owners[0],agent.id,proposal.id,designs),{code:"WIDGET_CONSENT_REQUIRED"});
    await assert.rejects(store.selectDesign(owners[0],proposal.id,0),{code:"DESIGNS_NOT_READY"});
    await assert.rejects(store.getProposal(owners[1],proposal.id),{code:"WIDGET_PROPOSAL_NOT_FOUND"});
    await store.decideProposal(owners[0],proposal.id,"accept");await store.designProposal(owners[0],agent.id,proposal.id,designs);
    const [a,b]=await Promise.all([store.selectDesign(owners[0],proposal.id,0),store.selectDesign(owners[0],proposal.id,0)]);
    assert.equal(a.id,b.id);assert.equal(a.size,"medium");assert.deepEqual(Object.keys(a.layouts).sort(),["large","medium","small"]);
    assert.equal((await store.listWidgets(owners[0],agent.id)).length,1);assert.equal((await store.listWidgets(owners[0],undefined,String(dashboard.id)))[0].id,a.id);assert.equal((await store.listWidgets(owners[1])).length,0);
    await assert.rejects(store.resizeWidget(owners[1],a.id,"large"),{code:"WIDGET_NOT_FOUND"});
    assert.equal((await store.resizeWidget(owners[0],a.id,"small")).size,"small");assert.equal((await store.resizeWidget(owners[0],a.id,"large")).size,"large");
    const edit=await suggest(a.id),stale=await suggest(a.id);
    for(const p of [edit,stale]){await store.decideProposal(owners[0],p.id,"accept");await store.designProposal(owners[0],agent.id,p.id,designs);}
    const changed=await store.selectDesign(owners[0],edit.id,1);assert.equal(changed.id,a.id);assert.equal(changed.size,"large");assert.equal(changed.design.style,"spotlight");
    await assert.rejects(store.selectDesign(owners[0],stale.id,0),{code:"WIDGET_CHANGED"});
    await store.deleteWidget(owners[1],a.id);assert.ok(await store.getWidget(owners[0],a.id));
    await store.deleteWidget(owners[0],a.id);assert.equal((await store.listWidgets(owners[0])).length,0);
    await assert.rejects(store.selectDesign(owners[0],proposal.id,0),{code:"WIDGET_NOT_FOUND"});assert.equal((await store.getProposal(owners[0],proposal.id)).removed,true);
    const dismissed=await suggest();await store.decideProposal(owners[0],dismissed.id,"dismiss");await store.decideProposal(owners[0],dismissed.id,"accept");assert.equal((await store.getProposal(owners[0],dismissed.id)).status,"dismissed");
    console.log("PASS: widget approval gates, scoped ownership, duplicate selection, Medium default/all layouts, shared dashboard/chat data, resize, versioned edits, stale edit rejection, deletion and no resurrection.");
  }finally{for(const owner of owners)await db.execute(sql`DELETE FROM user_profiles WHERE id=${owner}`);await db.$client.end();console.log("Temporary widget records removed.");}
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Widget DB test failed");process.exitCode=1;});
