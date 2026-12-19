"use client";
import { useCallback,useEffect,useRef,useState } from "react";
import { appById,type AppId,type AppsResponse } from "@/lib/apps/catalog";
export function useAppConnections(initial?:AppsResponse,onVerified?:(appId:AppId)=>void){
  const [data,setData]=useState<AppsResponse|null>(initial||null);const [loading,setLoading]=useState(!initial);const [busy,setBusy]=useState<AppId|null>(null);const [error,setError]=useState("");
  const callback=useRef(onVerified);callback.current=onVerified;const awaiting=useRef<AppId|null>(null);const delivered=useRef(new Set<string>());
  const monitors=useRef(new Set<ReturnType<typeof setInterval>>());
  useEffect(()=>()=>{for(const timer of monitors.current)clearInterval(timer);},[]);
  const refresh=useCallback(async()=>{
    setLoading(true);setError("");
    try {const response=await fetch("/api/apps",{cache:"no-store"});const next=await response.json();if(!response.ok)throw new Error(next.message||"Connections could not be checked.");setData(next);if(next.error)setError(next.error);
      const app=awaiting.current;if(app && next.connections.some((item:{appId:string;status:string})=>item.appId===app&&item.status==="connected")&&!delivered.current.has(app)){delivered.current.add(app);awaiting.current=null;callback.current?.(app);}return next as AppsResponse;
    }catch(error){setError(error instanceof Error?error.message:"Connections could not be checked.");return null;}finally{setLoading(false);}
  },[]);
  useEffect(()=>{if(initial)setData(initial);else void refresh();},[initial,refresh]);
  useEffect(()=>{const listener=(event:MessageEvent)=>{if(event.origin===window.location.origin&&event.data?.type==="agentspace-app-connected"&&appById(event.data.appId))void refresh();};window.addEventListener("message",listener);return()=>window.removeEventListener("message",listener);},[refresh]);
  useEffect(()=>{if(!busy)return;const timer=setInterval(()=>void refresh(),5000);return()=>clearInterval(timer);},[busy,refresh]);
  async function connect(appId:AppId){
    if(busy)return;const popup=window.open("about:blank",`agentspace-connect-${appId}`,"width=620,height=780");if(!popup){setError("Allow pop-ups for this site, then click Connect again.");return;}popup.opener=null;setBusy(appId);setError("");awaiting.current=appId;delivered.current.delete(appId);
    try{const response=await fetch(`/api/apps/${appId}/connect`,{method:"POST",signal:AbortSignal.timeout(45_000)});const body=await response.json();if(!response.ok)throw new Error(body.message||"Could not start the connection.");if(!popup){setError("Allow pop-ups for this site, then click Connect again.");return;}popup.location.replace(body.url);
      const started=Date.now();const monitor=setInterval(()=>{if(popup.closed||Date.now()-started>15*60_000){clearInterval(monitor);monitors.current.delete(monitor);setBusy(null);void refresh();}},1000);monitors.current.add(monitor);
    }catch(error){popup?.close();setError(error instanceof Error?error.message:"Could not start the connection.");setBusy(null);}finally{if(!popup)setBusy(null);}
  }
  async function disconnect(appId:AppId){setBusy(appId);setError("");try{const response=await fetch(`/api/apps/${appId}/connection`,{method:"DELETE"});const body=await response.json();if(!response.ok)throw new Error(body.message||"Disconnect failed.");await refresh();}catch(error){setError(error instanceof Error?error.message:"Disconnect failed.");}finally{setBusy(null);}}
  function watch(appId:AppId){awaiting.current=appId;delivered.current.delete(appId);}
  return {data,loading,busy,error,refresh,connect,disconnect,watch};
}
