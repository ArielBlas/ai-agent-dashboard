import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiAgents } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getUserDashboard } from "@/lib/dashboards";
import { getUserAgents, serializeAgent } from "@/lib/agents";
import { agentProviders, parseAgentInput } from "@/lib/agent-options";
export const runtime = "nodejs";
function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return json({ message: "Please sign in to view your agents." }, 401);
    return json({ agents: await getUserAgents(session.user.id) });
  } catch { return json({ message: "Your agents could not be loaded. Please try again." }, 503); }
}
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return json({ message: "Invalid request origin." }, 403);
  try {
    const session = await getSession();
    if (!session) return json({ message: "Please sign in to create an agent." }, 401);
    const input = parseAgentInput(await request.json().catch(() => null));
    if (!input) return json({ message: "Enter a name (1–60 characters), choose a valid avatar, color and provider, and keep instructions at most 4,000 characters." }, 400);
    if (!await getUserDashboard(session.user.id)) return json({ message: "Create your dashboard before adding an agent." }, 409);
    const connectionType = agentProviders.find(provider => provider.id === input.provider)!.connectionType;
    const [created] = await db.insert(aiAgents).values({ ...input, ownerId: session.user.id, connectionType }).onConflictDoNothing({ target: [aiAgents.ownerId, aiAgents.requestId] }).returning();
    const [existing] = created ? [] : await db.select().from(aiAgents).where(and(eq(aiAgents.ownerId, session.user.id), eq(aiAgents.requestId, input.requestId))).limit(1);
    const agent = created ?? existing;
    if (!agent) throw new Error("Agent creation returned no record.");
    return json({ agent: serializeAgent(agent) }, created ? 201 : 200);
  } catch { return json({ message: "Your agent could not be saved. Your details are still here—please try again." }, 503); }
}
