import "server-only";
import { Agent, Runner, type AgentInputItem } from "@openai/agents";
import type { AgentDetails } from "@/lib/agent-options";
import type { AgentChatInput, ChatSource } from "./contracts";
import { createBasicTools, type WebSearcher } from "./basic-tools";
import { AgentRuntimeError } from "./errors";
import { agentIntegrations, type AgentRunContext, type AgentIntegrationRegistry } from "./integrations";
import { buildAgentInstructions } from "./instructions";
import { resolveAgentModel, type ModelConnectionStore } from "./providers";
export type AgentRuntimeDependencies = {
  connections?: ModelConnectionStore;
  integrations?: AgentIntegrationRegistry;
  onSources?: (sources: ChatSource[]) => void;
  // Test/custom search adapter; undefined uses platform search, null disables search.
  search?: WebSearcher | null;
  // Future policy must resolve these from server-owned user/agent authorization, never HTTP input.
  enabledIntegrations?: (context: AgentRunContext) => Promise<readonly string[]>;
};
export async function prepareAgentRun(userId: string, agent: AgentDetails, input: AgentChatInput, signal: AbortSignal, dependencies: AgentRuntimeDependencies = {}) {
  const resolved = await resolveAgentModel(userId, agent.provider, dependencies.connections);
  const context: AgentRunContext = { userId, agentId: agent.id, signal };
  const enabled = await dependencies.enabledIntegrations?.(context) ?? [];
  const integration = await (dependencies.integrations ?? agentIntegrations).open(context, enabled);
  if (integration.tools.length && !resolved.capabilities.tools) { await integration.close(); throw new AgentRuntimeError("TOOLS_NOT_SUPPORTED", "The selected model does not support the connected tools.", 409); }
  try {
    const basic = resolved.capabilities.tools ? createBasicTools(context, dependencies.onSources, dependencies.search) : { tools: [], capabilities: [] };
    const capabilities = [...basic.capabilities, ...integration.capabilities];
    const runtimeAgent = new Agent<AgentRunContext>({ name: agent.name, instructions: buildAgentInstructions(agent, capabilities, input.responseStyle), model: resolved.model, modelSettings: resolved.settings, tools: [...basic.tools, ...integration.tools] });
    const runner = new Runner({ tracingDisabled: true, traceIncludeSensitiveData: false });
    const history: AgentInputItem[] = input.messages.map(message => message.role === "user" ? { role: "user", content: message.content } : { role: "assistant", status: "completed", content: [{ type: "output_text", text: message.content }] });
    return {
      provider: resolved.provider, model: resolved.modelId, tools: capabilities, close: integration.close,
      async *text() {
        const result = await runner.run(runtimeAgent, history, { stream: true, maxTurns: 4, signal, context });
        // Attach a handler immediately, then still await completion on every exit path.
        void result.completed.catch(() => {});
        let hasText = false;
        try { for await (const delta of result.toTextStream()) { signal.throwIfAborted(); hasText ||= Boolean(delta.trim()); yield delta; } await result.completed; }
        catch (error) { await result.completed.catch(() => {}); throw error; }
        if (result.interruptions.length) throw new AgentRuntimeError("APPROVAL_REQUIRED", "The proposed action needs approval. Approval controls are not connected yet.", 409);
        if (!hasText) throw new AgentRuntimeError("EMPTY_RESPONSE", "The model returned no text. Please try again.", 502);
      },
    };
  } catch (error) { await integration.close(); throw error; }
}
