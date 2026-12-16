import "server-only";
export const BROWSER_MAX_TURNS = 24;
export const BROWSER_RUN_MS = 240_000;
export const BROWSER_SESSION_SECONDS = 300;
export function browserConfigured() {
  return Boolean(process.env.BROWSERBASE_API_KEY && process.env.BROWSERBASE_PROJECT_ID) && process.env.BROWSERBASE_ENABLED !== "false";
}
export function browserToolNames() { return ["browser_navigate", "browser_read", "browser_observe", "browser_act", "browser_scroll", "browser_wait_for_user", "browser_close"]; }
