import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { AgentRuntimeError } from "../errors";
import type { BrowserApproval } from "../contracts";
import type { BrowserStore } from "./contracts";
export const browserStore: BrowserStore = {
  async acquire(userId, projectId) {
    const leaseId = randomUUID();
    await db.execute(sql`INSERT INTO browser_profiles(owner_id, project_id) VALUES (${userId}, ${projectId}) ON CONFLICT DO NOTHING`);
    await db.execute(sql`DELETE FROM browser_approvals WHERE owner_id=${userId} AND expires_at<now()`);
    const rows = await db.execute(sql`UPDATE browser_profiles SET lease_id=${leaseId}, lease_expires_at=now()+interval '8 minutes' WHERE owner_id=${userId} AND project_id=${projectId} AND available_after <= now() AND (lease_id IS NULL OR lease_expires_at < now()) RETURNING context_id`);
    if (!rows.length) throw new AgentRuntimeError("BROWSER_BUSY", "Your browser is busy or saving its login state. Please try again shortly.", 409);
    return { id: leaseId, contextId: rows[0].context_id as string | null };
  },
  async saveContext(userId, leaseId, contextId) {
    const rows = await db.execute(sql`UPDATE browser_profiles SET context_id=${contextId} WHERE owner_id=${userId} AND lease_id=${leaseId} RETURNING owner_id`);
    if (!rows.length) throw new AgentRuntimeError("BROWSER_LEASE_LOST", "Browser ownership changed. Start a new request.", 409);
  },
  async release(userId, leaseId, confirmedClosed) {
    await db.execute(sql`DELETE FROM browser_approvals WHERE owner_id=${userId} AND lease_id=${leaseId}`);
    // An unconfirmed close retains the lease until after Browserbase's hard session timeout.
    if (confirmedClosed) await db.execute(sql`UPDATE browser_profiles SET lease_id=NULL, lease_expires_at=NULL, available_after=now()+interval '5 seconds' WHERE owner_id=${userId} AND lease_id=${leaseId}`);
  },
  async requestApproval(userId, agentId, leaseId, description, url) {
    const id = randomUUID();
    const rows = await db.execute(sql`INSERT INTO browser_approvals(id,owner_id,agent_id,lease_id,description,url) SELECT ${id},${userId},${agentId}::uuid,${leaseId}::uuid,${description},${url} FROM browser_profiles p JOIN ai_agents a ON a.id=${agentId}::uuid AND a.owner_id=p.owner_id WHERE p.owner_id=${userId} AND p.lease_id=${leaseId}::uuid AND p.lease_expires_at>now() RETURNING expires_at`);
    if (!rows.length) throw new AgentRuntimeError("BROWSER_LEASE_LOST", "The browser session has ended.", 409);
    return { id, description, url, expiresAt: new Date(rows[0].expires_at as string).toISOString() } satisfies BrowserApproval;
  },
  async decision(userId, approvalId) {
    const rows = await db.execute(sql`SELECT decision FROM browser_approvals WHERE id=${approvalId}::uuid AND owner_id=${userId} AND expires_at>now()`);
    return (rows[0]?.decision as "pending" | "approved" | "denied" | undefined) ?? "denied";
  },
};
export async function decideBrowserApproval(userId: string, agentId: string, approvalId: string, decision: "approved" | "denied") {
  const rows = await db.execute(sql`UPDATE browser_approvals a SET decision=${decision} WHERE a.id=${approvalId}::uuid AND a.owner_id=${userId} AND a.agent_id=${agentId}::uuid AND a.decision='pending' AND a.expires_at>now() AND EXISTS (SELECT 1 FROM browser_profiles p WHERE p.owner_id=a.owner_id AND p.lease_id=a.lease_id AND p.lease_expires_at>now()) RETURNING a.id`);
  return rows.length > 0;
}
