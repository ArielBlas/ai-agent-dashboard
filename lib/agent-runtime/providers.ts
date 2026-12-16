import "server-only";
import OpenAI from "openai";
import { OpenAIResponsesModel, type Model, type ModelSettings } from "@openai/agents";
import { aisdk } from "@openai/agents-extensions/ai-sdk";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { agentProviders, type AgentProvider } from "@/lib/agent-options";
import type { AgentRuntimeStatus } from "./contracts";
import { AgentRuntimeError } from "./errors";
import { defaultToolNames } from "./default-tool-options";
import { browserConfigured, browserToolNames } from "./browser/config";

export type ModelCapabilities = { tools: boolean; reasoning: boolean };
type ConnectionBase = { ownerId: string; provider: AgentProvider; modelId: string; capabilities: ModelCapabilities };
export type UserModelConnection = ConnectionBase & (
  | { transport: "openai-responses" | "openai-compatible" | "anthropic" | "gemini"; apiKey: string; baseURL?: string }
  | { transport: "sdk-model"; model: Model }
);
// Replace this store with a verified per-user OAuth/BYOK vault. A UI preference is not authorization.
export interface ModelConnectionStore { resolve(userId: string, provider: AgentProvider): Promise<UserModelConnection | null> }
export const noUserConnections: ModelConnectionStore = { resolve: async () => null };
export type ResolvedModel = { model: Model; modelId: string; provider: string; capabilities: ModelCapabilities; settings: ModelSettings };
export function trustedEndpoint(value: string | undefined) {
  if (!value) return undefined;
  const url = new URL(value);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.username || url.password || (url.protocol !== "https:" && !(local && url.protocol === "http:"))) throw new AgentRuntimeError("INVALID_MODEL_ENDPOINT", "The model endpoint needs administrator configuration.");
  return url.toString().replace(/\/$/, "");
}
export function configuredPlatformStatus(): AgentRuntimeStatus {
  const available = Boolean(process.env.OPENAI_API_KEY);
  return { available, provider: "OpenAI", model: process.env.OPENAI_AGENT_MODEL || "gpt-5.6-luna", message: available ? "Platform model configured" : "The platform AI model has not been configured by the administrator yet.", tools: available ? [...defaultToolNames(process.env.OPENAI_WEB_SEARCH_ENABLED !== "false"), ...(browserConfigured() ? browserToolNames() : [])] : [], browserAvailable: available && browserConfigured() };
}
export function providerStatus(provider: AgentProvider): AgentRuntimeStatus {
  if (provider === "platform-openai") return configuredPlatformStatus();
  return { available: false, provider: agentProviders.find(item => item.id === provider)?.shortName || provider, message: "This provider needs an authorized connection. Subscription sign-in is not connected yet.", tools: [] };
}
function modelSettings(capabilities: ModelCapabilities): ModelSettings {
  return { store: false, maxTokens: 8192, ...(capabilities.reasoning ? { reasoning: { effort: "medium" as const } } : {}) };
}
export function modelFromConnection(connection: UserModelConnection): ResolvedModel {
  const settings = modelSettings(connection.capabilities);
  if (connection.transport === "sdk-model") return { model: connection.model, modelId: connection.modelId, provider: connection.provider, capabilities: connection.capabilities, settings };
  if (!connection.apiKey || !connection.modelId) throw new AgentRuntimeError("INVALID_MODEL_CONNECTION", "The provider connection is incomplete.");
  const baseURL = trustedEndpoint(connection.baseURL);
  let model: Model;
  switch (connection.transport) {
    case "openai-responses": model = new OpenAIResponsesModel(new OpenAI({ apiKey: connection.apiKey, baseURL, maxRetries: 0, timeout: 80_000 }), connection.modelId); break;
    case "openai-compatible": {
      if (!baseURL) throw new AgentRuntimeError("INVALID_MODEL_CONNECTION", "This provider needs a configured model endpoint.");
      model = aisdk(createOpenAICompatible({ name: connection.provider, apiKey: connection.apiKey, baseURL })(connection.modelId)); break;
    }
    case "anthropic": model = aisdk(createAnthropic({ apiKey: connection.apiKey, baseURL })(connection.modelId)); break;
    case "gemini": model = aisdk(createGoogleGenerativeAI({ apiKey: connection.apiKey, baseURL })(connection.modelId)); break;
  }
  return { model, modelId: connection.modelId, provider: connection.provider, capabilities: connection.capabilities, settings };
}
export async function resolveAgentModel(userId: string, provider: AgentProvider, connections: ModelConnectionStore = noUserConnections): Promise<ResolvedModel> {
  if (provider === "platform-openai") {
    if (!process.env.OPENAI_API_KEY) throw new AgentRuntimeError("MODEL_NOT_CONFIGURED", configuredPlatformStatus().message);
    const capabilities = { tools: true, reasoning: process.env.OPENAI_AGENT_REASONING !== "off" };
    return { model: new OpenAIResponsesModel(new OpenAI({ apiKey: process.env.OPENAI_API_KEY, baseURL: trustedEndpoint(process.env.OPENAI_BASE_URL), maxRetries: 0, timeout: 80_000 }), process.env.OPENAI_AGENT_MODEL || "gpt-5.6-luna"), provider: "OpenAI", modelId: process.env.OPENAI_AGENT_MODEL || "gpt-5.6-luna", capabilities, settings: modelSettings(capabilities) };
  }
  const connection = await connections.resolve(userId, provider);
  if (!connection || connection.ownerId !== userId || connection.provider !== provider) throw new AgentRuntimeError("PROVIDER_NOT_CONNECTED", providerStatus(provider).message, 409);
  return modelFromConnection(connection);
}
