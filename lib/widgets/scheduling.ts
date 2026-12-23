import { createHmac,timingSafeEqual } from "node:crypto";
import type { WidgetSchedule } from "./contracts";
export function publicAppUrl(){
  try{const url=new URL(process.env.APP_URL||process.env.NEXT_PUBLIC_APP_URL||"");if(url.protocol!=="https:"||/^(localhost|127\.|\[::1\])/.test(url.hostname))return null;return url.origin;}catch{return null;}
}
export const cronFor=(frequency:WidgetSchedule["frequency"])=>({none:"",once:"",twice_daily:"0 8,18 * * *",monthly:"0 9 1 * *",hourly:"0 * * * *",daily:"0 9 * * *",weekly:"0 9 * * 1"})[frequency];
export function verifyJobSignature(body:string,header:string|null,key=process.env.JOBS_API_KEY,now=Date.now()){
  if(!key||!header)return false;
  const parts=Object.fromEntries(header.split(",").map(item=>item.trim().split("=")));
  if(!/^\d+$/.test(parts.t||"" )||Math.abs(now/1000-Number(parts.t))>300)return false;
  if(!/^[a-f0-9]{64}$/i.test(parts.v1||""))return false;
  const expected=createHmac("sha256",key).update(`${parts.t}.${body}`).digest();return timingSafeEqual(expected,Buffer.from(parts.v1,"hex"));
}
