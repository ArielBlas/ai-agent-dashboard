"use client";
import { useRouter } from "next/navigation";
import { ChevronDown,LayoutGrid } from "lucide-react";
import { useEffect,useRef,useState,type ReactNode } from "react";
import type { WidgetRecord } from "@/lib/widgets/contracts";
import { useWidgets } from "./use-widgets";
import { WidgetCard } from "./widget-card";
export function WidgetsBoard({dashboardId,empty,preview=false}:{dashboardId:string;empty:ReactNode;preview?:boolean}){
  const {widgets,loading,error,refresh}=useWidgets(`dashboardId=${encodeURIComponent(dashboardId)}`,preview),router=useRouter();
  if(preview)return <>{empty}</>;
  if(loading)return <section className="wg-board" aria-label="Loading widgets"><div className="wg-board-heading"><LayoutGrid size={19}/><h1>Your dashboard</h1></div><div className="wg-loading" role="status">Loading your widgets…</div></section>;
  if(error&&!widgets.length)return <section className="wg-board"><p role="alert">{error}</p><button className="wg-retry" onClick={()=>void refresh()}>Try again</button></section>;
  if(!widgets.length)return <>{empty}</>;
  return <section className="wg-board"><div className="wg-board-heading"><div><span>YOUR WORKSPACE, AT A GLANCE</span><h1>Your dashboard</h1><p>Insights and useful things, kept together.</p></div><span className="wg-count"><LayoutGrid size={14}/>{widgets.length} {widgets.length===1?"widget":"widgets"}</span></div>{error&&<p role="status" className="wg-error">{error}</p>}<div className="wg-grid">{widgets.map(widget=><WidgetCard key={widget.id} widget={widget} onEdit={item=>router.push(`/dashboard/agents/${item.agentId}?editWidget=${item.id}`)} onSchedule={item=>router.push(`/dashboard/agents/${item.agentId}?scheduleWidget=${item.id}`)}/>)}</div></section>;
}
export function AgentWidgets({agentId,onEdit}:{agentId:string;onEdit:(widget:WidgetRecord)=>void}){
  const strip=useRef<HTMLDivElement>(null);const previousIds=useRef(new Set<string>());const [collapsed,setCollapsed]=useState(false);
  const {widgets,error,refresh}=useWidgets(`agentId=${encodeURIComponent(agentId)}`,agentId==="demo");
  useEffect(()=>{if(widgets.some(widget=>!previousIds.current.has(widget.id)))strip.current?.scrollTo({left:0});previousIds.current=new Set(widgets.map(widget=>widget.id));},[widgets]);
  if(!widgets.length)return error?<div className="wg-strip-error" role="status">Pinned widgets are unavailable. <button onClick={()=>void refresh()}>Retry</button></div>:null;
  return <section className="wg-agent-section" aria-label="Agent widgets"><div className="wg-strip-heading"><button className="wg-strip-toggle" aria-label={collapsed?"Show pinned widgets":"Hide pinned widgets"} aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}><LayoutGrid size={13}/> PINNED WIDGETS<ChevronDown size={12} style={{transform:collapsed?"rotate(-90deg)":undefined}}/></button><small>{widgets.length} · scroll to explore</small></div>{error&&<p className="wg-error" role="status">{error}</p>}{!collapsed&&<div ref={strip} className="wg-strip" tabIndex={0} aria-label="Scroll through agent widgets">{widgets.map(widget=><WidgetCard key={widget.id} widget={widget} onEdit={onEdit} onSchedule={item=>window.dispatchEvent(new CustomEvent("schedule-widget",{detail:item.id}))} compact/>)}</div>}</section>;
}
