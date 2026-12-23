import type { AppCard } from "@/lib/apps/contracts";
import type { BrowserState,ChatSource } from "@/lib/agent-runtime/contracts";
export type ChatUsage = { requests:number; inputTokens:number; outputTokens:number; totalTokens:number };
export type MessageMetadata = {
  scheduleProposals?:import("@/lib/scheduling/contracts").TaskRecord[];
  widgetProposalId?:string;widgetContextId?:string;
  widgetProposals?:import("@/lib/widgets/contracts").WidgetProposal[];
  provider?:string; model?:string; responseStyle?:"concise"|"detailed";
  sources?:ChatSource[]; appCards?:AppCard[]; browser?:Omit<BrowserState,"liveUrl">;
  usage?:ChatUsage; error?:{code:string;message:string};
};
export type SavedMessage = {
  id:string; position:string; conversationId:string; requestId:string;
  role:"user"|"assistant"; text:string; status:"streaming"|"complete"|"error"|"interrupted";
  createdAt:string; updatedAt:string; metadata:MessageMetadata;
};
export type HistoryPage = { messages:SavedMessage[]; nextCursor:string|null; conversationId:string|null };
export type SavedChatRequest = { requestId:string; prompt:string; responseStyle:"concise"|"detailed"; browserPreferred:boolean;widgetProposalId?:string;widgetContextId?:string;timezone?:string };
export const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function parseSavedChatRequest(value:unknown):SavedChatRequest|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const body=value as Record<string,unknown>;
  if(Object.keys(body).some(key=>!["requestId","prompt","responseStyle","browserPreferred","widgetProposalId","widgetContextId","timezone"].includes(key)))return null;
  if(typeof body.requestId!=="string"||!uuidPattern.test(body.requestId)||typeof body.prompt!=="string"||!body.prompt.trim()||body.prompt.length>6000||body.prompt.includes("\0"))return null;
  if(body.responseStyle!==undefined&&!["concise","detailed"].includes(body.responseStyle as string))return null;
  if(body.browserPreferred!==undefined&&typeof body.browserPreferred!=="boolean")return null;
  for(const key of ["widgetProposalId","widgetContextId"])if(body[key]!==undefined&&(typeof body[key]!=="string"||!uuidPattern.test(body[key] as string)))return null;
  if(body.timezone!==undefined){try{if(typeof body.timezone!=="string"||body.timezone.length>80)return null;new Intl.DateTimeFormat("en",{timeZone:body.timezone});}catch{return null;}}
  return {requestId:body.requestId,prompt:body.prompt.trim(),responseStyle:body.responseStyle==="detailed"?"detailed":"concise",browserPreferred:body.browserPreferred===true,...(body.timezone?{timezone:body.timezone as string}:{}),...(body.widgetProposalId?{widgetProposalId:body.widgetProposalId as string}:{}),...(body.widgetContextId?{widgetContextId:body.widgetContextId as string}:{})};
}
export function validHistoryCursor(cursor:string|null) {
  return cursor===null || (/^[1-9]\d{0,18}$/.test(cursor)&&BigInt(cursor)<=BigInt("9223372036854775807"));
}
