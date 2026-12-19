import "server-only";
import type { Tool } from "@openai/agents";
import { AgentRuntimeError } from "./errors";

export type AgentRunContext = { userId: string; agentId: string; signal: AbortSignal };
export type AuthorizedTool = { tool: Tool<AgentRunContext>; access: "read" | "write" };
export type IntegrationSession = { tools: AuthorizedTool[]; close: () => Promise<void> };
export interface AgentIntegration {
  id: string;
  kind: "service" | "browser";
  // Must check the user's connection/scopes inside open(); never accept credentials from chat text.
  open(context: AgentRunContext): Promise<IntegrationSession | null>;
}
export class AgentIntegrationRegistry {
  private connectors = new Map<string, AgentIntegration>();
  register(connector: AgentIntegration) {
    if (this.connectors.has(connector.id)) throw new Error(`Duplicate integration: ${connector.id}`);
    this.connectors.set(connector.id, connector);
    return this;
  }
  async open(context: AgentRunContext, enabledIds: readonly string[]) {
    const sessions: IntegrationSession[] = []; const tools: Tool<AgentRunContext>[] = []; const capabilities: string[] = [];
    const close = async () => { await Promise.allSettled(sessions.splice(0).map(session => session.close())); };
    try {
      for (const id of new Set(enabledIds)) {
        const connector = this.connectors.get(id);
        if (!connector) throw new AgentRuntimeError("INTEGRATION_NOT_AVAILABLE", "A requested integration is not available yet.", 409);
        const session = await connector.open(context);
        if (!session) throw new AgentRuntimeError("INTEGRATION_NOT_AUTHORIZED", "This integration needs an authorized account connection.", 403);
        sessions.push(session);
        for (const entry of session.tools) {
          if (entry.access === "write") {
            if (entry.tool.type !== "function") throw new AgentRuntimeError("APPROVAL_NOT_SUPPORTED", "This action needs an approval-aware integration.", 409);
            // SDK pauses instead of executing a side effect. No browser approval/resume endpoint exists yet.
            tools.push({ ...entry.tool, needsApproval: async () => true });
          } else tools.push(entry.tool);
        }
        capabilities.push(id);
      }
      return { tools, capabilities, close };
    } catch (error) { await close(); throw error; }
  }
}
// Custom connectors can register here; Composio apps and Browserbase use separate scoped session managers.
// No connectors are enabled until a trusted server-side policy supplies their IDs.
export const agentIntegrations = new AgentIntegrationRegistry();
