"use client";
import { Moon, LoaderCircle, Maximize2, ShieldCheck } from "lucide-react";
import type { BrowserState } from "@/lib/agent-runtime/contracts";
export function CloudBrowserPanel({ state, configured, onExpand, expanded = false }: { state: BrowserState; configured: boolean; onExpand?: () => void; expanded?: boolean }) {
  const url = state.status === "active" && state.liveUrl && /^https:\/\/([a-z0-9-]+\.)*browserbase\.com\//i.test(state.liveUrl) ? state.liveUrl : null;
  return <div className={`ac-cloud-browser${expanded ? " expanded" : ""}`}>
    <div className="ac-browser"><div className="ac-browser-chrome"><span className="ac-browser-dots" aria-hidden="true"><i /><i /><i /></span><span>Cloud browser</span></div>{url ? <iframe src={url} title="Your live Browserbase cloud browser" className="ac-live-browser" allow="clipboard-write" allowFullScreen referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" /> : <div className="ac-browser-idle">{state.status === "starting" ? <LoaderCircle size={28} className="animate-spin" /> : <Moon size={30} />}<strong>{state.status === "starting" ? "Starting your browser" : "Computer sleeping..."}</strong><p>{!configured ? "Add Browserbase credentials to connect your cloud browser." : state.status === "stopped" ? state.message : "Your agent opens a live browser only when the task needs one."}</p></div>}</div>
    <div className="ac-browser-live-status"><span className={state.status === "active" ? "active" : ""} />{state.message}</div>
    {state.url && <p className="ac-browser-current-url" title={state.url}>{state.url}</p>}
    {onExpand && <button type="button" className="ac-expand-browser" onClick={onExpand}><Maximize2 size={14} /> Open larger view</button>}
    <p className="ac-section-note"><ShieldCheck size={12} /> Private to your account · login state persists</p>
  </div>;
}
