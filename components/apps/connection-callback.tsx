"use client";
import { useEffect,useRef,useState } from "react";
import Link from "next/link";
import { CheckCircle2,LoaderCircle,Link2 } from "lucide-react";
import { appById } from "@/lib/apps/catalog";
export function ConnectionCallback(){
  const [state,setState]=useState("checking");const [message,setMessage]=useState("Verifying your connection…");const token=useRef("");const inFlight=useRef(false);
  async function verify(){if(inFlight.current)return;inFlight.current=true;setState("checking");try{const response=await fetch("/api/apps/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({state:token.current})});const data=await response.json();if(!response.ok)throw new Error(data.message||"Verification failed.");setState("connected");setMessage(`${appById(data.appId)?.name||"Your app"} is connected. You can return to your task.`);window.opener?.postMessage({type:"agentspace-app-connected",appId:data.appId},window.location.origin);}catch(error){setState("error");setMessage(error instanceof Error?error.message:"Could not verify the connection.");}finally{inFlight.current=false;}}
  useEffect(()=>{token.current=new URLSearchParams(window.location.search).get("state")||token.current;window.history.replaceState({},"","/apps/callback");void verify();},[]);
  return <main className="apps-callback"><div>{state==="checking"?<LoaderCircle className="animate-spin" size={36}/>:state==="connected"?<CheckCircle2 size={36}/>:<Link2 size={36}/>}<h1>{state==="connected"?"You’re connected.":state==="checking"?"One last check.":"Let’s try that again."}</h1><p role="status">{message}</p>{state==="error"&&<button onClick={verify}>Retry verification</button>}{state==="connected"&&<button onClick={()=>window.close()}>Return to your task</button>}<Link href="/dashboard/apps">Go to Apps</Link></div></main>;
}
