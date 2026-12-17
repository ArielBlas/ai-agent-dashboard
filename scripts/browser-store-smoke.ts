// Real Postgres ownership/lease checks; creates only temporary profiles and agents.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
async function main() {
  const require = createRequire(`${process.cwd()}/package.json`);
  require("@next/env").loadEnvConfig(process.cwd());
  const { db } = await import("../db/index");
  const { sql } = await import("drizzle-orm");
  const { browserStore, decideBrowserApproval } = await import("../lib/agent-runtime/browser/store");
  const owners = ["a","b"].map(label=>`browser-smoke-${label}-${randomUUID()}`);
  try {
    for (const owner of owners) await db.execute(sql`INSERT INTO user_profiles(id,email,name) VALUES (${owner},${owner+"@example.com"},'Browser smoke test')`);
    const agents: string[] = [];
    for (const owner of owners) {
      const rows = await db.execute(sql`INSERT INTO ai_agents(owner_id,name,avatar,color,provider,connection_type,request_id) VALUES (${owner},'Browser smoke','mochi','#3455e9','platform-openai','platform',${randomUUID()}::uuid) RETURNING id`);
      agents.push(rows[0].id as string);
    }
    const concurrent = await Promise.allSettled([browserStore.acquire(owners[0],"fixture-project"),browserStore.acquire(owners[0],"fixture-project")]);
    assert.equal(concurrent.filter(result=>result.status==="fulfilled").length,1);
    const winner = concurrent.find(result=>result.status==="fulfilled") as PromiseFulfilledResult<Awaited<ReturnType<typeof browserStore.acquire>>>;
    const a = winner.value;
    assert.equal(a.contextId,null);
    const b = await browserStore.acquire(owners[1],"fixture-project");
    await browserStore.saveContext(owners[0],a.id,"fixture-context-a");
    await browserStore.saveContext(owners[1],b.id,"fixture-context-b");
    await assert.rejects(browserStore.saveContext(owners[1],a.id,"foreign-context"),{code:"BROWSER_LEASE_LOST"});
    await assert.rejects(browserStore.requestApproval(owners[0],agents[1],a.id,"Foreign agent","https://example.com/"),{code:"BROWSER_LEASE_LOST"});
    const approval = await browserStore.requestApproval(owners[0],agents[0],a.id,"Click submit","https://example.com/");
    assert.equal(await browserStore.decision(owners[0],approval.id),"pending");
    assert.equal(await decideBrowserApproval(owners[1],agents[0],approval.id,"approved"),false);
    assert.equal(await decideBrowserApproval(owners[0],agents[1],approval.id,"approved"),false);
    assert.equal(await decideBrowserApproval(owners[0],agents[0],approval.id,"approved"),true);
    assert.equal(await decideBrowserApproval(owners[0],agents[0],approval.id,"approved"),false);
    assert.equal(await browserStore.decision(owners[0],approval.id),"approved");
    const expired = await browserStore.requestApproval(owners[0],agents[0],a.id,"Expired","https://example.com/");
    await db.execute(sql`UPDATE browser_approvals SET expires_at=now()-interval '1 second' WHERE id=${expired.id}::uuid`);
    assert.equal(await decideBrowserApproval(owners[0],agents[0],expired.id,"approved"),false);
    assert.equal(await browserStore.decision(owners[0],expired.id),"denied");
    await browserStore.release(owners[0],a.id,true);
    assert.equal(await browserStore.decision(owners[0],approval.id),"denied");
    await assert.rejects(browserStore.acquire(owners[0],"fixture-project"),{code:"BROWSER_BUSY"});
    const [cooldown] = await db.execute(sql`SELECT lease_id,available_after>now() AS cooling FROM browser_profiles WHERE owner_id=${owners[0]}`);
    assert.equal(cooldown.lease_id,null); assert.equal(cooldown.cooling,true);
    await db.execute(sql`UPDATE browser_profiles SET available_after=now() WHERE owner_id=${owners[0]}`);
    const resumed = await browserStore.acquire(owners[0],"fixture-project");
    assert.equal(resumed.contextId,"fixture-context-a");
    await browserStore.release(owners[0],resumed.id,false);
    await assert.rejects(browserStore.acquire(owners[0],"fixture-project"),{code:"BROWSER_BUSY"});
    await browserStore.release(owners[1],b.id,true);
    console.log("PASS: atomic browser leases, owner/context isolation, approval ownership/replay/expiry, login-context reuse, synchronization cooldown and unconfirmed-close lock.");
  } finally {
    for (const owner of owners) await db.execute(sql`DELETE FROM user_profiles WHERE id=${owner}`);
    await db.$client.end();
    console.log("Temporary browser profiles, agents and approvals removed.");
  }
}
main().catch(error=>{ console.error(error instanceof Error ? error.message : "Browser store test failed"); process.exitCode=1; });
