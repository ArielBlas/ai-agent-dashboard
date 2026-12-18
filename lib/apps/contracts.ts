import type { AppId } from "./catalog";
export type AppResult = { summary:string; fields?:{label:string;value:string}[]; rows?:Record<string,string>[]; text?:string; truncated?:boolean };
export type AppCard = { id:string; appId:AppId; status:"connection_required"|"checking"|"connected"|"running"|"success"|"error"; title:string; message:string; result?:AppResult; code?:string };
export type AppApproval = { id:string; appId:AppId; toolName:string; arguments:Record<string,unknown>; expiresAt:string };
export type AppToolDefinition = { slug:string; name:string; description:string; inputSchema:Record<string,unknown>; readOnly:boolean };
export type VerifiedAccount = { id:string; appId:AppId };
export interface AppProvider {
  account(userId:string,appId:AppId):Promise<VerifiedAccount|null>;
  search(appId:AppId,query:string):Promise<AppToolDefinition[]>;
  execute(userId:string,account:VerifiedAccount,definition:AppToolDefinition,args:Record<string,unknown>,signal:AbortSignal):Promise<unknown>;
}
export interface AppApprovalStore {
  request(userId:string,agentId:string,runId:string,appId:AppId,toolName:string,args:Record<string,unknown>):Promise<AppApproval>;
  decision(userId:string,runId:string,id:string):Promise<"pending"|"approved"|"denied">;
  close(userId:string,runId:string):Promise<void>;
}
