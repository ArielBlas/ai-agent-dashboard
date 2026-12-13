import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiAgents } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { serializeAgent } from "@/lib/agents";
import { parseAgentConfiguration } from "@/lib/agent-options";
export const runtime = "nodejs";
function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ agentId: string }> }) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return json({ message: "Invalid request origin." }, 403);
  try {
    const session = await getSession();
    if (!session) return json({ message: "Please sign in to update your agent." }, 401);
    const { agentId } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(agentId)) return json({ message: "Agent not found." }, 404);
    const input = parseAgentConfiguration(await request.json().catch(() => null));
    if (!input) return json({ message: "Enter a name (1–60 characters), choose a valid avatar, and keep instructions to 4,000 characters or fewer." }, 400);
    const [agent] = await db.update(aiAgents).set({ ...input, updatedAt: new Date() }).where(and(eq(aiAgents.id, agentId), eq(aiAgents.ownerId, session.user.id))).returning();
    if (!agent) return json({ message: "Agent not found." }, 404);
    return json({ agent: serializeAgent(agent) });
  } catch { return json({ message: "Your changes could not be saved. Please try again." }, 503); }
}
