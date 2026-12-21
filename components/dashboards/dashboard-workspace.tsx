"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { WidgetsBoard } from "@/components/widgets/widgets-board";
import { AppsPage } from "@/components/apps/apps-page";
import type { AppsResponse } from "@/lib/apps/catalog";
import { AgentChatWorkspace } from "@/components/agents/agent-chat-workspace";
import { demoChatAgent } from "@/lib/agent-chat-demo";
import { useState, type CSSProperties, type FormEvent } from "react";
import { Bell, Bot, Check, ChevronDown, ChevronsUpDown, CircleHelp, LayoutGrid, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Plug, Settings2, Sparkles, UserRound, X } from "lucide-react";
import { CreateAgentDialog } from "@/components/agents/create-agent-dialog";
import { AgentAvatar as CharacterAvatar } from "@/components/agents/agent-avatar";
import { type AgentDetails } from "@/lib/agent-options";
import { Brand } from "@/components/brand";
import { DashboardIcon } from "@/components/dashboards/dashboard-icon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { authAction } from "@/lib/auth-client";
import { dashboardColors } from "@/lib/dashboard-options";

export type WorkspaceDashboard = { id: string; name: string; icon: string; color: string; preview?: boolean };
export type WorkspaceAgent = AgentDetails;
type WorkspaceUser = { name: string; email: string; image?: string | null };
type Panel = "dashboard" | "bot" | "settings" | null;

