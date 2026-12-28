import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { z } from "zod";
import { arrange, cellSchema, initialCells, type Cell, type Appearance } from "./design";
import { designsSchema,sizeLayouts,widgetDataSchema,scheduleSchema,type WidgetData,type WidgetDesign,type WidgetProposal,type WidgetRecord,type WidgetSchedule,type WidgetSize } from "./contracts";
type Row=Record<string,unknown>;
const json=(value:unknown)=>JSON.stringify(value);
export function widgetDto(row:Row):WidgetRecord {
  return {appearance:row.appearance as import("./design").Appearance|null,cell:row.grid_cell as import("./design").Cell|null,id:String(row.id),agentId:String(row.agent_id),dashboardId:String(row.dashboard_id),data:row.data as WidgetData,design:row.design as WidgetDesign,size:row.size as WidgetSize,layouts:row.layouts as typeof sizeLayouts,schedule:row.schedule as WidgetSchedule,scheduleStatus:String(row.schedule_status),refreshStatus:row.refresh_status==="running"&&new Date(String(row.refresh_lease_expires_at))<new Date()?"error":String(row.refresh_status),error:row.error as string|null,dataUpdatedAt:new Date(String(row.data_updated_at)).toISOString(),updatedAt:new Date(String(row.updated_at)).toISOString(),version:Number(row.version)};
}
function proposalDto(row:Row):WidgetProposal{return {id:String(row.id),agentId:String(row.agent_id),status:row.status as WidgetProposal["status"],data:row.data as WidgetData,schedule:row.schedule as WidgetSchedule,designs:row.designs as WidgetDesign[],targetWidgetId:row.target_widget_id as string|null,widgetId:row.widget_id as string|null,expectedVersion:row.expected_version as number|null,removed:row.removed===true};}
export async function listWidgets(owner:string,agentId?:string,dashboardId?:string){
  const rows=await db.execute(sql`SELECT * FROM widgets WHERE owner_id=${owner} AND deleted_at IS NULL ${agentId?sql`AND agent_id=${agentId}::uuid`:sql``} ${dashboardId?sql`AND dashboard_id=${dashboardId}::uuid`:sql``} ORDER BY created_at DESC,id`);
  return rows.map(widgetDto);
}
export async function getWidget(owner:string,id:string,agentId?:string){
  const [row]=await db.execute(sql`SELECT * FROM widgets WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL ${agentId?sql`AND agent_id=${agentId}::uuid`:sql``}`);
  if(!row)throw new AgentRuntimeError("WIDGET_NOT_FOUND","Widget not found.",404);return widgetDto(row);
}
export async function getProposal(owner:string,id:string,agentId?:string){
  const [row]=await db.execute(sql`SELECT p.*,EXISTS(SELECT 1 FROM widgets w WHERE w.id=p.widget_id AND w.deleted_at IS NOT NULL) AS removed FROM widget_proposals p WHERE p.id=${id}::uuid AND p.owner_id=${owner} ${agentId?sql`AND p.agent_id=${agentId}::uuid`:sql``}`);
  if(!row)throw new AgentRuntimeError("WIDGET_PROPOSAL_NOT_FOUND","Widget suggestion not found.",404);return proposalDto(row);
}
export async function proposeWidget(owner:string,agentId:string,chatRunId:string,data:WidgetData,schedule:WidgetSchedule,targetWidgetId:string|null){
  const validated=widgetDataSchema.parse(data);scheduleSchema.parse(schedule);
  const target=targetWidgetId?await getWidget(owner,targetWidgetId,agentId):null;
  const rows=await db.execute(sql`INSERT INTO widget_proposals(owner_id,agent_id,chat_run_id,data,schedule,target_widget_id,expected_version)
    SELECT ${owner},${agentId}::uuid,r.id,${json(validated)}::jsonb,${json(schedule)}::jsonb,${target?.id??null}::uuid,${target?.version??null} FROM agent_chat_runs r WHERE r.id=${chatRunId}::uuid AND r.owner_id=${owner} AND r.agent_id=${agentId}::uuid AND r.status='running'
    ON CONFLICT(chat_run_id) DO NOTHING RETURNING id`);
  const [existing]=rows.length?rows:await db.execute(sql`SELECT id FROM widget_proposals WHERE chat_run_id=${chatRunId}::uuid AND owner_id=${owner} AND agent_id=${agentId}::uuid`);
  if(!existing)throw new AgentRuntimeError("CHAT_RUN_ENDED","Start a new chat request to suggest a widget.",409);
  return getProposal(owner,String(existing.id),agentId);
}
export async function decideProposal(owner:string,id:string,decision:"accept"|"dismiss"){
  await getProposal(owner,id);
  await db.execute(sql`UPDATE widget_proposals SET status=${decision==="accept"?"accepted":"dismissed"} WHERE id=${id}::uuid AND owner_id=${owner} AND ${decision==="accept"?sql`status='suggested'`:sql`status IN ('suggested','accepted','designed')`}`);
  return getProposal(owner,id);
}
export async function designProposal(owner:string,agentId:string,id:string,designs:WidgetDesign[]){
  designsSchema.parse(designs);const proposal=await getProposal(owner,id,agentId);
  if(!["accepted","designed"].includes(proposal.status))throw new AgentRuntimeError("WIDGET_CONSENT_REQUIRED","Ask the user to click Yes, show designs on the suggestion first.",409);
  await db.execute(sql`UPDATE widget_proposals SET designs=${json(designs)}::jsonb,status='designed' WHERE id=${id}::uuid AND owner_id=${owner} AND agent_id=${agentId}::uuid AND status='accepted'`);
  return getProposal(owner,id,agentId);
}
export async function selectDesign(owner:string,id:string,choice:number){
  if(!Number.isInteger(choice)||choice<0||choice>1)throw new AgentRuntimeError("INVALID_DESIGN","Choose one of the two designs.",400);
  const result=await db.transaction(async tx=>{
    const [p]=await tx.execute(sql`SELECT * FROM widget_proposals WHERE id=${id}::uuid AND owner_id=${owner} FOR UPDATE`);
    if(!p)throw new AgentRuntimeError("WIDGET_PROPOSAL_NOT_FOUND","Widget suggestion not found.",404);
    if(p.status==="applied")return String(p.widget_id);
    if(p.status!=="designed")throw new AgentRuntimeError("DESIGNS_NOT_READY","Approve the suggestion and generate designs first.",409);
    const designs=designsSchema.parse(p.designs);let widgetId:string;
    if(p.target_widget_id){
      const [row]=await tx.execute(sql`UPDATE widgets SET data=${json(p.data)}::jsonb,design=${json(designs[choice])}::jsonb,schedule=${json(p.schedule)}::jsonb,layouts=${json(sizeLayouts)}::jsonb,version=version+1,updated_at=now(),data_updated_at=now() WHERE id=${p.target_widget_id}::uuid AND owner_id=${owner} AND agent_id=${p.agent_id}::uuid AND version=${p.expected_version} AND deleted_at IS NULL RETURNING id`);
      if(!row)throw new AgentRuntimeError("WIDGET_CHANGED","This widget changed or was deleted. Ask the agent for a new edit proposal.",409);widgetId=String(row.id);
    }else{
      const [dashboard]=await tx.execute(sql`SELECT id FROM dashboards WHERE owner_id=${owner}`);
      if(!dashboard)throw new AgentRuntimeError("DASHBOARD_REQUIRED","Create a dashboard first.",409);
      const [row]=await tx.execute(sql`INSERT INTO widgets(owner_id,agent_id,dashboard_id,origin_proposal_id,data,design,layouts,schedule) VALUES (${owner},${p.agent_id}::uuid,${dashboard.id}::uuid,${id}::uuid,${json(p.data)}::jsonb,${json(designs[choice])}::jsonb,${json(sizeLayouts)}::jsonb,${json(p.schedule)}::jsonb) RETURNING id`);widgetId=String(row.id);
    }
    await tx.execute(sql`UPDATE widget_proposals SET widget_id=${widgetId}::uuid,status='applied' WHERE id=${id}::uuid AND owner_id=${owner}`);return widgetId;
  });
  return getWidget(owner,result);
}
export async function resizeWidget(owner:string,id:string,size:WidgetSize){
  return updateWidgetDesign(owner,id,{size});
}
export async function updateWidgetDesign(owner:string,id:string,input:{size?:WidgetSize;appearance?:Appearance|null}){
  await db.transaction(async tx=>{
    // Use the same lock order as dashboard layout saves; check locks after acquiring it.
    const [dashboard]=await tx.execute(sql`SELECT id FROM dashboards WHERE owner_id=${owner} FOR UPDATE`);
    if(!dashboard)throw new AgentRuntimeError("WIDGET_NOT_FOUND","Widget not found.",404);
    const rows=await tx.execute(sql`SELECT id,size,grid_cell FROM widgets WHERE dashboard_id=${dashboard.id}::uuid AND owner_id=${owner} AND deleted_at IS NULL ORDER BY created_at DESC,id FOR UPDATE`);
    const original=rows.find(row=>String(row.id)===id);
    if(!original)throw new AgentRuntimeError("WIDGET_NOT_FOUND","Widget not found.",404);
    if(input.size){
      if((original.grid_cell as Cell|null)?.locked)throw new AgentRuntimeError("WIDGET_LOCKED","Unlock this widget before resizing it.",409);
      const cells=initialCells(rows.map(row=>({id:String(row.id),size:String(row.size),cell:row.grid_cell as Cell|null})));
      const current=cells.find(cell=>cell.id===id)!;
      const w=input.size==='small'?4:input.size==='large'?12:6;
      const changed={...current,x:Math.min(current.x,12-w),w,h:input.size==='small'?3:input.size==='large'?7:5};
      for(const cell of z.array(cellSchema).parse(arrange(cells,changed)))await tx.execute(sql`UPDATE widgets SET grid_cell=${json(cell)}::jsonb,updated_at=now() WHERE id=${cell.id}::uuid AND owner_id=${owner}`);
      await tx.execute(sql`UPDATE widgets SET size=${input.size},updated_at=now() WHERE id=${id}::uuid AND owner_id=${owner}`);
    }
    if(input.appearance!==undefined)await tx.execute(sql`UPDATE widgets SET appearance=${json(input.appearance)}::jsonb,updated_at=now() WHERE id=${id}::uuid AND owner_id=${owner}`);
  });
  return getWidget(owner,id);
}
export async function deleteWidget(owner:string,id:string){
  // Tombstones stop delayed schedule deliveries and prevent old cards from recreating widgets.
  await db.execute(sql`UPDATE widgets SET deleted_at=now(),schedule_status='off',updated_at=now() WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL`);
}
export async function listRefreshHistory(owner:string,agentId?:string,dashboardId?:string){
  const rows=await db.execute(sql`SELECT r.*,w.data->>'title' AS title FROM widget_refresh_runs r JOIN widgets w ON w.id=r.widget_id WHERE w.owner_id=${owner} AND w.deleted_at IS NULL ${agentId?sql`AND w.agent_id=${agentId}::uuid`:sql``} ${dashboardId?sql`AND w.dashboard_id=${dashboardId}::uuid`:sql``} ORDER BY r.started_at DESC LIMIT 10`);
  return rows.map(row=>({id:String(row.id),widgetId:String(row.widget_id),title:String(row.title),status:String(row.status),startedAt:new Date(String(row.started_at)).toISOString(),finishedAt:row.finished_at?new Date(String(row.finished_at)).toISOString():null,error:row.error as string|null}));
}
