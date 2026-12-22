"use client";
import { useCallback,useEffect,useRef,useState } from "react";
import type { WidgetRecord,WidgetRefreshRun } from "@/lib/widgets/contracts";
export const notifyWidgets=()=>window.dispatchEvent(new Event("widgets:changed"));
export function useWidgets(query:string,disabled=false){
  const [widgets,setWidgets]=useState<WidgetRecord[]>([]),[loading,setLoading]=useState(!disabled),[error,setError]=useState("");
  const [runs,setRuns]=useState<WidgetRefreshRun[]>([]);
  const generation=useRef(0);
  const refresh=useCallback(async()=>{
    if(disabled)return;const current=++generation.current;
    try{const response=await fetch(`/api/widgets?${query}`,{cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.message||"Widgets could not be loaded.");if(current===generation.current){setWidgets(data.widgets);setRuns(data.runs||[]);setError("");}}
    catch(error){if(current===generation.current)setError(error instanceof Error?error.message:"Widgets could not be loaded.");}
    finally{if(current===generation.current)setLoading(false);}
  },[query,disabled]);
  useEffect(()=>{
    setWidgets([]);setRuns([]);setLoading(!disabled);setError("");void refresh();
    const update=()=>{if(document.visibilityState==="visible")void refresh();};
    const timer=setInterval(update,10_000);window.addEventListener("widgets:changed",update);window.addEventListener("focus",update);document.addEventListener("visibilitychange",update);
    return()=>{generation.current++;clearInterval(timer);window.removeEventListener("widgets:changed",update);window.removeEventListener("focus",update);document.removeEventListener("visibilitychange",update);};
  },[refresh,disabled]);
  return {widgets,runs,loading,error,refresh};
}
