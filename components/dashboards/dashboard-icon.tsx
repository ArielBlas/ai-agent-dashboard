import { BriefcaseBusiness, Code2, Coffee, Heart, LayoutGrid, Palette, Rocket, Sparkles } from "lucide-react";
import type { DashboardIconName } from "@/lib/dashboard-options";
const icons = { layout: LayoutGrid, sparkles: Sparkles, rocket: Rocket, code: Code2, briefcase: BriefcaseBusiness, coffee: Coffee, heart: Heart, palette: Palette };
export function DashboardIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Icon = icons[name as DashboardIconName] ?? LayoutGrid;
  return <Icon size={size} aria-hidden="true" />;
}
