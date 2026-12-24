import test from "node:test";
import assert from "node:assert/strict";
import { ScriptedModel, assistantMessage, functionCall, modelResponse, modelResponder } from "@openai/agents/testing";
import type { AgentDetails } from "../lib/agent-options";
import { prepareAgentRun } from "../lib/agent-runtime/runner";
import type { BrowserDependencies, BrowserStore } from "../lib/agent-runtime/browser/contracts";
import { browserUrl, publicAddress } from "../lib/agent-runtime/browser/url-policy";
import { publicRuntimeError } from "../lib/agent-runtime/errors";
import { runInNewContext } from "node:vm";
import { LOGIN_STORAGE_KEY, restoreSessionStorage, saveSessionStorage } from "../lib/agent-runtime/browser/login-state";
const agent: AgentDetails = { id: "agent-a", name: "Luna", avatar: "mochi", color: "#3455e9", provider: "claude", connectionType: "subscription", instructions: "", createdAt: new Date(0).toISOString() };
const input = { messages: [{ role: "user" as const, content: "Find information on this page" }], responseStyle: "concise" as const };
function fixture() {
  const profiles = new Map<string, string>(); const leases = new Map<string, string>();
  const log = { launches: 0, closes: 0, acts: 0, reads: 0, released: [] as boolean[], contexts: [] as (string | null)[], approvals: 0, navigations: [] as string[] };
  let decision: "pending" | "approved" | "denied" = "approved";
  let currentUrl = "https://example.com/";
  const store: BrowserStore = {
    async acquire(owner) { if (leases.has(owner)) throw new Error("busy"); const id = `lease-${owner}`; leases.set(owner,id); return { id, contextId: profiles.get(owner) || null }; },
    async saveContext(owner, _lease, id) { profiles.set(owner,id); },
    async release(owner, _lease, closed) { log.released.push(closed); if (closed) leases.delete(owner); },
    async requestApproval(_owner, _agent, _lease, description, url) { log.approvals++; return { id: "approval-test", description, url, expiresAt: new Date(Date.now()+1000).toISOString() }; },
    async decision() { return decision; },
  };
  const browser: BrowserDependencies = { store, projectId: "project-test", validateUrl: async value => new URL(value).href, pollMs: 1,
    factory: async (contextId, save, _signal, onState) => {
      log.launches++; log.contexts.push(contextId); if (!contextId) await save(`context-${log.launches}`);
      onState({ status: "active", message: "Live", liveUrl: "https://www.browserbase.com/live/test" });
      return {
        navigate: async url => { currentUrl=url; log.navigations.push(url); }, url: async () => currentUrl,
        read: async () => { log.reads++; return "Verified page content"; },
        observe: async () => [{ selector: "#submit", method: "click", description: "Submit the test form", arguments: [] }],
        act: async () => { log.acts++; return { success: true, message: "Clicked successfully" }; },
        scroll: async () => {}, close: async () => { log.closes++; return true; },
      };
    },
    onApproval: () => {},
  };
  return { browser, log, leases, setDecision: (value: typeof decision) => { decision=value; }, setUrl: (value: string) => { currentUrl=value; } };
}
async function prepare(model: ScriptedModel, browser: BrowserDependencies, userId="user-a", signal=new AbortController().signal) {
  return prepareAgentRun(userId, agent, input, signal, { apps:null,browser, search: null, connections: { resolve: async () => ({ ownerId:userId, provider:"claude", modelId:"test", transport:"sdk-model", model, capabilities:{ tools:true, reasoning:false } }) } });
}
async function collect(run: Awaited<ReturnType<typeof prepare>>) { try { let text=""; for await (const delta of run.text()) text+=delta; return text; } finally { await run.close(); } }
function observedId(input: unknown): string | undefined {
  if (typeof input === "string") { try { return observedId(JSON.parse(input)); } catch { return undefined; } }
  if (!input || typeof input !== "object") return;
  const value = input as Record<string, unknown>;
  if (Array.isArray(value.actions) && typeof value.actions[0]?.id === "string") return value.actions[0].id;
  for (const entry of Object.values(value)) { const id=observedId(entry); if(id) return id; }
}
const navigate = () => modelResponse([functionCall("browser_navigate", { url: "https://example.com/" }, { callId:"navigate" })]);
const observe = () => modelResponse([functionCall("browser_observe", { instruction: "Find the submit button" }, { callId:"observe" })]);
const act = () => modelResponder(call => { const id=observedId(call.request.input); assert.ok(id); return [functionCall("browser_act", { actionId:id }, { callId:"act" })]; });
const answer = () => modelResponse([assistantMessage("Task result returned.")]);

