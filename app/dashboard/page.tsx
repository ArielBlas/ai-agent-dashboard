import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getUserDashboard } from "@/lib/dashboards";
import { DashboardWorkspace } from "@/components/dashboards/dashboard-workspace";

export default async function Dashboard() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const dashboard = await getUserDashboard(session.user.id);
  if (!dashboard) redirect("/create-dashboard");
  return <DashboardWorkspace
    dashboard={{ id: dashboard.id, name: dashboard.name, icon: dashboard.icon, color: dashboard.color }}
    user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
  />;
}
