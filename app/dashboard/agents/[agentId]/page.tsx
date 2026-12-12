import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getUserDashboard } from "@/lib/dashboards";
import { getUserAgents } from "@/lib/agents";
import { DashboardWorkspace } from "@/components/dashboards/dashboard-workspace";

export default async function AgentChatPage({ params }: { params: Promise<{ agentId: string }> }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const dashboard = await getUserDashboard(session.user.id);
  if (!dashboard) redirect("/create-dashboard");
  const { agentId } = await params;
  const agents = await getUserAgents(session.user.id);
  // Resolve only against this user's records, including on direct URL visits.
  if (agentId !== "demo" && !agents.some(agent => agent.id === agentId)) notFound();
  return <DashboardWorkspace
    initialAgents={agents}
    initialAgentId={agentId}
    dashboard={{ id: dashboard.id, name: dashboard.name, icon: dashboard.icon, color: dashboard.color }}
    user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
  />;
}
