"use client";
import { CheckCircle2,LoaderCircle,Link2,AlertCircle,ArrowUpRight } from "lucide-react";
import { appById,type AppId } from "@/lib/apps/catalog";
import type { AppCard } from "@/lib/apps/contracts";
import { AppIcon } from "./app-icon";
import { useAppConnections } from "./use-app-connections";
import Link from "next/link";
function ConnectionPrompt({appId,onVerified}:{appId:AppId;onVerified:(id:AppId)=>void}){
  const {data,busy,error,loading,connect,refresh,watch}=useAppConnections(undefined,onVerified);const verified=data?.connections.some(item=>item.appId===appId&&item.status==="connected");
  return <><div className="app-chat-connect-actions">{verified?<span><CheckCircle2 size={14}/>Connection verified</span>:<button disabled={Boolean(busy)||!data?.configured} onClick={()=>connect(appId)}>{busy===appId?<LoaderCircle size={14} className="animate-spin"/>:<Link2 size={14}/>}Connect {appById(appId)!.name}<ArrowUpRight size={13}/></button>}<button disabled={loading} onClick={()=>{watch(appId);void refresh();}}>Verify & continue</button></div>{error&&<p className="app-chat-error" role="alert">{error}</p>}{data&&!data.configured&&<p className="app-chat-error">An administrator needs to configure Composio first.</p>}</>;
}
export function AppActivityCard({card,onVerified}:{card:AppCard;onVerified:(id:AppId)=>void}){
  const app=appById(card.appId);if(!app)return null;const result=card.result;
  return <section className={`app-chat-card ${card.status}`} aria-label={`${app.name}: ${card.title}`}><header><AppIcon appId={app.id} size={18}/><div><strong>{card.title}</strong><span>{app.name}</span></div>{card.status==="checking"||card.status==="running"?<LoaderCircle size={16} className="animate-spin"/>:card.status==="success"||card.status==="connected"?<CheckCircle2 size={16}/>:card.status==="error"?<AlertCircle size={16}/>:<Link2 size={16}/>}</header><p>{card.message}</p>
    {card.status==="connection_required"&&<ConnectionPrompt appId={app.id} onVerified={onVerified}/>}
    {card.status==="error"&&<Link className="app-chat-manage" href="/dashboard/apps" target="_blank">Manage app connection <ArrowUpRight size={12}/></Link>}
    {result?.rows&&result.rows.length>0&&<div className="app-result-table"><table><thead><tr>{Object.keys(result.rows[0]).map(key=><th key={key}>{key.replace(/_/g," ")}</th>)}</tr></thead><tbody>{result.rows.map((row,index)=><tr key={index}>{Object.entries(row).map(([key,value])=><td key={key}>{value}</td>)}</tr>)}</tbody></table></div>}
    {result?.fields&&<dl className="app-result-fields">{result.fields.map(field=><div key={field.label}><dt>{field.label.replace(/_/g," ")}</dt><dd>{field.value}</dd></div>)}</dl>}
    {result?.text&&<details className="app-result-details"><summary>View result details{result.truncated?" · shortened":""}</summary><pre>{result.text}</pre></details>}
  </section>;
}
