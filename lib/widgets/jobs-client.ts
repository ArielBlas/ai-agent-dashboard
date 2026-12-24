import "server-only";
export async function jobsRequest(path:string,method="GET",body?:unknown){
  if(!process.env.JOBS_API_URL||!process.env.JOBS_API_KEY)throw new Error("Jobs configuration missing");
  const response=await fetch(process.env.JOBS_API_URL.replace(/\/$/,"")+path,{method,headers:{"content-type":"application/json","x-api-key":process.env.JOBS_API_KEY},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15_000),cache:"no-store"});
  if([404,410].includes(response.status)&&(method==="DELETE"||path.endsWith("/cancel")))return {};
  if(!response.ok)throw new Error("Jobs request failed");return response.status===204?{}:response.json();
}
