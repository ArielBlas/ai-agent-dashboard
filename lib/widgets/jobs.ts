import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getWidget } from "./store";
import { publicAppUrl,cronFor } from "./scheduling";
export { publicAppUrl,cronFor,verifyJobSignature } from "./scheduling";
async function jobs(path:string,method="GET",body?:unknown){
  if(!process.env.JOBS_API_URL||!process.env.JOBS_API_KEY)throw new Error("Jobs configuration missing");
  const response=await fetch(process.env.JOBS_API_URL.replace(/\/$/,"")+path,{method,headers:{"content-type":"application/json","x-api-key":process.env.JOBS_API_KEY},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15_000),cache:"no-store"});
  if(!response.ok)throw new Error("Jobs request failed");return response.status===204?{}:response.json();
}
export async function syncWidgetSchedule(owner:string,id:string){
  const widget=await getWidget(owner,id);
  const [lease]=await db.execute(sql`UPDATE widgets SET schedule_status='provisioning',schedule_lease_expires_at=now()+interval '2 minutes' WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL AND (schedule_lease_expires_at IS NULL OR schedule_lease_expires_at<now()) RETURNING schedule_id`);
  if(!lease)return widget;
  let remoteId=lease.schedule_id as string|null;
  try{
    if(widget.schedule.frequency==="none"){
      if(remoteId)await jobs(`/schedules/${encodeURIComponent(remoteId)}`,"PATCH",{enabled:false});
      await db.execute(sql`UPDATE widgets SET schedule_status='off',error=NULL WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL`);
    }else{
      const origin=publicAppUrl();if(!origin||!process.env.JOBS_API_URL||!process.env.JOBS_API_KEY)throw new Error("Setup required");
      const name=`widget:${id}`;
      if(!remoteId){const result=await jobs("/schedules");const rows=Array.isArray(result)?result:result.schedules??result.data??[];const found=rows.filter((entry:{name:string})=>entry.name===name);if(found.length>1)throw new Error("Duplicate remote schedules");remoteId=found[0]?.id??null;}
      const config={name,cron:cronFor(widget.schedule.frequency),timezone:widget.schedule.timezone,enabled:true,url:`${origin}/api/widgets/refresh`,method:"POST",body:{widgetId:id},timeoutSeconds:240,retries:0,callbackUrl:null,storeResponse:false};
      const schedule=await jobs(remoteId?`/schedules/${encodeURIComponent(remoteId)}`:"/schedules",remoteId?"PATCH":"POST",config);remoteId=remoteId||schedule.id;
      if(!remoteId)throw new Error("Invalid schedule response");
      const updated=await db.execute(sql`UPDATE widgets SET schedule_id=${remoteId},schedule_status='active',error=NULL WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL RETURNING id`);
      if(!updated.length)await jobs(`/schedules/${encodeURIComponent(remoteId)}`,"DELETE");
    }
  }catch{
    await db.execute(sql`UPDATE widgets SET schedule_status='needs_attention',error=${publicAppUrl()?"Automatic updates could not be configured. Retry schedule setup.":"Automatic updates need a public HTTPS APP_URL; localhost cannot receive scheduled jobs."} WHERE id=${id}::uuid AND owner_id=${owner} AND deleted_at IS NULL`);
  }finally{await db.execute(sql`UPDATE widgets SET schedule_lease_expires_at=NULL WHERE id=${id}::uuid AND owner_id=${owner}`);}
  return getWidget(owner,id);
}
export async function stopWidgetSchedule(owner:string,id:string){
  const [row]=await db.execute(sql`SELECT schedule_id FROM widgets WHERE id=${id}::uuid AND owner_id=${owner}`);
  if(row?.schedule_id)await jobs(`/schedules/${encodeURIComponent(String(row.schedule_id))}`,"DELETE").catch(()=>{});
}
