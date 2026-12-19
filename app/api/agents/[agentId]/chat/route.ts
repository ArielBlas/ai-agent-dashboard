import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getUserAgents } from "@/lib/agents";
import { parseChatInput, type ChatStreamEvent } from "@/lib/agent-runtime/contracts";
import { AgentRuntimeError, publicRuntimeError } from "@/lib/agent-runtime/errors";
import { providerStatus } from "@/lib/agent-runtime/providers";
import { prepareAgentRun } from "@/lib/agent-runtime/runner";
import { BROWSER_RUN_MS } from "@/lib/agent-runtime/browser/config";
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
  try {
    const { userId, agent } = await ownedAgent(params);
    if (Number(request.headers.get("content-length")) > 300_000) return json({ code: "INVALID_INPUT", message: "This conversation is too large. Please start a new chat." }, 413);
    const input = parseChatInput(await request.json().catch(() => null));
    if (!input) return json({ code: "INVALID_INPUT", message: "Use a text conversation of up to 40 alternating messages, 6,000 characters per message and 60,000 characters total." }, 400);
    if ((active.get(userId) ?? 0) >= 2) return json({ code: "TOO_MANY_RUNS", message: "Two replies are already running. Stop one or try again shortly." }, 429);
    active.set(userId, (active.get(userId) ?? 0) + 1);
    let released = false;
    release = () => { if (released) return; released = true; const remaining = (active.get(userId) ?? 1) - 1; if (remaining > 0) active.set(userId, remaining); else active.delete(userId); };
    const controller = new AbortController();
    const signal = AbortSignal.any([request.signal, controller.signal, AbortSignal.timeout(BROWSER_RUN_MS)]);
    let emitSources: ((event: ChatStreamEvent) => void) | undefined;
    const prepared = await prepareAgentRun(userId, agent, input, signal, { onSources: sources => emitSources?.({ type: "sources", sources }), onBrowser: browser => emitSources?.({ type: "browser", browser }), onBrowserApproval: approval => emitSources?.({ type: "browser_approval", approval }),onAppCard:card=>emitSources?.({type:"app_card",card}),onAppApproval:approval=>emitSources?.({type:"app_approval",approval}) });
    const encoder = new TextEncoder(); let disconnected = false;
    const body = new ReadableStream<Uint8Array>({
      async start(stream) {
        function emit(event: ChatStreamEvent) { if (!disconnected) stream.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); }
        emitSources = emit;
        try {
          emit({ type: "metadata", provider: prepared.provider, model: prepared.model, tools: prepared.tools });
          for await (const delta of prepared.text()) emit({ type: "text", delta });
          signal.throwIfAborted(); await prepared.close(); emit({ type: "done" });
        } catch (error) {
          if (!request.signal.aborted && !disconnected) {
            const safe = signal.aborted ? new AgentRuntimeError("RUN_TIMEOUT", "The reply was stopped or timed out. Please try again.") : publicRuntimeError(error);
            emit({ type: "error", code: safe.code, message: safe.message });
          }
        } finally { await prepared.close(); release?.(); if (!disconnected) { disconnected = true; stream.close(); } }
      },
      cancel() { disconnected = true; controller.abort(); },
    });
    return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
  } catch (error) { release?.(); const safe = publicRuntimeError(error); return json({ code: safe.code, message: safe.message }, safe.status); }
}
