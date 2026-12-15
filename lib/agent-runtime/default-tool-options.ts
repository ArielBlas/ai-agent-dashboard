// Client-safe labels shared by runtime status and the configuration panel.
export const defaultToolOptions = [
  { id: "web_search", name: "Web Search" },
  { id: "calculator", name: "Calculator" },
  { id: "current_time", name: "Date & Time" },
] as const;
export function defaultToolNames(searchEnabled: boolean) {
  return defaultToolOptions.filter(item => searchEnabled || item.id !== "web_search").map(item => item.id);
}
