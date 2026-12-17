import "server-only";
export const LOGIN_STORAGE_KEY = "__agentspace_session_storage_v1";
// These self-contained functions run inside the cloud browser, never in the model.
export function restoreSessionStorage(key: string) {
  if (!["http:", "https:"].includes(location.protocol)) return;
  try {
    const backup = JSON.parse(localStorage.getItem(key) || "null");
    if (backup && typeof backup === "object" && !Array.isArray(backup)) {
      for (const [name, value] of Object.entries(backup)) if (typeof value === "string" && sessionStorage.getItem(name) === null) sessionStorage.setItem(name, value);
      localStorage.removeItem(key);
    }
  } catch { /* A site's storage policy can deny access. Cookie context still persists. */ }
  window.addEventListener("pagehide", () => {
    try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(sessionStorage)))); } catch { /* Best effort when storage quota/policy allows. */ }
  });
}
export function saveSessionStorage(key: string) {
  if (!["http:", "https:"].includes(location.protocol)) return;
  try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(sessionStorage)))); } catch { /* Cookies/localStorage still persist in Browserbase's encrypted context. */ }
}
