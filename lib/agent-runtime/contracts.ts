// Shared, credential-free wire contract. Never import server runtime modules into the client.
export type ChatTurn = { role: "user" | "assistant"; content: string };
import type { AppCard,AppApproval } from "@/lib/apps/contracts";
export type ChatSource = { url: string; title: string };
export type BrowserState = { status: "idle" | "starting" | "active" | "stopped" | "error"; message: string; liveUrl?: string; url?: string };
export type BrowserApproval = { id: string; description: string; url: string; expiresAt: string };
export type AgentChatInput = { messages: ChatTurn[]; responseStyle: "concise" | "detailed"; browserPreferred?: boolean };
export type AgentRuntimeStatus = { available: boolean; provider: string; model?: string; message: string; tools: string[]; browserAvailable?: boolean };
export type ChatStreamEvent =
  | {type:"schedule_proposal";task:import("@/lib/scheduling/contracts").TaskRecord}
  | { type:"widget_proposal";proposal:import("@/lib/widgets/contracts").WidgetProposal }
  | { type: "saved"; messages: import("@/lib/chat/contracts").SavedMessage[] }
  | { type: "metadata"; provider: string; model: string; tools?: string[] }
  | { type: "sources"; sources: ChatSource[] }
  | { type: "browser"; browser: BrowserState }
  | { type: "browser_approval"; approval: BrowserApproval }
  | { type: "app_card"; card: AppCard }
  | { type: "app_approval"; approval: AppApproval }
  | { type: "text"; delta: string }
  | { type: "done" }
  | { type: "error"; code: string; message: string };
export function parseChatInput(value: unknown): AgentChatInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some(key => !["messages", "responseStyle", "browserPreferred"].includes(key))) return null;
  if (body.browserPreferred !== undefined && typeof body.browserPreferred !== "boolean") return null;
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > 40) return null;
  const messages: ChatTurn[] = []; let characters = 0;
  for (const [index, item] of body.messages.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    if (Object.keys(item).some(key => !["role", "content"].includes(key))) return null;
    if (item.role !== (index % 2 === 0 ? "user" : "assistant") || typeof item.content !== "string" || !item.content.trim() || item.content.length > 6000) return null;
    characters += item.content.length;
    if (characters > 60_000) return null;
    messages.push({ role: item.role, content: item.content });
  }
  if (messages.at(-1)?.role !== "user") return null;
  if (body.responseStyle !== undefined && body.responseStyle !== "concise" && body.responseStyle !== "detailed") return null;
  return { messages, responseStyle: body.responseStyle === "detailed" ? "detailed" : "concise", ...(body.browserPreferred ? { browserPreferred: true } : {}) };
}
export async function consumeChatStream(response: Response, onEvent: (event: ChatStreamEvent) => void) {
  if (!response.body) throw new Error("The server returned an empty response.");
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let pending = ""; let finished = false;
  function flush() {
    let boundary;
    while ((boundary = pending.indexOf("\n\n")) >= 0) {
      const frame = pending.slice(0, boundary); pending = pending.slice(boundary + 2);
      const data = frame.split("\n").filter(line => line.startsWith("data: ")).map(line => line.slice(6)).join("\n");
      if (!data) continue;
      const event = JSON.parse(data) as ChatStreamEvent;
      if (event.type === "done" || event.type === "error") finished = true;
      onEvent(event);
    }
  }
  try {
    while (true) { const { value, done } = await reader.read(); if (done) break; pending += decoder.decode(value, { stream: true }); flush(); }
    pending += decoder.decode(); flush();
    if (!finished) throw new Error("The response was interrupted. Please try again.");
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
