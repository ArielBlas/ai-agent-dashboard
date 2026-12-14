export const agentAvatars = [
  { id: "orbit", name: "Orbit", description: "Your friendly little robot" },
  { id: "mochi", name: "Mochi", description: "A curious cat companion" },
  { id: "sprout", name: "Sprout", description: "A fresh-thinking little helper" },
  { id: "nova", name: "Nova", description: "A bright spark of personality" },
  { id: "pixel", name: "Pixel", description: "A cheerful square-shaped bot" },
  { id: "bear", name: "Teddy", description: "A warm and thoughtful friend" },
  { id: "owl", name: "Ollie", description: "A wise little night owl" },
  { id: "cosmo", name: "Cosmo", description: "An explorer for your next idea" },
] as const;
export const agentColors = [
  { value: "#3455e9", name: "Blue" }, { value: "#7c3aed", name: "Violet" },
  { value: "#db2777", name: "Pink" }, { value: "#dc2626", name: "Coral" },
  { value: "#c2410c", name: "Amber" }, { value: "#047857", name: "Green" },
  { value: "#0e7490", name: "Teal" }, { value: "#475569", name: "Slate" },
] as const;
export const agentProviders = [
  { id: "platform-openai", name: "Built-in agent · OpenAI", shortName: "OpenAI", connectionType: "platform" },
  { id: "claude", name: "Claude subscription", shortName: "Claude", connectionType: "subscription" },
  { id: "codex", name: "Codex subscription", shortName: "Codex", connectionType: "subscription" },
  { id: "chatgpt", name: "ChatGPT subscription", shortName: "ChatGPT", connectionType: "subscription" },
  { id: "cursor", name: "Cursor subscription", shortName: "Cursor", connectionType: "subscription" },
  { id: "gemini", name: "Gemini connection", shortName: "Gemini", connectionType: "subscription" },
  { id: "custom", name: "Other compatible model", shortName: "Custom model", connectionType: "external" },
  { id: "kimi", name: "Kimi subscription", shortName: "Kimi", connectionType: "subscription" },
] as const;
export type AgentAvatarName = typeof agentAvatars[number]["id"];
export type AgentProvider = typeof agentProviders[number]["id"];
export type AgentConnectionType = "platform" | "subscription" | "external";
export type AgentInput = { name: string; avatar: AgentAvatarName; color: string; provider: AgentProvider; instructions: string; requestId: string };
export type AgentDetails = Omit<AgentInput, "requestId"> & { id: string; connectionType: AgentConnectionType; createdAt: string };
export function parseAgentInput(value: unknown): AgentInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 60 || /[\u0000-\u001f\u007f]/.test(body.name)) return null;
  if (!agentAvatars.some(option => option.id === body.avatar) || !agentColors.some(option => option.value === body.color) || !agentProviders.some(option => option.id === body.provider)) return null;
  if (body.instructions != null && (typeof body.instructions !== "string" || body.instructions.length > 4000 || /\u0000/.test(body.instructions))) return null;
  if (typeof body.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)) return null;
  return { name: body.name.trim(), avatar: body.avatar as AgentAvatarName, color: body.color as string, provider: body.provider as AgentProvider, instructions: typeof body.instructions === "string" ? body.instructions.trim() : "", requestId: body.requestId };
}

export type AgentConfigurationInput = Pick<AgentInput, "name" | "avatar" | "instructions">;
export function parseAgentConfiguration(value: unknown): AgentConfigurationInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some(key => !["name", "avatar", "instructions"].includes(key))) return null;
  if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 60 || /[\u0000-\u001f\u007f]/.test(body.name)) return null;
  if (!agentAvatars.some(option => option.id === body.avatar)) return null;
  if (typeof body.instructions !== "string" || body.instructions.length > 4000 || /\u0000/.test(body.instructions)) return null;
  return { name: body.name.trim(), avatar: body.avatar as AgentAvatarName, instructions: body.instructions.trim() };
}
