import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getUserDashboard } from "@/lib/dashboards";
import { CreateDashboardForm } from "@/components/dashboards/create-dashboard-form";
export default async function CreateDashboard() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (await getUserDashboard(session.user.id)) redirect("/dashboard");
  return <CreateDashboardForm />;
}