function UserAvatar({ user }: { user: WorkspaceUser }) {
  return <Avatar className="dw-user-avatar"><AvatarImage src={user.image || undefined} alt="" referrerPolicy="no-referrer" /><AvatarFallback>{(user.name || user.email).slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>;
}
function AgentAvatar({ agent }: { agent: WorkspaceAgent }) {
  return <span className="dw-agent-character"><CharacterAvatar avatar={agent.avatar} color={agent.color} size={36} /></span>;
}
function WidgetsIllustration() {
  return <div className="dw-illustration" aria-hidden="true"><div className="dw-illustration-halo" /><div className="dw-widget-card widget-back"><i /><span /><span /></div><div className="dw-widget-card widget-front"><div className="dw-widget-card-top"><span /><i /><i /><i /></div><div className="dw-widget-card-body"><div /><div><span /><span /><span /></div></div></div><div className="dw-widget-tile"><LayoutGrid size={28} strokeWidth={1.5} /></div><span className="dw-illustration-spark"><Sparkles size={17} strokeWidth={1.5} /></span></div>;
}

export function DashboardWorkspace({ dashboard, user, initialAgents = [], initialAgentId, initialView = "dashboard", initialApps }: { dashboard: WorkspaceDashboard; user: WorkspaceUser; initialAgents?: WorkspaceAgent[]; initialAgentId?: string; initialView?: "dashboard" | "apps"; initialApps?: AppsResponse }) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dashboards, setDashboards] = useState([dashboard]);
  const [selected, setSelected] = useState(dashboard);
  const [agents, setAgents] = useState(initialAgents);
  const [panel, setPanel] = useState<Panel>(null);
  const [demoAgent, setDemoAgent] = useState(demoChatAgent);
  const activeAgent = initialAgentId === "demo" ? demoAgent : agents.find(agent => agent.id === initialAgentId) ?? initialAgents.find(agent => agent.id === initialAgentId) ?? null;
  const [notice, setNotice] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const isMobile = useIsMobile();
  const openPanel = (next: Panel) => { setMobileOpen(false); setPanel(next); };
  async function signOut() {
    setSigningOut(true);
    try { await authAction("sign-out"); window.location.replace("/sign-in"); }
    catch { setNotice("Unable to sign out. Please try again."); setSigningOut(false); }
  }
  function sidebar(rail: boolean, mobile = false) {
    return <aside id={mobile ? "workspace-sidebar-mobile" : "workspace-sidebar"} className={`dw-sidebar${rail ? " dw-sidebar-rail" : ""}`} aria-label="Workspace sidebar">
      <div className="dw-brand-row"><a href="/dashboard" className="brand-link" aria-label="agentspace home" title={rail ? "agentspace" : undefined}><Brand /></a>{mobile && <button className="dw-icon-button" onClick={() => setMobileOpen(false)} aria-label="Close sidebar"><X size={19} /></button>}</div>
      <div className="dw-sidebar-top"><DropdownMenu><DropdownMenuTrigger className="dw-dashboard-picker" aria-label={`Select dashboard. Current: ${selected.name}`} title={rail ? selected.name : undefined}><span className="dw-dashboard-icon" style={{ backgroundColor: selected.color }}><DashboardIcon name={selected.icon} size={18} /></span><span className="dw-sidebar-text dw-picker-text"><small>YOUR DASHBOARD</small><strong>{selected.name}</strong></span><ChevronsUpDown size={15} className="dw-sidebar-text dw-picker-chevron" /></DropdownMenuTrigger><DropdownMenuContent className="dw-dropdown dw-dashboard-menu" side={rail ? "right" : "bottom"} sideOffset={8}><DropdownMenuGroup><DropdownMenuLabel className="dw-menu-label">Your dashboards</DropdownMenuLabel>{dashboards.map(item => <DropdownMenuItem key={item.id} className="dw-menu-item" onClick={() => { setSelected(item); setMobileOpen(false); if (activeAgent) router.push("/dashboard"); }}><span className="dw-dashboard-icon small" style={{ backgroundColor: item.color }}><DashboardIcon name={item.icon} size={16} /></span><span className="dw-menu-dashboard-name">{item.name}{item.preview && <small>Preview</small>}</span>{selected.id === item.id && <Check size={15} className="dw-menu-check" />}</DropdownMenuItem>)}</DropdownMenuGroup><DropdownMenuSeparator /><DropdownMenuItem className="dw-menu-item dw-menu-create" onClick={() => openPanel("dashboard")}><Plus size={17} /> Create new dashboard</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      <nav className="dw-primary-nav" aria-label="Workspace"><button className={`dw-nav-item${activeAgent || initialView === "apps" ? "" : " dw-nav-active"}`} aria-current={activeAgent || initialView === "apps" ? undefined : "page"} aria-label="Dashboard" title={rail ? "Dashboard" : undefined} onClick={() => { setMobileOpen(false); if (activeAgent || initialView === "apps") router.push("/dashboard"); else document.getElementById("workspace-canvas")?.focus(); }}><LayoutGrid size={19} /><span className="dw-sidebar-text">Dashboard</span></button><Link href="/dashboard/apps" className={`dw-nav-item${initialView === "apps" ? " dw-nav-active" : ""}`} aria-current={initialView === "apps" ? "page" : undefined} title={rail ? "Apps" : undefined} onClick={() => setMobileOpen(false)}><Plug size={19}/><span className="dw-sidebar-text">Apps</span></Link><button className="dw-create-agent" aria-label="Create AI Agent Bot" title={rail ? "Create AI Agent Bot" : undefined} onClick={() => openPanel("bot")}><Plus size={19} /><span className="dw-sidebar-text">Create AI Agent Bot</span></button></nav></div>
      <section className="dw-agents" aria-label="Your AI agents"><div className="dw-agents-heading"><span className="dw-sidebar-text">YOUR AGENTS</span><span className="dw-agents-count dw-sidebar-text">{agents.length}</span><Bot size={18} className="dw-rail-agents-icon" aria-hidden="true" /></div>{agents.length ? <ul className="dw-agent-list">{agents.map(agent => <li key={agent.id}><Link href={`/dashboard/agents/${agent.id}`} className={`dw-agent-item${activeAgent?.id === agent.id ? " dw-agent-item-active" : ""}`} aria-current={activeAgent?.id === agent.id ? "page" : undefined} aria-label={`Chat with ${agent.name}`} title={rail ? agent.name : undefined} onClick={() => setMobileOpen(false)}><AgentAvatar agent={agent} /><span className="dw-sidebar-text dw-agent-name">{agent.name}</span></Link></li>)}</ul> : <div className="dw-agents-empty" title={rail ? "No agents yet. Create your first AI agent bot." : undefined}><span className="dw-agents-empty-icon"><Bot size={23} strokeWidth={1.5} /></span><div className="dw-sidebar-text"><h2>No agents yet</h2><p>A little help for your next big idea. Your agents will live here.</p><button onClick={() => openPanel("bot")}>Create your first agent</button><Link href="/dashboard/agents/demo" className="dw-agent-demo-link" onClick={() => setMobileOpen(false)}>Preview a sample chat</Link></div><span className="sr-only">No AI agents created yet.</span></div>}</section>
      <div className="dw-sidebar-bottom"><button className="dw-nav-item" aria-label="Settings" title={rail ? "Settings" : undefined} onClick={() => openPanel("settings")}><Settings2 size={19} /><span className="dw-sidebar-text">Settings</span></button><button className="dw-sidebar-account" aria-label={`Account settings for ${user.name || user.email}`} title={rail ? user.name || user.email : undefined} onClick={() => openPanel("settings")}><UserAvatar user={user} /><span className="dw-sidebar-text dw-account-text"><strong>{user.name || "Your account"}</strong><small>Personal account</small></span><ChevronDown size={15} className="dw-sidebar-text" /></button></div>
    </aside>;
  }
  return <div className={`dw-shell${collapsed ? " dw-collapsed" : ""}${activeAgent ? " dw-shell-chat" : ""}`}>
    <a className="skip-link" href="#workspace-canvas">Skip to dashboard</a>
    {sidebar(collapsed || isMobile)}
    <div className="dw-main"><header className="dw-header"><div className="dw-header-left"><button className="dw-icon-button dw-sidebar-toggle" aria-label={isMobile ? "Expand sidebar" : collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={isMobile ? mobileOpen : !collapsed} aria-controls={isMobile ? "workspace-sidebar-mobile" : "workspace-sidebar"} title={isMobile || collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => isMobile ? setMobileOpen(true) : setCollapsed(!collapsed)}>{collapsed || isMobile ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}</button><span className="dw-header-divider" /><div className="dw-header-title"><span>{activeAgent ? "Agent chat" : initialView === "apps" ? "Apps" : "Dashboard"}</span><span className="dw-header-dashboard">{activeAgent?.name || (initialView === "apps" ? "Connections" : selected.name)}</span></div>{selected.preview && <span className="dw-header-preview">Preview</span>}</div>
      <div className="dw-header-right"><Popover><PopoverTrigger className="dw-icon-button" aria-label="Notifications" title="Notifications"><Bell size={20} strokeWidth={1.7} /></PopoverTrigger><PopoverContent align="end" sideOffset={13} className="dw-notifications"><PopoverTitle>Notifications</PopoverTitle><div className="dw-notification-empty"><span><Bell size={22} strokeWidth={1.5} /></span><strong>All caught up.</strong><PopoverDescription>No notifications to show right now.</PopoverDescription></div></PopoverContent></Popover><span className="dw-header-divider" /><DropdownMenu><DropdownMenuTrigger className="dw-avatar-button" aria-label="Open account menu" title="Your account"><UserAvatar user={user} /></DropdownMenuTrigger><DropdownMenuContent className="dw-dropdown dw-account-menu" align="end" sideOffset={12}><DropdownMenuGroup><DropdownMenuLabel className="dw-menu-account"><strong>{user.name || "Your account"}</strong><span>{user.email}</span></DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem className="dw-menu-item" onClick={() => openPanel("settings")}><UserRound size={17} /> Your account</DropdownMenuItem><DropdownMenuItem className="dw-menu-item" onClick={() => openPanel("settings")}><Settings2 size={17} /> Settings</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="dw-menu-item" disabled={signingOut} onClick={signOut}><LogOut size={17} /> {signingOut ? "Signing out…" : "Sign out"}</DropdownMenuItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu></div>
    </header>
    <main className={`dw-content${activeAgent ? " dw-content-chat" : ""}`} id="workspace-canvas" tabIndex={-1} aria-label={activeAgent ? `${activeAgent.name} chat workspace` : `${selected.name} dashboard`}>{activeAgent ? <AgentChatWorkspace key={activeAgent.id} agent={activeAgent} userName={user.name || "You"} onAgentUpdated={updated => { if (updated.id === "demo") setDemoAgent(updated); else setAgents(previous => previous.some(item => item.id === updated.id) ? previous.map(item => item.id === updated.id ? updated : item) : [...previous, updated]); }} /> : initialView === "apps" ? <AppsPage initial={initialApps}/> : <WidgetsBoard dashboardId={selected.id} preview={selected.preview} empty={<section className="dw-empty-canvas"><div className="dw-widgets-empty"><WidgetsIllustration /><span className="dw-empty-eyebrow">A LITTLE ROOM FOR POSSIBILITY</span><h1>No widgets added yet.</h1><p>Your dashboard is a fresh canvas.<br />Bring your ideas together, one widget at a time.</p></div></section>} />}</main></div>
    <Dialog open={mobileOpen && isMobile} onOpenChange={setMobileOpen}><DialogContent className="dw-mobile-drawer" showCloseButton={false}><DialogTitle className="sr-only">Workspace navigation</DialogTitle><DialogDescription className="sr-only">Choose a dashboard, browse agents, or open settings.</DialogDescription>{sidebar(false, true)}</DialogContent></Dialog>
    <Dialog open={panel !== null && panel !== "bot"} onOpenChange={open => { if (!open) setPanel(null); }}><DialogContent className="dw-dialog">
      {panel === "dashboard" && <PreviewCreate onCreate={(item) => { setDashboards(previous => [...previous, item]); setSelected(item); setPanel(null); setNotice("Dashboard preview added. It will be cleared when you refresh."); }} />}
      {panel === "settings" && <><span className="dw-dialog-symbol"><Settings2 size={23} /></span><DialogTitle>Workspace settings</DialogTitle><DialogDescription>A little overview of your personal space.</DialogDescription><div className="dw-settings-person"><UserAvatar user={user} /><div><strong>{user.name || "Your account"}</strong><span>{user.email}</span></div></div><dl className="dw-settings-details"><div><dt>Selected dashboard</dt><dd>{selected.name}</dd></div><div><dt>Appearance</dt><dd>Light · Blue</dd></div></dl><p className="dw-dialog-note"><CircleHelp size={16} /> More workspace preferences are coming soon.</p><button className="dw-dialog-secondary" disabled={signingOut} onClick={signOut}><LogOut size={16} /> {signingOut ? "Signing out…" : "Sign out"}</button></>}

    </DialogContent></Dialog>
    {panel === "bot" && <CreateAgentDialog onClose={() => setPanel(null)} onCreated={agent => { setAgents(previous => previous.some(item => item.id === agent.id) ? previous : [...previous, agent]); setPanel(null); setNotice(`${agent.name} is ready in your sidebar. Provider connections are coming later.`); }} />}
    {notice && <div className="dw-toast" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={16} /></button></div>}
  </div>;
}

