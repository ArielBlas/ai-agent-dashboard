import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiAgents, type AIAgent } from "@/db/schema";
import type { AgentDetails, AgentAvatarName, AgentProvider, AgentConnectionType } from "@/lib/agent-options";
export function serializeAgent(agent: AIAgent): AgentDetails {
  return { id: agent.id, name: agent.name, avatar: agent.avatar as AgentAvatarName, color: agent.color, provider: agent.provider as AgentProvider, connectionType: agent.connectionType as AgentConnectionType, instructions: agent.instructions, createdAt: agent.createdAt.toISOString() };
}
export async function getUserAgents(userId: string) {
  const rows = await db.select().from(aiAgents).where(eq(aiAgents.ownerId, userId)).orderBy(asc(aiAgents.createdAt), asc(aiAgents.id));
  return rows.map(serializeAgent);
}
