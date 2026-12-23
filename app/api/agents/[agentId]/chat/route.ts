import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getUserAgents } from "@/lib/agents";
import { type ChatStreamEvent } from "@/lib/agent-runtime/contracts";
import { AgentRuntimeError, publicRuntimeError } from "@/lib/agent-runtime/errors";
import { providerStatus } from "@/lib/agent-runtime/providers";
import { prepareAgentRun } from "@/lib/agent-runtime/runner";
import { BROWSER_RUN_MS } from "@/lib/agent-runtime/browser/config";
import { parseSavedChatRequest, type MessageMetadata } from "@/lib/chat/contracts";
import { beginChatRun, runMessages, saveAssistant, savedContext } from "@/lib/chat/history";
import { getProposal,getWidget } from "@/lib/widgets/store";
export const runtime = "nodejs";
export const maxDuration = 300;
const active = new Map<string, number>();
function json(body: unknown, status = 200) { return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } }); }
async function ownedAgent(params: Promise<{ agentId: string }>) {
  const session = await getSession();
  if (!session) throw new AgentRuntimeError("UNAUTHENTICATED", "Please sign in to chat with your agent.", 401);
  const { agentId } = await params;
  const agent = (await getUserAgents(session.user.id)).find(item => item.id === agentId);
  if (!agent) throw new AgentRuntimeError("NOT_FOUND", "Agent not found.", 404);
  return { userId: session.user.id, agent };
}
export async function GET(_request: NextRequest, { params }: { params: Promise<{ agentId: string }> }) {
  try { const { agent } = await ownedAgent(params); return json(providerStatus(agent.provider)); }
  catch (error) { const safe = publicRuntimeError(error); return json({ code: safe.code, message: safe.message }, safe.status); }
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ agentId: string }> }) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return json({ code: "INVALID_ORIGIN", message: "Invalid request origin." }, 403);
  let release: (() => void) | undefined;
  let saved: {userId:string;runId:string}|undefined;
  try {
    const { userId, agent } = await ownedAgent(params);
    if (Number(request.headers.get("content-length")) > 30_000) return json({ code: "INVALID_INPUT", message: "Prompt is too large." }, 413);
    const input = parseSavedChatRequest(await request.json().catch(() => null));
    if (!input) return json({ code: "INVALID_INPUT", message: "Provide a request UUID and a prompt of up to 6,000 characters." }, 400);
    if ((active.get(userId) ?? 0) >= 2) return json({ code: "TOO_MANY_RUNS", message: "Two replies are already running. Stop one or try again shortly." }, 429);
    active.set(userId, (active.get(userId) ?? 0) + 1);
    let released = false;
    release = () => { if (released) return; released = true; const remaining = (active.get(userId) ?? 1) - 1; if (remaining > 0) active.set(userId, remaining); else active.delete(userId); };
    const run=await beginChatRun(userId,agent,input);
    if(run.replay){release();return json({replay:true,messages:run.messages,status:run.status});}
    saved={userId,runId:run.runId};
    let widgetContext="";
    if(input.widgetProposalId){const proposal=await getProposal(userId,input.widgetProposalId,agent.id);if(!["accepted","designed"].includes(proposal.status))throw new AgentRuntimeError("WIDGET_CONSENT_REQUIRED","Approve this widget suggestion using its review card first.",409);widgetContext=`Approved widget suggestion ${proposal.id}. Inspect it and use design_widget to generate exactly two options. Do not create another suggestion.`;}
    if(input.widgetContextId){const widget=await getWidget(userId,input.widgetContextId,agent.id);widgetContext+=`\nThe user selected widget ${widget.id} (${JSON.stringify(widget.data.title)}) to edit. Inspect it and preserve unrequested settings. Propose edits for review; do not apply them directly.`;}
    const controller = new AbortController();
    const signal = AbortSignal.any([request.signal, controller.signal, AbortSignal.timeout(BROWSER_RUN_MS)]);
    const metadata:MessageMetadata={responseStyle:input.responseStyle};
    let emitSources: ((event: ChatStreamEvent) => void) | undefined;
    function record(event:ChatStreamEvent){
      if(event.type==="schedule_proposal")metadata.scheduleProposals=[...(metadata.scheduleProposals||[]).filter(item=>item.id!==event.task.id),event.task];
      if(event.type==="widget_proposal")metadata.widgetProposals=[...(metadata.widgetProposals||[]).filter(item=>item.id!==event.proposal.id),event.proposal];
      if(event.type==="sources")metadata.sources=[...new Map([...(metadata.sources||[]),...event.sources].map(source=>[source.url,source])).values()].slice(0,16);
      if(event.type==="app_card")metadata.appCards=[...(metadata.appCards||[]).filter(card=>card.id!==event.card.id),event.card];
      // Live-view URLs and pending approval capabilities are deliberately ephemeral.
      if(event.type==="browser")metadata.browser={status:event.browser.status,message:event.browser.message};
      emitSources?.(event);
    }
    const context=await savedContext(userId,agent.id,run.conversationId,input.prompt);
    if(widgetContext)context[context.length-1]={role:"user",content:input.prompt+"\nApplication widget context:\n"+widgetContext};
    const prepared = await prepareAgentRun(userId, agent, {...input,messages:context}, signal, { scheduling:{runId:run.runId,timezone:input.timezone||"UTC",onSchedule:task=>record({type:"schedule_proposal",task})}, widgets:{runId:run.runId,onProposal:proposal=>record({type:"widget_proposal",proposal})},onUsage:usage=>{metadata.usage=usage;},onSources: sources => record({ type: "sources", sources }), onBrowser: browser => record({ type: "browser", browser }), onBrowserApproval: approval => record({ type: "browser_approval", approval }),onAppCard:card=>record({type:"app_card",card}),onAppApproval:approval=>record({type:"app_approval",approval}) });
    metadata.provider=prepared.provider;metadata.model=prepared.model;
    const encoder = new TextEncoder(); let disconnected = false;
    const body = new ReadableStream<Uint8Array>({
      async start(stream) {
        function emit(event: ChatStreamEvent) { if (!disconnected) stream.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); }
        emitSources = emit;
        let text="",lastSave=0;
        try {
          emit({type:"saved",messages:run.messages});
          emit({ type: "metadata", provider: prepared.provider, model: prepared.model, tools: prepared.tools });
          for await (const delta of prepared.text()) {
            text+=delta;
            if(text.length>128_000)throw new AgentRuntimeError("REPLY_TOO_LARGE","The reply exceeded its size limit.");
            emit({ type: "text", delta });
            if(Date.now()-lastSave>1000){await saveAssistant(userId,run.runId,text,metadata);lastSave=Date.now();}
          }
          signal.throwIfAborted(); await prepared.close();
          await saveAssistant(userId,run.runId,text,metadata,"complete");
          emit({type:"saved",messages:await runMessages(userId,run.runId)});
          emit({ type: "done" });
        } catch (error) {
          const wasAborted=signal.aborted;controller.abort();
          const safe = wasAborted && !(error instanceof AgentRuntimeError) ? new AgentRuntimeError("RUN_INTERRUPTED", "The reply was stopped or timed out. Please try again.") : publicRuntimeError(error);
          metadata.error={code:safe.code,message:safe.message};
          await saveAssistant(userId,run.runId,text,metadata,request.signal.aborted||disconnected?"interrupted":"error").catch(()=>{});
          if (!request.signal.aborted && !disconnected) {
            emit({type:"saved",messages:await runMessages(userId,run.runId)});
            emit({ type: "error", code: safe.code, message: safe.message });
          }
        } finally { try { await prepared.close(); } finally { release?.(); if (!disconnected) { disconnected = true; stream.close(); } } }
      },
      cancel() { disconnected = true; controller.abort(); },
    });
    return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
  } catch (error) {
    release?.(); const safe = publicRuntimeError(error);
    if(saved){await saveAssistant(saved.userId,saved.runId,"",{error:{code:safe.code,message:safe.message}},request.signal.aborted?"interrupted":"error").catch(()=>{});return json({code:safe.code,message:safe.message,messages:await runMessages(saved.userId,saved.runId)},safe.status);}
    return json({ code: safe.code, message: safe.message }, safe.status);
  }
}
