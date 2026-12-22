"use client";
import { CalendarClock,CheckCircle2,Clock3 } from "lucide-react";
import { useWidgets } from "./use-widgets";
export function WidgetScheduleHistory({agentId}:{agentId:string}){
  const {widgets,runs,loading,error,refresh}=useWidgets(`agentId=${encodeURIComponent(agentId)}`);
  const scheduled=widgets.filter(widget=>widget.schedule.frequency!=="none");
  return <section className="ac-config-section"><div className="ac-section-heading"><h2><CalendarClock size={16}/>Widget updates</h2>{scheduled.length>0&&<span className="ac-demo-tag">{scheduled.length} tasks</span>}</div>
    {loading?<p className="ac-section-note">Loading update activity…</p>:error?<p className="ac-section-note" role="status">Update history is unavailable. <button className="wg-retry" onClick={()=>void refresh()}>Retry</button></p>:<>
      {scheduled.map(widget=><div key={widget.id} className="wg-scheduled-task"><Clock3 size={15}/><div><strong>{widget.data.title}</strong><small>{widget.schedule.frequency} · {widget.schedule.timezone} · {widget.scheduleStatus==="active"?"Scheduled":widget.scheduleStatus==="provisioning"?"Configuring":"Needs setup"}</small></div></div>)}
      {runs.length>0&&<div className="wg-update-history" aria-label="Recent widget refreshes">{runs.map(run=><div key={run.id}><span className={`wg-history-icon ${run.status}`}><CheckCircle2 size={14}/></span><div><strong>{run.title}</strong><small>{new Date(run.startedAt).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</small></div><span>{run.status==="complete"?"Updated":run.status==="running"?"Updating":run.status==="interrupted"?"Interrupted":"Failed"}</span></div>)}</div>}
      {!scheduled.length&&!runs.length&&<p className="ac-section-note">No scheduled widget updates yet. Ask your agent for a recurring overview to get started.</p>}
    </>}
  </section>;
}
