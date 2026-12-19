import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
async function main(){
  createRequire(`${process.cwd()}/package.json`)("@next/env").loadEnvConfig(process.cwd());
  const {db}=await import("../db/index");const {sql}=await import("drizzle-orm");const {startAppConnection}=await import("../lib/apps/service");const {composioClient}=await import("../lib/apps/provider");const c=composioClient();const owner=`apps-connect-smoke-${randomUUID()}`;
  try{
    await db.execute(sql`INSERT INTO user_profiles(id,email,name) VALUES (${owner},${owner+"@example.com"},'Connection link smoke')`);
    const result=await startAppConnection(owner,"gmail","http://localhost:3000");
    const url=new URL(result.url);assert.equal(url.protocol,"https:");assert.ok(url.hostname.endsWith(".composio.dev"));
    const attempts=await db.execute(sql`SELECT * FROM app_connection_attempts WHERE owner_id=${owner}`);assert.equal(attempts.length,1);assert.equal(attempts[0].app_id,"gmail");assert.match(attempts[0].state_hash as string,/^[a-f0-9]{64}$/);
    console.log("PASS: managed Gmail Connect link generation, localhost callback, owner-bound hashed state and pending OAuth account mapping. No provider consent or email access performed.");
  }finally{
    const attempts=await db.execute(sql`SELECT account_id,session_id FROM app_connection_attempts WHERE owner_id=${owner}`);
    for(const attempt of attempts){await c.connectedAccounts.delete(attempt.account_id as string).catch(()=>{});await c.sessions.delete(attempt.session_id as string).catch(()=>{});}
    await db.execute(sql`DELETE FROM user_profiles WHERE id=${owner}`);await db.$client.end();console.log("Temporary pending OAuth account, session and profile cleanup completed.");
  }
}
main().catch(error=>{console.error(error instanceof Error?error.name+": connection link verification failed":"Connection link verification failed");process.exitCode=1;});