test("browser tools attach without launching a browser for ordinary answers", async () => {
  const f=fixture(); const model=new ScriptedModel([answer()]); const run=await prepare(model,f.browser);
  assert.ok(run.tools.includes("browser_navigate")); assert.equal(await collect(run),"Task result returned.");
  assert.equal(f.log.launches,0); assert.equal(f.leases.size,0); assert.equal(f.log.closes,0);
});
test("browser read/scroll workflow exceeds four turns and returns real tool results", async () => {
  const f=fixture(); const model=new ScriptedModel([navigate(), ...[1,2,3,4,5].map(i=>modelResponse([functionCall("browser_read", { instruction:"Read the page" }, { callId:`read-${i}` })])), answer()]);
  assert.equal(await collect(await prepare(model,f.browser)),"Task result returned.");
  assert.equal(model.calls.length,7); assert.equal(f.log.launches,1); assert.equal(f.log.reads,5); assert.equal(f.log.closes,1); assert.deepEqual(f.log.released,[true]);
  assert.match(JSON.stringify(model.lastCall?.request.input),/Verified page content/);
});
test("observed actions execute once only after user approval", async () => {
  const f=fixture(); const model=new ScriptedModel([navigate(),observe(),act(),answer()]);
  assert.equal(await collect(await prepare(model,f.browser)),"Task result returned.");
  assert.equal(f.log.acts,1); assert.equal(f.log.approvals,1); assert.equal(f.log.closes,1);
});
test("denied actions, forged action IDs and missing approval UI never click", async () => {
  for (const mode of ["denied","missing","forged"]) {
    const f=fixture(); f.setDecision("denied"); if(mode==="missing") delete f.browser.onApproval;
    const model=new ScriptedModel(mode==="forged" ? [modelResponse([functionCall("browser_act",{ actionId:"forged" },{ callId:"forged" })]),answer()] : [navigate(),observe(),act(),answer()]);
    await collect(await prepare(model,f.browser)); assert.equal(f.log.acts,0);
    if(mode==="forged") assert.equal(f.log.launches,0);
  }
});
test("page changes while approval is pending invalidate the action", async () => {
  const f=fixture(); f.browser.onApproval=()=>f.setUrl("https://example.org/other");
  await collect(await prepare(new ScriptedModel([navigate(),observe(),act(),answer()]),f.browser)); assert.equal(f.log.acts,0);
});
test("browser contexts persist across runs and remain isolated between users", async () => {
  const f=fixture();
  for(const user of ["user-a","user-a","user-b"]) await collect(await prepare(new ScriptedModel([navigate(),answer()]),f.browser,user));
  assert.deepEqual(f.log.contexts,[null,"context-1",null]); assert.equal(f.leases.size,0);
});
test("cancellation during approval closes the browser without executing the action", async () => {
  const f=fixture(); const controller=new AbortController(); f.setDecision("pending"); f.browser.onApproval=()=>controller.abort();
  await assert.rejects(collect(await prepare(new ScriptedModel([navigate(),observe(),act(),answer()]),f.browser,"user-a",controller.signal)));
  assert.equal(f.log.acts,0); assert.equal(f.log.closes,1); assert.deepEqual(f.log.released,[true]);
});
test("SDK turn exhaustion closes browser resources and maps to an actionable error", async () => {
  const f=fixture(); const model=new ScriptedModel([navigate(), ...Array.from({length:25},(_,i)=>modelResponse([functionCall("browser_read",{instruction:"Read"},{callId:`read-${i}`})]))]);
  let failure:unknown; try { await collect(await prepare(model,f.browser)); } catch(error) { failure=error; }
  assert.ok(failure); assert.equal(publicRuntimeError(failure).code,"TURN_LIMIT"); assert.equal(f.log.closes,1);
});
test("URL policy rejects private, metadata, credential and non-web targets before launch", async () => {
  for(const address of ["127.0.0.1","10.0.0.1","172.16.1.1","192.168.1.1","169.254.169.254","::1","::ffff:127.0.0.1","fc00::1"]) assert.equal(publicAddress(address),false);
  assert.equal(publicAddress("93.184.216.34"),true);
  for(const url of ["file:///etc/passwd","javascript:alert(1)","https://user:secret@example.com","http://127.0.0.1","http://169.254.169.254/latest","https://internal","https://example.com:8080"]) await assert.rejects(browserUrl(url),{code:"INVALID_BROWSER_URL"});
  const resolver = async () => [{address:"10.0.0.1",family:4}];
  await assert.rejects(browserUrl("https://example.com",resolver as never),{code:"INVALID_BROWSER_URL"});
});
test("sessionStorage logins are backed up per origin without overwriting a fresh login", () => {
  class MemoryStorage {
    [key:string]: unknown;
    getItem(key:string) { return Object.hasOwn(this,key) ? String(this[key]) : null; }
    setItem(key:string,value:string) { this[key]=value; }
    removeItem(key:string) { delete this[key]; }
  }
  const localStorage = new MemoryStorage(); const sessionStorage = new MemoryStorage();
  const sandbox = { location:{protocol:"https:"}, localStorage, sessionStorage, window:{ addEventListener:()=>{} } };
  sessionStorage.setItem("login", "fixture-login-token");
  runInNewContext(`(${saveSessionStorage.toString()})(${JSON.stringify(LOGIN_STORAGE_KEY)})`,sandbox);
  sessionStorage.removeItem("login");
  runInNewContext(`(${restoreSessionStorage.toString()})(${JSON.stringify(LOGIN_STORAGE_KEY)})`,sandbox);
  assert.equal(sessionStorage.getItem("login"),"fixture-login-token"); assert.equal(localStorage.getItem(LOGIN_STORAGE_KEY),null);
  localStorage.setItem(LOGIN_STORAGE_KEY,JSON.stringify({login:"old-token"})); sessionStorage.setItem("login","new-token");
  runInNewContext(`(${restoreSessionStorage.toString()})(${JSON.stringify(LOGIN_STORAGE_KEY)})`,sandbox);
  assert.equal(sessionStorage.getItem("login"),"new-token");
});
test("unattended Browserbase runs read pages, preserve context and flag actions for review without clicking",async()=>{
  const f=fixture();const attention:string[]=[];f.browser.unattended=true;f.browser.onAttention=reason=>attention.push(reason);
  const model=new ScriptedModel([navigate(),modelResponse([functionCall("browser_read",{instruction:"Read the page"},{callId:"read"})]),observe(),act(),answer()]);
  await collect(await prepare(model,f.browser));assert.equal(f.log.launches,1);assert.equal(f.log.reads,1);assert.equal(f.log.acts,0);assert.equal(f.log.approvals,0);assert.equal(f.log.closes,1);assert.equal(attention.length,1);assert.deepEqual(f.log.released,[true]);
});
test("unattended browser failures are reported for review without leaking upstream exceptions",async()=>{
  const f=fixture();const original=f.browser.factory;const reasons:string[]=[];f.browser.unattended=true;f.browser.onAttention=reason=>reasons.push(reason);f.browser.factory=async(...args)=>({...await original(...args),read:async()=>{throw new Error('private upstream credential');}});
  await collect(await prepare(new ScriptedModel([navigate(),modelResponse([functionCall('browser_read',{instruction:'Read the page'},{callId:'read-failed'})]),answer()]),f.browser));assert.equal(reasons.length,1);assert.doesNotMatch(reasons.join(),/private upstream/);assert.equal(f.log.closes,1);
});
