import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { apps, type AppId, type AppsResponse, type AppConnection } from "./catalog";
import { composioClient,composioConfigured,composioUserId,listAccounts,safeConnectUrl } from "./provider";
import { stateHash,saveAccount } from "./store";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
export async function appConnections(userId:string):Promise<AppsResponse> {
  if(!composioConfigured()) return {configured:false,connections:apps.map(app=>({appId:app.id,status:"not_connected",message:"Administrator setup required"}))};
  try {
    const accounts=await listAccounts(userId);
    const connections:AppConnection[]=[];
    for(const app of apps) {
      const matching=accounts.filter(account=>account.toolkit.slug===app.id);
      const active=matching.find(account=>account.status==="ACTIVE" && !account.isDisabled);
      if(active){await saveAccount(userId,app.id,active.id);connections.push({appId:app.id,status:"connected",message:"Connection verified",verifiedAt:new Date().toISOString()});}
      else connections.push({appId:app.id,status:matching.some(account=>["EXPIRED","REVOKED","INACTIVE"].includes(account.status))?"expired":matching.some(account=>["INITIATED","INITIALIZING"].includes(account.status))?"pending":"not_connected",message:matching.some(account=>account.status==="FAILED")?"The last connection failed. Please retry.":"Connect your account to get started"});
    }
    return {configured:true,connections};
  } catch {return {configured:true,connections:apps.map(app=>({appId:app.id,status:"error",message:"Connection status could not be verified"})),error:"We couldn’t verify app connections. Please retry shortly."};}
}
export async function startAppConnection(userId:string,appId:AppId,origin:string) {
  const c=composioClient();
  const state=randomBytes(32).toString("hex");
  const session=await c.sessions.create(composioUserId(userId),{toolkits:[appId],manageConnections:true,sandbox:{enable:false},instant:false},{signal:AbortSignal.timeout(20_000)});
  try {
    const request=await session.authorize(appId,{callbackUrl:`${origin}/apps/callback?state=${state}`});
    if(!request.redirectUrl) throw new AgentRuntimeError("CONNECT_LINK_UNAVAILABLE","This app needs additional configuration. Check its Composio auth settings.",409);
    const url=safeConnectUrl(request.redirectUrl);
    await db.execute(sql`DELETE FROM app_connection_attempts WHERE owner_id=${userId} AND expires_at<now()`);
    await db.execute(sql`INSERT INTO app_connection_attempts(state_hash,owner_id,app_id,account_id,session_id) VALUES (${stateHash(state)},${userId},${appId},${request.id},${session.sessionId})`);
    return {url,appId};
  } catch(error) {await c.sessions.delete(session.sessionId,{signal:AbortSignal.timeout(5000)}).catch(()=>{});throw error;}
}
export async function completeAppConnection(userId:string,state:string) {
  if(!/^[a-f0-9]{64}$/.test(state)) throw new AgentRuntimeError("INVALID_CONNECTION_STATE","This connection link is invalid or expired. Connect again.",400);
  const rows=await db.execute(sql`SELECT * FROM app_connection_attempts WHERE state_hash=${stateHash(state)} AND owner_id=${userId} AND expires_at>now()`);
  if(!rows.length) throw new AgentRuntimeError("CONNECTION_EXPIRED","This connection link expired. Start a new connection from Apps.",409);
  const attempt=rows[0];const appId=attempt.app_id as AppId;
  const account=(await listAccounts(userId,appId)).find(account=>account.id===attempt.account_id && account.status==="ACTIVE" && !account.isDisabled);
  if(!account) throw new AgentRuntimeError("CONNECTION_PENDING","The provider has not confirmed this connection yet. Finish its sign-in screen, then retry verification.",409);
  await saveAccount(userId,appId,account.id);
  await db.execute(sql`DELETE FROM app_connection_attempts WHERE state_hash=${stateHash(state)} AND owner_id=${userId}`);
  await composioClient().sessions.delete(attempt.session_id as string,{signal:AbortSignal.timeout(5000)}).catch(()=>{});
  return {appId,status:"connected" as const,message:"Your connection has been verified."};
}
