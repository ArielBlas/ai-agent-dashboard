export const dashboardIcons = ["layout", "sparkles", "rocket", "code", "briefcase", "coffee", "heart", "palette"] as const;
export const dashboardColors = [
  { value: "#3455e9", name: "Blue" }, { value: "#7c3aed", name: "Violet" },
  { value: "#db2777", name: "Pink" }, { value: "#dc2626", name: "Red" },
  { value: "#c2410c", name: "Orange" }, { value: "#047857", name: "Green" },
  { value: "#0e7490", name: "Teal" }, { value: "#475569", name: "Slate" },
] as const;
export const dashboardTemplates = [
  { id: "blank", name: "Blank", description: "A clean canvas. Make it entirely yours.", category: "Start fresh" },
  { id: "creator", name: "Creator", description: "A little space for your next big idea.", category: "Create & inspire" },
  { id: "daily", name: "Daily", description: "Bring a little clarity to your everyday.", category: "Find your rhythm" },
  { id: "business", name: "Business", description: "Keep your goals and plans in perspective.", category: "Think bigger" },
  { id: "developer", name: "Developer", description: "A home for projects, notes, and new builds.", category: "Build something" },
  { id: "student", name: "Student", description: "Make room for learning and fresh thinking.", category: "Stay curious" },
] as const;
export type DashboardIconName = typeof dashboardIcons[number];
export type DashboardTemplate = typeof dashboardTemplates[number]["id"];
export type DashboardInput = { name: string; icon: DashboardIconName; color: string; template: DashboardTemplate };

export function parseDashboardInput(value: unknown): DashboardInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 60 || /[\u0000-\u001f\u007f]/.test(body.name)) return null;
  if (!dashboardIcons.some(icon => icon === body.icon) || !dashboardColors.some(color => color.value === body.color)) return null;
  const template = body.template ?? "blank";
  if (!dashboardTemplates.some(option => option.id === template)) return null;
  return { name: body.name.trim(), icon: body.icon as DashboardIconName, color: body.color as string, template: template as DashboardTemplate };
}
