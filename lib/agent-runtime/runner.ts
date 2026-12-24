import "server-only";
import { Agent, Runner, tool, type AgentInputItem } from "@openai/agents";
import { z } from "zod";
import type { AgentDetails } from "@/lib/agent-options";
import type { AgentChatInput, ChatSource, BrowserState, BrowserApproval } from "./contracts";
import { browserConfigured, BROWSER_MAX_TURNS } from "./browser/config";
import { createBrowserTools } from "./browser/tools";
import type { BrowserDependencies } from "./browser/contracts";
import { createAppTools,type AppToolDependencies } from "./app-tools";
import type { WidgetToolOptions } from "./widget-tools";
import type { AppCard,AppApproval } from "@/lib/apps/contracts";
import { createBasicTools, type WebSearcher } from "./basic-tools";
import { AgentRuntimeError } from "./errors";
import { agentIntegrations, type AgentRunContext, type AgentIntegrationRegistry } from "./integrations";
import { buildAgentInstructions } from "./instructions";
import { resolveAgentModel, type ModelConnectionStore } from "./providers";
export type AgentRuntimeDependencies = {
  widgets?: WidgetToolOptions;
  readOnly?:boolean;
  unattended?:boolean;
  onAttention?:(reason:string)=>void;
  scheduling?:{runId:string;timezone:string;onSchedule?:(task:import("@/lib/scheduling/contracts").TaskRecord)=>void};
  connections?: ModelConnectionStore;
  integrations?: AgentIntegrationRegistry;
  onUsage?: (usage:import("@/lib/chat/contracts").ChatUsage)=>void;
  onSources?: (sources: ChatSource[]) => void;
  onBrowser?: (state: BrowserState) => void;
  onBrowserApproval?: (approval: BrowserApproval) => void;
  browser?: BrowserDependencies | null;
  apps?: AppToolDependencies | null;
  onAppCard?: (card:AppCard)=>void;
  onAppApproval?: (approval:AppApproval)=>void;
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
  let browser: ReturnType<typeof createBrowserTools> | undefined;
  let appTools:ReturnType<typeof createAppTools>|undefined;
  const close = async () => { await Promise.allSettled([integration.close(), browser?.close(),appTools?.close()]); };
  try {
    if(resolved.capabilities.tools && dependencies.apps!==null) {
      const config:AppToolDependencies=dependencies.apps || {
        provider:(await import("@/lib/apps/provider")).composioProvider,
        approvals:{
          request:async(...args)=>(await import("@/lib/apps/store")).appApprovalStore.request(...args),
          decision:async(...args)=>(await import("@/lib/apps/store")).appApprovalStore.decision(...args),
          close:async(...args)=>(await import("@/lib/apps/store")).appApprovalStore.close(...args),
        },
      };
      appTools=createAppTools(context,{...config,onCard:dependencies.onAppCard??config.onCard,onApproval:dependencies.onAppApproval??config.onApproval,readOnly:dependencies.readOnly??config.readOnly});
    }
    if (resolved.capabilities.tools && dependencies.browser !== null && (dependencies.browser || browserConfigured())) {
      const config = dependencies.browser || { store: (await import("./browser/store")).browserStore, factory: (await import("./browser/driver")).createBrowserbaseDriver, projectId: process.env.BROWSERBASE_PROJECT_ID! };
      browser = createBrowserTools(context, { ...config, onState: dependencies.onBrowser ?? config.onState, onApproval: dependencies.onBrowserApproval ?? config.onApproval,unattended:dependencies.unattended??config.unattended,onAttention:dependencies.onAttention??config.onAttention });
    }
    const basic = resolved.capabilities.tools ? createBasicTools(context, dependencies.onSources, dependencies.search) : { tools: [], capabilities: [] };
    const widgets=resolved.capabilities.tools&&dependencies.widgets ? (await import("./widget-tools")).createWidgetTools(context,dependencies.widgets) : [];
    const scheduleTools=resolved.capabilities.tools&&dependencies.scheduling?(await import("./schedule-tools")).createScheduleTools(context,dependencies.scheduling):[];
    const executionTools=dependencies.unattended?[tool({name:"report_task_issue",description:"Report that the scheduled task cannot be completed or verified because of missing access, unavailable tools, an error or a need for human review. Call this instead of claiming completion.",parameters:z.object({reason:z.string().min(1).max(800)}),execute:async({reason})=>{dependencies.onAttention?.(reason);return {status:"needs_review"};}})]:[];
    const capabilities = [...basic.capabilities, ...integration.capabilities, ...(browser?.capabilities || []),...(appTools?.capabilities||[]),...widgets.map(item=>item.name),...scheduleTools.map(item=>item.name),...executionTools.map(item=>item.name)];
    const instructions = buildAgentInstructions(agent, capabilities, input.responseStyle) + (input.browserPreferred && browser ? "\nThe user selected Browser for this request. Prefer the browser for the requested task; this does not pre-approve any click or form edit." : "");
    const runtimeAgent = new Agent<AgentRunContext>({ name: agent.name, instructions, model: resolved.model, modelSettings: resolved.settings, tools: [...basic.tools, ...integration.tools, ...(browser?.tools || []),...(appTools?.tools||[]),...widgets,...scheduleTools,...executionTools] });
    const runner = new Runner({ tracingDisabled: true, traceIncludeSensitiveData: false });
    const history: AgentInputItem[] = input.messages.map(message => message.role === "user" ? { role: "user", content: message.content } : { role: "assistant", status: "completed", content: [{ type: "output_text", text: message.content }] });
    return {
      provider: resolved.provider, model: resolved.modelId, tools: capabilities, close,
      async *text() {
        const result = await runner.run(runtimeAgent, history, { stream: true, maxTurns: browser ? BROWSER_MAX_TURNS : appTools || widgets.length || scheduleTools.length ? 12 : 4, signal, context });
        // Attach a handler immediately, then still await completion on every exit path.
        void result.completed.catch(() => {});
        let hasText = false;
        try { for await (const delta of result.toTextStream()) { signal.throwIfAborted(); hasText ||= Boolean(delta.trim()); yield delta; } await result.completed; }
        catch (error) { await result.completed.catch(() => {}); throw error; }
        finally { const usage=result.state.usage; dependencies.onUsage?.({requests:usage.requests,inputTokens:usage.inputTokens,outputTokens:usage.outputTokens,totalTokens:usage.totalTokens}); }
        if (result.interruptions.length) throw new AgentRuntimeError("APPROVAL_REQUIRED", "The proposed action needs approval. Approval controls are not connected yet.", 409);
        if (!hasText) throw new AgentRuntimeError("EMPTY_RESPONSE", "The model returned no text. Please try again.", 502);
      },
    };
  } catch (error) { await close(); throw error; }
}
