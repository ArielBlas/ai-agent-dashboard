import "server-only";
import { tool } from "@openai/agents";
import { z } from "zod";
import type { AgentRunContext } from "./integrations";
import { taskInputSchema,type TaskRecord } from "@/lib/scheduling/contracts";
export function createScheduleTools(context:AgentRunContext,options:{runId:string;timezone:string;onSchedule?:(task:TaskRecord)=>void}){
  return [tool({name:"suggest_schedule",description:`Propose a task schedule for the user to review in an editable form. Never activates it: the user must click Confirm. Include the actual date, local time, frequency and timezone. User timezone: ${options.timezone}. Default widget refresh suggestions to 08:00 and 18:00 in this timezone. For tasks requiring browser access set allowBrowser true; interactive approvals/writes cannot run unattended. Use widgetId only for this agent's existing widget. One draft per chat turn.`,parameters:taskInputSchema,execute:async input=>{
    context.signal.throwIfAborted();try{const task=await (await import("@/lib/scheduling/store")).suggestTask(context.userId,context.agentId,options.runId,input);options.onSchedule?.(task);return {status:"confirmation_required",task};}catch{return {status:"error",message:"Schedule could not be suggested. Check the date, timezone and widget, then retry. Nothing has been scheduled."};}
  }}),tool({name:"list_scheduled_tasks",description:"List this agent's saved schedules and recent run results. Schedule changes require the user to edit and confirm in the Scheduling panel.",parameters:z.object({}),execute:async()=>{
    const result=await (await import("@/lib/scheduling/store")).listTasks(context.userId,context.agentId);return {tasks:result.tasks,runs:result.runs.slice(0,5)};
  }})];
}
