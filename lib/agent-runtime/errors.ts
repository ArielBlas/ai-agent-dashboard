export class AgentRuntimeError extends Error {
  constructor(public code: string, message: string, public status = 503) { super(message); }
}
// Never send provider exception text, request bodies, credentials, or reasoning to the browser.
export function publicRuntimeError(error: unknown): AgentRuntimeError {
  if (error instanceof AgentRuntimeError) return error;
  return new AgentRuntimeError("MODEL_REQUEST_FAILED", "The AI provider could not complete this request. Please try again.", 502);
}
