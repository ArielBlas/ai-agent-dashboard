import { z } from "zod";
export const timezoneSchema=z.string().max(80).refine(value=>{try{new Intl.DateTimeFormat("en",{timeZone:value});return true;}catch{return false;}},"Choose a valid IANA timezone.");
export const frequencySchema=z.enum(["once","hourly","twice_daily","daily","weekly","monthly"]);
export const timingSchema=z.object({
  frequency:frequencySchema,
  timezone:timezoneSchema,
  startDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD calendar date in the user timezone"),
  time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  secondTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  weekdays:z.array(z.number().int().min(0).max(6)).min(1).max(7).describe("Weekly days: 0 Sunday through 6 Saturday. Include [1] when not weekly."),
}).strict().refine(value=>value.frequency!=="twice_daily"||value.time!==value.secondTime,"Choose two different update times.");
export type TaskTiming=z.infer<typeof timingSchema>;
export const taskInputSchema=z.object({title:z.string().trim().min(1).max(100),prompt:z.string().trim().min(1).max(4000),timing:timingSchema,allowBrowser:z.boolean(),widgetId:z.string().uuid().nullable()}).strict();
export type TaskInput=z.infer<typeof taskInputSchema>;
export type TaskRecord=TaskInput & {id:string;agentId:string;kind:"widget"|"regular";enabled:boolean;status:string;confirmedAt:string|null;revision:number;nextRunAt:string|null;error:string|null;updatedAt:string};
export type TaskResult={answer:string;sources?:import("@/lib/agent-runtime/contracts").ChatSource[];appCards?:import("@/lib/apps/contracts").AppCard[];widgetUpdated?:boolean;usage?:import("@/lib/chat/contracts").ChatUsage};
export type TaskRun={id:string;taskId:string;title:string;kind:string;status:string;startedAt:string;finishedAt:string|null;result:TaskResult|null;error:string|null};
