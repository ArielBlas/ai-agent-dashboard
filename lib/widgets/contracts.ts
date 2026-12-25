import { z } from "zod";

export const widgetSize = z.enum(["small", "medium", "large"]);
export type WidgetSize = z.infer<typeof widgetSize>;
export const widgetDataSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().max(240),
  kind: z.enum(["metrics", "chart", "list", "summary"]),
  icon: z.enum(["sparkles", "chart", "calendar", "mail", "tasks", "globe", "github", "slack", "notion"]),
  summary: z.string().max(1800),
  metrics: z.array(z.object({ label: z.string().max(50), value: z.string().max(80), change: z.string().max(60) }).strict()).max(6),
  points: z.array(z.object({ label: z.string().max(40), value: z.number().finite().min(0).max(1e12) }).strict()).max(24),
  items: z.array(z.object({ label: z.string().max(180), detail: z.string().max(240), done: z.boolean() }).strict()).max(20),
  sources: z.array(z.object({ title: z.string().max(100), url: z.string().url().max(2000).refine(value => {const u=new URL(value);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password;}) }).strict()).max(8),
}).strict().superRefine((data,ctx)=>{
  if ((data.kind==="metrics"&&!data.metrics.length)||(data.kind==="chart"&&!data.points.length)||(data.kind==="list"&&!data.items.length)||(data.kind==="summary"&&!data.summary.trim()))ctx.addIssue({code:"custom",message:"Include real data for the selected widget type."});
});
export const designSchema = z.object({
  name:z.string().trim().min(1).max(50),
  style:z.enum(["editorial","spotlight","soft","outline"]),
  accent:z.enum(["blue","violet","teal","orange","rose","slate"]),
}).strict();
export const designsSchema=z.array(designSchema).length(2).refine(value=>value[0].style!==value[1].style,"Provide two distinct layouts.");
export const scheduleSchema=z.object({
  frequency:z.enum(["none","once","hourly","twice_daily","daily","weekly","monthly"]),
  timezone:z.string().max(80).refine(value=>{try{new Intl.DateTimeFormat("en",{timeZone:value});return true;}catch{return false;}},"Use an IANA timezone."),
  prompt:z.string().max(3000),
}).strict().refine(value=>value.frequency==="none"||value.prompt.trim().length>0,"A refresh task is required.");
export type WidgetData=z.infer<typeof widgetDataSchema>;
export type WidgetDesign=z.infer<typeof designSchema>;
export type WidgetSchedule=z.infer<typeof scheduleSchema>;
export const sizeLayouts={small:{metricLimit:1,itemLimit:3,chartHeight:80},medium:{metricLimit:3,itemLimit:5,chartHeight:124},large:{metricLimit:6,itemLimit:20,chartHeight:180}} as const;
export type WidgetRecord={appearance?:import("./design").Appearance|null;cell?:import("./design").Cell|null;id:string;agentId:string;dashboardId:string;data:WidgetData;design:WidgetDesign;size:WidgetSize;layouts:typeof sizeLayouts;schedule:WidgetSchedule;scheduleStatus:string;refreshStatus:string;error:string|null;dataUpdatedAt:string;updatedAt:string;version:number};
export type WidgetProposal={id:string;agentId:string;status:"suggested"|"accepted"|"designed"|"applied"|"dismissed";data:WidgetData;schedule:WidgetSchedule;designs:WidgetDesign[];targetWidgetId:string|null;widgetId:string|null;expectedVersion:number|null;removed:boolean};
// Historical chat snapshots must not roll a reviewed card back to an earlier phase.
export function reconcileProposal(current:WidgetProposal,incoming:WidgetProposal):WidgetProposal {
  if(current.id!==incoming.id)return incoming;
  const rank={suggested:0,accepted:1,designed:2,dismissed:3,applied:3};
  if(rank[incoming.status]<rank[current.status])return current;
  if((current.status==="applied"||current.status==="dismissed")&&incoming.status!==current.status)return current;
  if(current.removed&&!incoming.removed)return current;
  return incoming;
}
export type WidgetRefreshRun={id:string;widgetId:string;title:string;status:string;startedAt:string;finishedAt:string|null;error:string|null};
