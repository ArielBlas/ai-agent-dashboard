import type { CSSProperties } from "react";
import { getUserDashboard } from "@/lib/dashboards";
import { dashboardTemplates } from "@/lib/dashboard-options";
import { DashboardIcon } from "@/components/dashboards/dashboard-icon";
import { redirect } from "next/navigation";
import { Bot, Check, CircleHelp, Fingerprint, LayoutGrid, Mail, ShieldCheck, Sparkles, UserRound, Workflow } from "lucide-react";
import { getSession } from "@/lib/auth";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Brand } from "@/components/brand";

export default async function Dashboard() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const { user } = session;
  const dashboard = await getUserDashboard(user.id);
  if (!dashboard) redirect("/create-dashboard");
  const template = dashboardTemplates.find(option => option.id === dashboard.template);
  const initial = (user.name || user.email).slice(0, 1).toUpperCase();
  return <div className="dashboard-shell" style={{ "--dashboard-color": dashboard.color } as CSSProperties}>
    <a className="skip-link" href="#workspace">Skip to workspace</a>
    <aside className="dashboard-sidebar">
      <a className="brand-link" href="/dashboard" aria-label="Agent Dashboard home"><Brand /></a>
      <div className="workspace-switch"><span className="dashboard-identity-icon compact"><DashboardIcon name={dashboard.icon} size={19} /></span><span><strong className="dashboard-name-truncate" title={dashboard.name}>{dashboard.name}</strong><small>{template?.name || "Blank"} dashboard</small></span></div>
      <span className="sidebar-label">WORKSPACE</span>
      <nav className="dashboard-nav" aria-label="Workspace navigation"><a href="#workspace" className="nav-current"><LayoutGrid size={19} /> Overview</a><a href="#account"><UserRound size={19} /> My account</a><a href="#getting-started"><CircleHelp size={19} /> Getting started</a></nav>
      <div className="sidebar-note"><span className="sidebar-note-icon"><Sparkles size={19} /></span><h2>A little focus goes far.</h2><p>One space for everything you’re building toward.</p><a href="#getting-started">Find your starting point</a></div>
      <div className="sidebar-user"><span className="profile-avatar small">{initial}</span><span><strong>{user.name || "Your account"}</strong><small>Personal account</small></span><ShieldCheck size={17} /></div>
    </aside>
    <div className="dashboard-main">
      <header className="dashboard-header"><div className="dashboard-breadcrumb">Workspace <span>/</span> <strong>Overview</strong></div><div className="dashboard-header-actions"><span className="header-account">{user.name || "Your account"}</span><span className="profile-avatar small">{initial}</span><SignOutButton /></div></header>
      <main className="dashboard-content" id="workspace">
        <div className="dashboard-page-title"><div><span className="account-eyebrow">A LITTLE CLARITY FOR YOUR DAY</span><h1 className="dashboard-record-name">{dashboard.name}</h1><p className="account-description">Good ideas deserve a little room to grow.</p></div><span className="workspace-label"><DashboardIcon name={dashboard.icon} size={15} /> {template?.name || "Blank"} template</span></div>
        <section className="dashboard-welcome"><div><span className="welcome-tag"><Sparkles size={14} /> YOUR DASHBOARD IS READY</span><h2>Welcome aboard,<br />{user.name?.split(" ")[0] || "there"}.</h2><p>Your {template?.name.toLowerCase() || "blank"} starting point is saved. Make room for what comes next.</p><a href="#account" className="welcome-button">Explore your account</a></div><div className="welcome-art" aria-hidden="true"><div className="welcome-orbit" /><div className="welcome-orbit inner" /><span className="welcome-art-center"><DashboardIcon name={dashboard.icon} size={48} /></span><span className="welcome-art-satellite satellite-one"><Workflow size={23} /></span><span className="welcome-art-satellite satellite-two"><Sparkles size={23} /></span></div></section>
        <div className="dashboard-grid"><section id="account" className="dashboard-account panel"><div className="panel-heading"><h2>Your account</h2><span className="verified-badge"><ShieldCheck size={14} /> Signed in</span></div><div className="account-person"><span className="profile-avatar">{initial}</span><div><h3>{user.name || "Your account"}</h3><p>Make yourself at home.</p></div></div><dl className="profile-details"><div><dt><Mail size={16} /> Email address</dt><dd>{user.email}</dd></div><div><dt><Fingerprint size={16} /> Email verification</dt><dd>{user.emailVerified ? "Verified" : "Not yet verified"}</dd></div></dl></section>
        <section id="getting-started" className="dashboard-start panel"><div className="panel-heading"><h2>A good place to start</h2><span className="steps-badge">1 of 2</span></div><div className="onboarding-step"><span className="step-check"><Check size={15} /></span><div><h3>Your account is ready</h3><p>You’re signed in to your personal workspace.</p></div></div><div className="onboarding-step"><span className="step-future"><Bot size={17} /></span><div><h3>Make room for your first agent</h3><p>Agent management is coming next. Your workspace is ready when you are.</p><span className="coming-soon">Coming soon</span></div></div></section></div>
        <footer className="dashboard-footer"><span>Built for a little more possibility.</span><span><ShieldCheck size={14} /> Your private dashboard</span></footer>
      </main>
    </div>
  </div>;
}
