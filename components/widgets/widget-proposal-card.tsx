"use client";
import { useEffect,useState } from "react";
import { Check,CheckCircle2,Layers3,Sparkles,X } from "lucide-react";
import { reconcileProposal } from "@/lib/widgets/contracts";
import type { WidgetProposal } from "@/lib/widgets/contracts";
import { WidgetVisual } from "./widget-card";
import { TimingFields } from "@/components/scheduling/schedule-form";
import { defaultTiming } from "@/lib/scheduling/time";
import { notifySchedules } from "@/components/scheduling/scheduling-panel";
import { notifyWidgets } from "./use-widgets";
export function WidgetProposalCard({proposal:initial,onContinue,busy}:{proposal:WidgetProposal;onContinue:(id:string)=>void;busy:boolean}){
  const [proposal,setProposal]=useState(initial),[saving,setSaving]=useState(false),[error,setError]=useState(""),[choice,setChoice]=useState<number|null>(null);
  const [automatic,setAutomatic]=useState(true);
  const [timing,setTiming]=useState(()=>defaultTiming(Intl.DateTimeFormat().resolvedOptions().timeZone));
  useEffect(()=>{setProposal(current=>reconcileProposal(current,initial));},[initial]);
  useEffect(()=>{
    const controller=new AbortController();let generation=0;
    async function load(){const current=++generation;try{const response=await fetch(`/api/widgets/proposals/${initial.id}`,{cache:"no-store",signal:controller.signal});const data=await response.json();if(!response.ok)throw new Error(data.message||"Suggestion unavailable.");if(current===generation){setProposal(current=>reconcileProposal(current,data.proposal));setError("");}}catch(error){if(!controller.signal.aborted&&current===generation)setError(error instanceof Error?error.message:"Suggestion unavailable.");}}
    void load();window.addEventListener("widgets:changed",load);window.addEventListener("focus",load);return()=>{controller.abort();window.removeEventListener("widgets:changed",load);window.removeEventListener("focus",load);};
  },[initial.id]);
  async function act(action:"accept"|"dismiss"|"select"){
    if(saving)return;setSaving(true);setError("");
    try{const response=await fetch(`/api/widgets/proposals/${proposal.id}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,...(action==="select"?{choice,automaticUpdates:automatic,...(automatic?{timing}: {})}: {})})});const data=await response.json();if(!response.ok)throw new Error(data.message||"Widget could not be saved.");setProposal(current=>reconcileProposal(current,data.proposal));notifyWidgets();notifySchedules();if(action==="accept"&&data.proposal.status==="accepted")onContinue(proposal.id);}
    catch(error){setError(error instanceof Error?error.message:"Widget request failed.");}finally{setSaving(false);}
  }
  if(proposal.status==="dismissed")return <div className="wg-proposal wg-proposal-closed"><X size={15}/>Widget suggestion dismissed.</div>;
  if(proposal.status==="applied")return <div className="wg-proposal wg-proposal-closed"><CheckCircle2 size={19}/><div><strong>{proposal.removed?"Widget removed":proposal.targetWidgetId?"Widget updated":"Widget added"}</strong><p>{proposal.removed?"This widget is no longer on your dashboard.":"Available on your dashboard and pinned above this chat. Resize it or edit it with your agent anytime."}</p></div></div>;
  return <section className="wg-proposal" aria-label="Widget suggestion"><div className="wg-proposal-heading"><span><Layers3 size={18}/></span><div><small>{proposal.targetWidgetId?"REFINE YOUR WIDGET":"MAKE ROOM FOR AN INSIGHT"}</small><h3>{proposal.status==="designed"?"Choose the look that feels right.":proposal.targetWidgetId?"Want to update this widget?":"Do you want to add a widget for this?"}</h3></div></div><p>{proposal.status==="designed"?"Two designs, tailored to your information. Small, Medium and Large layouts are included.":proposal.targetWidgetId?"Review the proposed information, then choose a fresh design.":"I can create a widget and add it to your dashboard."}</p><div className="wg-proposal-summary"><strong>{proposal.data.title}</strong><span>{proposal.data.description||proposal.data.kind}</span><small>Suggested automatic updates: 8 AM and 6 PM in your timezone. Review or change the timing below.</small></div>
    {proposal.status==="designed"&&<div className="wg-design-options">{proposal.designs.map((design,index)=><button key={index} className={`wg-design-choice${choice===index?" selected":""}`} disabled={saving} onClick={()=>setChoice(index)} aria-pressed={choice===index}><div className="wg-design-label"><span>0{index+1} · {design.name}</span><span className="wg-design-check">{choice===index&&<Check size={12}/>}</span></div><WidgetVisual data={proposal.data} design={design} preview/></button>)}</div>}
    {proposal.status==="designed"&&<div className="sc-widget-confirm"><label className="sc-checkbox"><input type="checkbox" checked={automatic} onChange={e=>setAutomatic(e.target.checked)} disabled={saving}/>Automatically keep this widget up to date</label>{automatic&&<TimingFields value={timing} onChange={setTiming} disabled={saving}/>}<p className="sc-hint">Confirming enables read-only agent/browser refreshes. You can pause or change them in Scheduling.</p></div>}
    <div className="wg-proposal-actions">{proposal.status!=="suggested"&&<button disabled={saving||busy} onClick={()=>void act("dismiss")}>Cancel</button>}{proposal.status==="suggested"?<><button disabled={saving||busy} onClick={()=>void act("dismiss")}>Not now</button><button className="wg-primary" disabled={saving||busy} onClick={()=>void act("accept")}><Sparkles size={14}/>{saving?"Saving…":"Yes, show designs"}</button></>:proposal.status==="accepted"?<button className="wg-primary" disabled={saving||busy} onClick={()=>onContinue(proposal.id)}><Sparkles size={14}/>Generate two designs</button>:<button className="wg-primary" disabled={saving||choice===null} onClick={()=>void act("select")}>{saving?"Saving widget…":automatic?(proposal.targetWidgetId?"Confirm schedule & update widget":"Confirm schedule & add widget"):proposal.targetWidgetId?"Apply selected design":"Add widget · Medium"}</button>}</div>{error&&<p className="wg-error" role="alert">{error}</p>}</section>;
}
