import type { AppResult } from "./contracts";
const secret = /^(access_?token|refresh_?token|api_?key|authorization|cookie|set-cookie|password|client_?secret|private_?key|credentials|headers|mcp)$/i;
export function safeAppData(value:unknown,depth=0):unknown {
  if(depth>6) return "[nested data omitted]";
  if(typeof value==="string") return value.length>3000 ? value.slice(0,3000)+"…" : value;
  if(Array.isArray(value)) return value.slice(0,20).map(item=>safeAppData(item,depth+1));
  if(value && typeof value==="object") return Object.fromEntries(Object.entries(value).filter(([key])=>!secret.test(key)).slice(0,30).map(([key,item])=>[key,safeAppData(item,depth+1)]));
  return value;
}
export function appResult(value:unknown):AppResult {
  let data=value;
  for(let i=0;i<5;i++) {
    if(typeof data==="string") { try {data=JSON.parse(data);continue;}catch{break;} }
    if(!data || typeof data!=="object" || Array.isArray(data)) break;
    const obj=data as Record<string,unknown>;
    if(Array.isArray(obj.content)) { const text=obj.content.find((item:unknown)=>item && typeof item==="object" && (item as {type:string}).type==="text") as {text?:string}|undefined; if(text?.text){data=text.text;continue;} }
    const key=["data","result","results","items","response_data"].find(key=>obj[key]!==undefined);
    if(key){data=obj[key];continue;} break;
  }
  const sanitized=safeAppData(data);
  const text=JSON.stringify(sanitized,null,2) ?? "No additional data was returned.";
  const result:AppResult={summary:Array.isArray(sanitized)?`${sanitized.length} item${sanitized.length===1?"":"s"} returned`:"Result received",text:text.slice(0,16_000),truncated:text.length>16_000};
  if(Array.isArray(sanitized) && sanitized.every(item=>item && typeof item==="object" && !Array.isArray(item))) {
    const columns=[...new Set(sanitized.flatMap(item=>Object.keys(item as object)))].slice(0,6);
    result.rows=sanitized.map(item=>Object.fromEntries(columns.map(key=>[key,cell((item as Record<string,unknown>)[key])])));
  } else if(sanitized && typeof sanitized==="object" && !Array.isArray(sanitized)) result.fields=Object.entries(sanitized).slice(0,10).map(([label,value])=>({label,value:cell(value)}));
  else if(typeof sanitized==="string") {result.summary="Response received";result.text=sanitized;}
  return result;
}
function cell(value:unknown){return (typeof value==="string"?value:value==null?"—":JSON.stringify(value)).slice(0,500);}
