import { timingSchema,type TaskTiming } from "./contracts";
export function localParts(instant:Date,timezone:string){
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(instant).map(part=>[part.type,part.value]));
  return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};
}
// Round-trip every candidate: reject nonexistent DST times and choose the first
// occurrence of a repeated local time. No server/browser timezone assumptions.
export function localInstant(date:string,time:string,timezone:string){
  const [y,m,d]=date.split("-").map(Number),[h,min]=time.split(":").map(Number);
  const target=Date.UTC(y,m-1,d,h,min);const offsets=new Set<number>();
  for(const shift of [-36,-12,0,12,36]){const guess=new Date(target+shift*3600000),parts=localParts(guess,timezone);const [gy,gm,gd]=parts.date.split("-").map(Number),[gh,gmin]=parts.time.split(":").map(Number);offsets.add(Date.UTC(gy,gm-1,gd,gh,gmin)-guess.getTime());}
  const matches=[...offsets].map(offset=>new Date(target-offset)).filter(value=>{const p=localParts(value,timezone);return p.date===date&&p.time===time;}).sort((a,b)=>a.getTime()-b.getTime());
  if(!matches.length)throw new Error("This date/time does not exist in that timezone. Choose another time (daylight-saving changes may apply).");return matches[0];
}
export function defaultTiming(timezone:string,now=new Date()):TaskTiming{return {frequency:"twice_daily",timezone,startDate:localParts(now,timezone).date,time:"08:00",secondTime:"18:00",weekdays:[1]};}
export function validateTiming(value:unknown,now=new Date(),confirm=false){
  const timing=timingSchema.parse(value);const start=localInstant(timing.startDate,timing.time,timing.timezone);
  if(timing.frequency==="twice_daily")localInstant(timing.startDate,timing.secondTime,timing.timezone);
  if(confirm&&timing.frequency==="once"&&start.getTime()<now.getTime()+60_000)throw new Error("One-time tasks must be at least one minute in the future.");
  if(start.getUTCFullYear()<2020||start.getUTCFullYear()>2100)throw new Error("Choose a date between 2020 and 2100.");return timing;
}
export function nextOccurrence(timing:TaskTiming,after=new Date()):Date|null{
  const start=localInstant(timing.startDate,timing.time,timing.timezone);
  if(timing.frequency==="once")return start>after?start:null;
  const local=localParts(after,timing.timezone);let date=local.date>timing.startDate?local.date:timing.startDate;
  for(let day=0;day<370;day++){
    const calendar=new Date(date+"T12:00:00Z");const times=timing.frequency==="hourly"?Array.from({length:24},(_,h)=>`${String(h).padStart(2,"0")}:${timing.time.slice(3)}`):timing.frequency==="twice_daily"?[timing.time,timing.secondTime].sort():[timing.time];
    if((timing.frequency!=="weekly"||timing.weekdays.includes(calendar.getUTCDay()))&&(timing.frequency!=="monthly"||date.slice(8)===timing.startDate.slice(8)))for(const time of times){try{const candidate=localInstant(date,time,timing.timezone);if(candidate>after&&candidate>=start)return candidate;}catch{/* Skip a missing spring-forward occurrence. */}}
    calendar.setUTCDate(calendar.getUTCDate()+1);date=calendar.toISOString().slice(0,10);
  }
  return null;
}
export function cronSlots(timing:TaskTiming){
  const suffix=timing.frequency==="weekly"?`* * ${[...new Set(timing.weekdays)].sort().join(",")}`:timing.frequency==="monthly"?`${Number(timing.startDate.slice(8))} * *`:timing.frequency==="once"?`${Number(timing.startDate.slice(8))} ${Number(timing.startDate.slice(5,7))} *`:"* * *";
  const groups=new Map<number,number[]>();for(const time of [...new Set(timing.frequency==="twice_daily"?[timing.time,timing.secondTime]:[timing.time])]){const [h,m]=time.split(":").map(Number);groups.set(m,[...(groups.get(m)||[]),h]);}
  return [...groups].map(([minute,hours])=>`${minute} ${timing.frequency==="hourly"?"*":hours.sort((a,b)=>a-b).join(",")} ${suffix}`);
}
export function occurrenceKey(timing:TaskTiming,now=new Date()){
  const p=localParts(now,timing.timezone);if(timing.frequency==='once')return timing.startDate+'T'+timing.time;
  if(timing.frequency==='hourly')return p.date+'T'+p.time.slice(0,3)+timing.time.slice(3);
  const times=(timing.frequency==='twice_daily'?[timing.time,timing.secondTime]:[timing.time]).sort();
  const selected=times.filter(time=>time<=p.time).at(-1);if(selected)return p.date+'T'+selected;
  const previous=new Date(p.date+'T12:00:00Z');previous.setUTCDate(previous.getUTCDate()-1);return previous.toISOString().slice(0,10)+'T'+times.at(-1);
}
