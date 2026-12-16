import { MaxTurnsExceededError } from "@openai/agents";
export class AgentRuntimeError extends Error {
  constructor(public code: string, message: string, public status = 503) { super(message); }
}
// Never send provider exception text, request bodies, credentials, or reasoning to the browser.
export function publicRuntimeError(error: unknown): AgentRuntimeError {
  if (error instanceof AgentRuntimeError) return error;
  if (error instanceof MaxTurnsExceededError) return new AgentRuntimeError("TURN_LIMIT", "This task reached its step limit. The browser is closing; continue with a smaller follow-up task.", 422);
  return new AgentRuntimeError("MODEL_REQUEST_FAILED", "The AI provider could not complete this request. Please try again.", 502);
}
