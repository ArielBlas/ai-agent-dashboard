import "server-only";
import { Composio, SessionPreset } from "@composio/core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { apps, type AppId } from "./catalog";
import type { AppProvider, AppToolDefinition, VerifiedAccount } from "./contracts";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { appResponseFailed } from "./result";
export const composioConfigured = () => Boolean(process.env.COMPOSIO_API_KEY) && process.env.COMPOSIO_ENABLED!=="false";
export const composioUserId = (userId:string) => `agentspace:${userId}`;
export function composioClient() {
  if(!composioConfigured()) throw new AgentRuntimeError("APPS_NOT_CONFIGURED","App connections need administrator configuration.",503);
  return new Composio({apiKey:process.env.COMPOSIO_API_KEY!,userApiKey:null,orgApiKey:null,allowTracking:false,logLevel:"silent",disableVersionCheck:true,dangerouslyAllowAutoUploadDownloadFiles:false});
}
export async function listAccounts(userId:string,appId?:AppId) {
  const c=composioClient(); const accounts=[];
  let cursor:string|undefined;
  for(let page=0;page<10;page++) {
    const result=await c.connectedAccounts.list({userIds:[composioUserId(userId)],accountType:"PRIVATE",toolkitSlugs:appId?[appId]:apps.map(app=>app.id),limit:100,...(cursor?{cursor}:{})},{signal:AbortSignal.timeout(15_000)});
    accounts.push(...result.items.filter(account=>apps.some(app=>app.id===account.toolkit.slug)));
    cursor=result.nextCursor??undefined; if(!cursor) break;
  }
  return accounts;
}
export const composioProvider:AppProvider={
  async account(userId,appId) {
    const account=(await listAccounts(userId,appId)).find(item=>item.status==="ACTIVE" && !item.isDisabled && item.toolkit.slug===appId);
    return account?{id:account.id,appId}:null;
  },
  async search(appId,query) {
    const tools=await composioClient().tools.getRawComposioTools({toolkits:[appId],search:query,limit:6},undefined,{signal:AbortSignal.timeout(20_000)});
    return tools.filter(item=>item.toolkit?.slug===appId && item.inputParameters).map(item=>({slug:item.slug,name:item.name,description:(item.description || item.name).slice(0,1800),inputSchema:item.inputParameters as Record<string,unknown>,readOnly:Boolean(item.tags?.includes("readOnlyHint")) && !item.tags?.some(tag=>["createHint","updateHint","destructiveHint"].includes(tag))}));
  },
  async execute(userId,account,definition,args,signal) {
    // Reverify using a user-filtered remote lookup immediately before creating the pinned MCP session.
    const current=await composioProvider.account(userId,account.appId);
    if(!current || current.id!==account.id) throw new AgentRuntimeError("APP_CONNECTION_EXPIRED","The app connection changed or expired. Reconnect and try again.",409);
    const c=composioClient();
    const session=await c.sessions.create(composioUserId(userId),{mcp:true,sessionPreset:SessionPreset.DIRECT_TOOLS,toolkits:[account.appId],tools:{[account.appId]:{enable:[definition.slug]}},connectedAccounts:{[account.appId]:[account.id]},manageConnections:false,sandbox:{enable:false},proxyExecute:false,instant:false},{signal:AbortSignal.any([signal,AbortSignal.timeout(20_000)])});
    const client=new Client({name:"agentspace",version:"1.0.0"});
    try {
      const url=new URL(session.mcp.url);const base=new URL(c.getConfig().baseURL||"https://backend.composio.dev");
      if(url.protocol!=="https:" || url.origin!==base.origin || url.username || url.password) throw new AgentRuntimeError("INVALID_MCP_DESTINATION","The app connection endpoint could not be verified.");
      const transport=new StreamableHTTPClientTransport(url,{requestInit:{headers:session.mcp.headers},fetch:(input,init)=>fetch(input,{...init,redirect:"error"})});
      await client.connect(transport,{signal,timeout:20_000});
      const listed=await client.listTools(undefined,{signal,timeout:15_000});
      const remote=listed.tools.find(item=>item.name===definition.slug);
      if(!remote || (definition.readOnly && remote.annotations?.readOnlyHint===false)) throw new AgentRuntimeError("APP_TOOL_CHANGED","This tool changed. Discover its current definition and try again.",409);
      const result=await client.callTool({name:definition.slug,arguments:args},undefined,{signal,timeout:45_000});
      if(appResponseFailed(result)) throw new AgentRuntimeError("APP_TOOL_FAILED","The app could not confirm this operation. Check the result in the app before retrying any action.",502);
      return result;
    } finally {
      await client.close().catch(()=>{});
      await c.sessions.delete(session.sessionId,{signal:AbortSignal.timeout(5000)}).catch(()=>{});
    }
  },
};
export function safeConnectUrl(value:string) {
  const url=new URL(value);
  if(url.protocol!=="https:" || url.username || url.password || !(url.hostname==="composio.dev" || url.hostname.endsWith(".composio.dev"))) throw new AgentRuntimeError("INVALID_CONNECT_LINK","The connection link could not be verified. Please retry.");
  return url.href;
}
