import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { AgentDetails } from "@/lib/agent-options";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import type { AgentChatInput } from "@/lib/agent-runtime/contracts";
import type { HistoryPage,MessageMetadata,SavedChatRequest,SavedMessage } from "./contracts";
type Row=Record<string,unknown>;
const json=(value:unknown)=>JSON.stringify(value);
function serialize(row:Row):SavedMessage {
  return {id:row.id as string,position:String(row.position),conversationId:row.conversation_id as string,requestId:row.request_id as string,role:row.role as SavedMessage["role"],text:row.content as string,status:row.status as SavedMessage["status"],createdAt:new Date(row.created_at as string).toISOString(),updatedAt:new Date(row.updated_at as string).toISOString(),metadata:row.metadata as MessageMetadata};
}
export async function ownedChatAgent(userId:string,agentId:string) {
  const rows=await db.execute(sql`SELECT id FROM ai_agents WHERE id=${agentId}::uuid AND owner_id=${userId}`);
  if(!rows.length)throw new AgentRuntimeError("NOT_FOUND","Agent not found.",404);
}
async function recoverExpired(userId:string,agentId:string) {
  await db.transaction(async tx=>{
    const rows=await tx.execute(sql`SELECT active_run_id FROM agent_chat_state WHERE agent_id=${agentId}::uuid AND owner_id=${userId} AND active_run_id IS NOT NULL AND lease_expires_at<now() FOR UPDATE`);
    if(!rows.length)return;
    const run=rows[0].active_run_id as string;
    await tx.execute(sql`UPDATE agent_chat_runs SET status='interrupted',finished_at=now() WHERE id=${run}::uuid AND owner_id=${userId} AND status='running'`);
    await tx.execute(sql`UPDATE agent_chat_messages SET status='interrupted',updated_at=now() WHERE run_id=${run}::uuid AND role='assistant' AND status='streaming'`);
    await tx.execute(sql`UPDATE agent_chat_state SET active_run_id=NULL,lease_expires_at=NULL WHERE agent_id=${agentId}::uuid AND owner_id=${userId}`);
  });
}
export async function loadHistory(userId:string,agentId:string,before:string|null=null):Promise<HistoryPage> {
  await ownedChatAgent(userId,agentId);await recoverExpired(userId,agentId);
  const rows=await db.execute(sql`SELECT m.*,r.request_id FROM agent_chat_messages m JOIN agent_chat_runs r ON r.id=m.run_id WHERE m.owner_id=${userId} AND m.agent_id=${agentId}::uuid ${before?sql`AND m.position<${before}::bigint`:sql``} ORDER BY m.position DESC LIMIT 11`);
  const page=rows.slice(0,10).map(serialize).reverse();
  const state=await db.execute(sql`SELECT conversation_id FROM agent_chat_state WHERE agent_id=${agentId}::uuid AND owner_id=${userId}`);
  return {messages:page,nextCursor:rows.length>10?page[0].position:null,conversationId:(state[0]?.conversation_id as string|null)??null};
}
export async function resetConversation(userId:string,agentId:string) {
  await ownedChatAgent(userId,agentId);
  return db.transaction(async tx=>{
    await tx.execute(sql`INSERT INTO agent_chat_state(agent_id,owner_id) VALUES (${agentId}::uuid,${userId}) ON CONFLICT DO NOTHING`);
    await tx.execute(sql`SELECT agent_id FROM agent_chat_state WHERE agent_id=${agentId}::uuid AND owner_id=${userId} FOR UPDATE`);
    const id=randomUUID();await tx.execute(sql`INSERT INTO agent_conversations(id,owner_id,agent_id) VALUES (${id}::uuid,${userId},${agentId}::uuid)`);
    await tx.execute(sql`UPDATE agent_chat_state SET conversation_id=${id}::uuid WHERE agent_id=${agentId}::uuid AND owner_id=${userId}`);
    return id;
  });
}
export async function runMessages(userId:string,runId:string) {
  const rows=await db.execute(sql`SELECT m.*,r.request_id FROM agent_chat_messages m JOIN agent_chat_runs r ON r.id=m.run_id WHERE m.run_id=${runId}::uuid AND m.owner_id=${userId} ORDER BY m.position`);
  return rows.map(serialize);
}
export async function beginChatRun(userId:string,agent:AgentDetails,input:SavedChatRequest) {
  await ownedChatAgent(userId,agent.id);await recoverExpired(userId,agent.id);
  const result=await db.transaction(async tx=>{
    await tx.execute(sql`INSERT INTO agent_chat_state(agent_id,owner_id) VALUES (${agent.id}::uuid,${userId}) ON CONFLICT DO NOTHING`);
    const [state]=await tx.execute(sql`SELECT * FROM agent_chat_state WHERE agent_id=${agent.id}::uuid AND owner_id=${userId} FOR UPDATE`);
    const previous=await tx.execute(sql`SELECT * FROM agent_chat_runs WHERE owner_id=${userId} AND agent_id=${agent.id}::uuid AND request_id=${input.requestId}::uuid`);
    if(previous.length){const row=previous[0];if(row.prompt!==input.prompt||row.response_style!==input.responseStyle||row.browser_preferred!==input.browserPreferred||(row.widget_proposal_id??undefined)!==input.widgetProposalId||(row.widget_context_id??undefined)!==input.widgetContextId||(row.user_timezone??undefined)!==input.timezone)throw new AgentRuntimeError("REQUEST_CONFLICT","This request ID belongs to a different prompt.",409);return {runId:row.id as string,conversationId:row.conversation_id as string,replay:true,status:row.status as string};}
    if(state.active_run_id)throw new AgentRuntimeError("CHAT_BUSY","This agent’s previous reply is still running or stopping. Please retry shortly.",409);
    const conversationId=(state.conversation_id as string|null)||randomUUID();
    if(!state.conversation_id)await tx.execute(sql`INSERT INTO agent_conversations(id,owner_id,agent_id,title) VALUES (${conversationId}::uuid,${userId},${agent.id}::uuid,${input.prompt.slice(0,80)})`);
    const runId=randomUUID();
    await tx.execute(sql`INSERT INTO agent_chat_runs(id,request_id,owner_id,agent_id,conversation_id,prompt,response_style,browser_preferred,widget_proposal_id,widget_context_id,user_timezone,agent_snapshot) VALUES (${runId}::uuid,${input.requestId}::uuid,${userId},${agent.id}::uuid,${conversationId}::uuid,${input.prompt},${input.responseStyle},${input.browserPreferred},${input.widgetProposalId??null}::uuid,${input.widgetContextId??null}::uuid,${input.timezone??null},${json({name:agent.name,avatar:agent.avatar,color:agent.color,instructions:agent.instructions,provider:agent.provider})}::jsonb)`);
    await tx.execute(sql`INSERT INTO agent_chat_messages(owner_id,agent_id,conversation_id,run_id,role,content,status,metadata) VALUES (${userId},${agent.id}::uuid,${conversationId}::uuid,${runId}::uuid,'user',${input.prompt},'complete',${json({responseStyle:input.responseStyle,widgetProposalId:input.widgetProposalId,widgetContextId:input.widgetContextId})}::jsonb),(${userId},${agent.id}::uuid,${conversationId}::uuid,${runId}::uuid,'assistant','','streaming','{}')`);
    await tx.execute(sql`UPDATE agent_chat_state SET conversation_id=${conversationId}::uuid,active_run_id=${runId}::uuid,lease_expires_at=now()+interval '8 minutes' WHERE agent_id=${agent.id}::uuid AND owner_id=${userId}`);
    await tx.execute(sql`UPDATE agent_conversations SET updated_at=now(),title=CASE WHEN title='New conversation' THEN ${input.prompt.slice(0,80)} ELSE title END WHERE id=${conversationId}::uuid AND owner_id=${userId}`);
    return {runId,conversationId,replay:false,status:"running"};
  });
  return {...result,messages:await runMessages(userId,result.runId)};
}
export async function savedContext(userId:string,agentId:string,conversationId:string,prompt:string):Promise<AgentChatInput["messages"]> {
  const rows=await db.execute(sql`SELECT m.role,m.content FROM agent_chat_messages m JOIN agent_chat_runs r ON r.id=m.run_id WHERE m.owner_id=${userId} AND m.agent_id=${agentId}::uuid AND m.conversation_id=${conversationId}::uuid AND r.status='complete' ORDER BY m.position DESC LIMIT 40`);
  const ordered=rows.reverse();const pairs:AgentChatInput["messages"][]=[];
  for(let i=0;i<ordered.length-1;i++)if(ordered[i].role==="user"&&ordered[i+1].role==="assistant"){pairs.push([{role:"user",content:String(ordered[i].content).slice(0,6000)},{role:"assistant",content:String(ordered[++i].content).slice(0,6000)}]);}
  let size=prompt.length;const selected:AgentChatInput["messages"]=[];
  for(const pair of pairs.reverse()){const count=pair.reduce((n,item)=>n+item.content.length,0);if(size+count>60_000||selected.length+2>38)break;selected.unshift(...pair);size+=count;}
  return [...selected,{role:"user",content:prompt}];
}
export async function saveAssistant(userId:string,runId:string,text:string,metadata:MessageMetadata,status:"streaming"|"complete"|"error"|"interrupted"="streaming") {
  await db.transaction(async tx=>{
    const rows=await tx.execute(sql`UPDATE agent_chat_runs SET status=${status==="streaming"?"running":status},finished_at=CASE WHEN ${status}='streaming' THEN NULL ELSE now() END WHERE id=${runId}::uuid AND owner_id=${userId} AND status='running' RETURNING agent_id,conversation_id`);
    if(!rows.length)throw new AgentRuntimeError("CHAT_RUN_ENDED","This reply has already ended. Reload the saved conversation.",409);
    await tx.execute(sql`UPDATE agent_chat_messages SET content=${text},metadata=${json(metadata)}::jsonb,status=${status},updated_at=now() WHERE run_id=${runId}::uuid AND owner_id=${userId} AND role='assistant'`);
    if(status!=="streaming"){
      await tx.execute(sql`UPDATE agent_chat_state SET active_run_id=NULL,lease_expires_at=NULL WHERE owner_id=${userId} AND active_run_id=${runId}::uuid`);
      await tx.execute(sql`UPDATE agent_conversations SET updated_at=now() WHERE id=${rows[0].conversation_id}::uuid AND owner_id=${userId}`);
    }
  });
}
