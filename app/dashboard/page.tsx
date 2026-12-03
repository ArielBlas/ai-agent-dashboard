import { redirect } from "next/navigation";
import { Bot, LayoutDashboard, ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { SignOutButton } from "@/components/auth/sign-out-button";

export default async function Dashboard() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const { user } = session;
  return <main className="dashboard-shell">
    <header className="dashboard-header"><span className="account-brand"><Bot size={27} /> Agent Dashboard</span><SignOutButton /></header>
    <div className="dashboard-content"><span className="account-eyebrow"><LayoutDashboard size={16} /> YOUR WORKSPACE</span>
      <h1>Welcome, {user.name || "there"}.</h1><p className="account-description">You’re signed in and ready to get started.</p>
      <section className="dashboard-profile"><div className="profile-avatar">{(user.name || user.email).slice(0, 1).toUpperCase()}</div><div><h2>{user.name || "Your account"}</h2><p>{user.email}</p></div><span className="profile-status"><ShieldCheck size={18} /> Signed in</span></section>
      <section className="dashboard-empty"><Bot size={40} /><h2>A fresh start for your agents</h2><p>Your workspace is ready. Agent management features will live here as you build them.</p></section>
    </div>
  </main>;
}
