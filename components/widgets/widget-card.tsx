"use client";
import { useState,type CSSProperties } from "react";
import { BarChart3,CalendarClock,CalendarDays,Check,CheckCircle2,ExternalLink,Globe2,Github,Slack,Mail,MoreHorizontal,NotebookText,Pencil,RefreshCw,Sparkles,Trash2 } from "lucide-react";
import { Dialog,DialogContent,DialogTitle,DialogDescription } from "@/components/ui/dialog";
import type { WidgetData,WidgetDesign,WidgetRecord,WidgetSize } from "@/lib/widgets/contracts";
import { sizeLayouts } from "@/lib/widgets/contracts";
import { notifyWidgets } from "./use-widgets";
const colors={blue:"#3455e9",violet:"#8251d9",teal:"#098b8a",orange:"#d77728",rose:"#d64f7d",slate:"#475569"};
function WidgetIcon({name}:{name:WidgetData["icon"]}){
  if(name==="github")return <Github size={20} aria-label="GitHub"/>;
  if(name==="slack")return <Slack size={20} aria-label="Slack"/>;
  const Icon={sparkles:Sparkles,chart:BarChart3,calendar:CalendarDays,mail:Mail,tasks:CheckCircle2,globe:Globe2,notion:NotebookText}[name];return <Icon size={20} strokeWidth={1.7}/>;
}
export function WidgetVisual({data,design,size="medium",preview=false,compact=false}:{data:WidgetData;design:WidgetDesign;size?:WidgetSize;preview?:boolean;compact?:boolean}){
  const base=sizeLayouts[size];const layout=compact?{...base,metricLimit:size==="small"?1:3,itemLimit:2,chartHeight:28}:base;const points=data.points.slice(0,size==="small"?8:24);const maximum=Math.max(...points.map(point=>point.value),1);
  return <div className={`wg-visual wg-${design.style} wg-${size}${preview?" wg-preview":""}`} style={{"--wg-accent":colors[design.accent]} as CSSProperties}>
    <header className="wg-heading"><span className="wg-icon"><WidgetIcon name={data.icon}/></span><div><span className="wg-eyebrow">{data.kind==="chart"?"AT A GLANCE":data.kind==="list"?"YOUR OVERVIEW":"WORKSPACE INSIGHTS"}</span><h3>{data.title}</h3></div><span className="wg-decoration" aria-hidden="true"><MoreHorizontal size={18}/></span></header>
    {!compact&&size!=="small"&&data.description&&<p className="wg-description">{data.description}</p>}
    {data.kind==="metrics"&&<div className="wg-metrics">{data.metrics.slice(0,layout.metricLimit).map((metric,index)=><div key={index}><small>{metric.label}</small><strong>{metric.value}</strong>{metric.change&&<span>{metric.change}</span>}</div>)}</div>}
    {data.kind==="chart"&&<div className="wg-chart" role="img" aria-label={points.map(point=>`${point.label}: ${point.value}`).join(", ")}><div className="wg-bars" style={{height:layout.chartHeight}}>{points.map((point,index)=><div className="wg-bar-column" key={index}><span title={`${point.label}: ${point.value}`} style={{height:`${Math.max(point.value/maximum*100,point.value===0?1:3)}%`}}/><small>{point.label}</small></div>)}</div></div>}
    {data.kind==="list"&&<ul className="wg-items">{data.items.slice(0,layout.itemLimit).map((item,index)=><li key={index}><span className={`wg-item-dot${item.done?" done":""}`}>{item.done?<Check size={11}/>:index+1}</span><div><strong>{item.label}</strong>{!compact&&size!=="small"&&item.detail&&<small>{item.detail}</small>}</div></li>)}</ul>}
    {data.kind==="summary"&&<p className="wg-summary">{compact?data.summary.slice(0,100)+(data.summary.length>100?"…":""):size==="small"?data.summary.slice(0,170)+(data.summary.length>170?"…":""):size==="medium"?data.summary.slice(0,500)+(data.summary.length>500?"…":""):data.summary}</p>}
    {!preview&&!compact&&size!=="small"&&data.sources.length>0&&<div className="wg-sources">{data.sources.slice(0,size==="large"?8:2).map((source,index)=><a key={index} href={source.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={11}/>{source.title||"Source"}</a>)}</div>}
  </div>;
}
export function WidgetCard({widget,onEdit,onSchedule,compact=false}:{widget:WidgetRecord;compact?:boolean;onSchedule?:(widget:WidgetRecord)=>void;onEdit:(widget:WidgetRecord)=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[confirm,setConfirm]=useState(false);
  async function mutate(method:string,body?:unknown){
    if(busy)return;setBusy(true);setError("");
    try{const response=await fetch(`/api/widgets/${widget.id}`,{method,headers:{"content-type":"application/json"},body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok)throw new Error(data.message||"Widget could not be updated.");notifyWidgets();setConfirm(false);}
    catch(error){setError(error instanceof Error?error.message:"Widget could not be updated.");}finally{setBusy(false);}
  }
  return <article className={`wg-card wg-card-${widget.size}${compact?" wg-compact":""}`} aria-label={widget.data.title}>
    <WidgetVisual data={widget.data} design={widget.design} size={widget.size} compact={compact}/>
    <div className="wg-card-toolbar"><div className="wg-sizes" aria-label="Widget size">{(["small","medium","large"] as const).map(size=><button key={size} title={`${size[0].toUpperCase()+size.slice(1)} size`} aria-label={`Set ${widget.data.title} size to ${size}`} aria-pressed={widget.size===size} disabled={busy} onClick={()=>void mutate("PATCH",{size})}>{size[0].toUpperCase()}</button>)}</div><div className="wg-card-actions">{onSchedule&&<button title="Edit automatic updates" aria-label={`Schedule updates for ${widget.data.title}`} onClick={()=>onSchedule(widget)}><CalendarClock size={14}/></button>}<button title="Edit with agent" aria-label={`Edit ${widget.data.title} with agent`} onClick={()=>onEdit(widget)}><Pencil size={14}/></button>{widget.schedule.frequency!=="none"&&<button disabled={busy||widget.refreshStatus==="running"} title="Refresh now" aria-label={`Refresh ${widget.data.title}`} onClick={()=>void mutate("POST",{action:"refresh"})}><RefreshCw size={14} className={busy||widget.refreshStatus==="running"?"animate-spin":""}/></button>}<button disabled={busy} title="Delete widget" aria-label={`Delete ${widget.data.title}`} onClick={()=>setConfirm(true)}><Trash2 size={14}/></button></div></div>
    <footer className="wg-status"><span className={`wg-status-dot ${widget.refreshStatus==="error"||widget.scheduleStatus==="needs_attention"?"warning":""}`}/><span>{widget.refreshStatus==="running"?"Updating…":widget.refreshStatus==="error"?"Update failed · showing saved data":widget.scheduleStatus==="draft"?"Confirm automatic updates":widget.scheduleStatus==="paused"?"Updates paused":widget.scheduleStatus==="active"?`${widget.schedule.frequency.replace("_"," ")} · ${widget.schedule.timezone}`:widget.scheduleStatus==="needs_attention"?"Automatic updates need setup":"Saved data"}</span><time dateTime={widget.dataUpdatedAt} title={new Date(widget.dataUpdatedAt).toLocaleString()}>Updated {new Date(widget.dataUpdatedAt).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</time></footer>
    {(error||widget.error)&&<p className="wg-error" role="status">{error||widget.error}</p>}
    {widget.scheduleStatus==="needs_attention"&&<button className="wg-retry" disabled={busy} onClick={()=>void mutate("POST",{action:"retry_schedule"})}>Retry automatic updates</button>}
    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent className="dw-dialog"><DialogTitle>Delete this widget?</DialogTitle><DialogDescription>Remove {widget.data.title} from your dashboard and agent chat. Its automatic updates will stop.</DialogDescription><div className="wg-dialog-actions"><button onClick={()=>setConfirm(false)} disabled={busy}>Cancel</button><button className="wg-danger" disabled={busy} onClick={()=>void mutate("DELETE")}>{busy?"Deleting…":"Delete widget"}</button></div>{error&&<p role="alert">{error}</p>}</DialogContent></Dialog>
  </article>;
}