function PreviewCreate({ onCreate }: { onCreate: (item: WorkspaceDashboard) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(dashboardColors[0].value);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    onCreate({ id: `preview-${crypto.randomUUID()}`, name: name.trim(), color, icon: "layout", preview: true });
  }
  return <><span className="dw-dialog-symbol"><LayoutGrid size={24} /></span><DialogTitle>Create new dashboard</DialogTitle><DialogDescription>Make a little room for your next idea.</DialogDescription><form className="dw-preview-form" onSubmit={submit}><label htmlFor="workspace-preview-name">Dashboard name</label><input id="workspace-preview-name" value={name} onChange={event => setName(event.target.value)} placeholder="e.g. My creative space" required maxLength={60} autoComplete="off" /><fieldset><legend>Dashboard color</legend><div className="dw-preview-colors">{dashboardColors.slice(0, 6).map(option => <label key={option.value} style={{ "--swatch": option.value } as CSSProperties}><input type="radio" name="preview-color" checked={color === option.value} onChange={() => setColor(option.value)} aria-label={option.name} /><span>{color === option.value && <Check size={15} />}</span></label>)}</div></fieldset><p className="dw-dialog-note">UI preview only. Additional dashboards added here stay in this session and aren’t saved.</p><button className="account-button primary" type="submit">Add dashboard preview</button></form></>;
}
