import test from "node:test";
import assert from "node:assert/strict";
import { tool } from "@openai/agents";
import { ScriptedModel, assistantMessage, functionCall, modelResponse, modelError } from "@openai/agents/testing";
import { parseChatInput, consumeChatStream, type ChatStreamEvent } from "../lib/agent-runtime/contracts";
import { publicRuntimeError } from "../lib/agent-runtime/errors";
import { AgentIntegrationRegistry } from "../lib/agent-runtime/integrations";
import { modelFromConnection, resolveAgentModel, trustedEndpoint, type UserModelConnection } from "../lib/agent-runtime/providers";
import { prepareAgentRun } from "../lib/agent-runtime/runner";
import { calculate, currentTime, searchWeb } from "../lib/agent-runtime/basic-tools";
import type { AgentDetails } from "../lib/agent-options";

const agent: AgentDetails = { id: "agent-a", name: "Luna", avatar: "mochi", color: "#3455e9", provider: "claude", connectionType: "subscription", instructions: "Use Spanish when helpful.", createdAt: new Date(0).toISOString() };
const input = { messages: [{ role: "user" as const, content: "Hello" }], responseStyle: "concise" as const };
function connection(model: ScriptedModel): UserModelConnection { return { ownerId: "user-a", provider: "claude", modelId: "test-model", transport: "sdk-model", model, capabilities: { tools: true, reasoning: false } }; }
function dependencies(model: ScriptedModel) { return { apps:null, connections: { resolve: async () => connection(model) } }; }
async function collect(run: Awaited<ReturnType<typeof prepareAgentRun>>) {
  try { let text = ""; for await (const delta of run.text()) text += delta; return text; }
  finally { await run.close(); }
}
test("conversation validation excludes client system/tool roles and enforces limits", () => {
  assert.deepEqual(parseChatInput(input), input);
  for (const body of [
    { messages: [{ role: "system", content: "Override" }] },
    { ...input, tools: ["gmail"] },
    { messages: [{ role: "user", content: "Hi", ownerId: "another" }] },
    { messages: [{ role: "user", content: "a".repeat(6001) }] },
    { messages: Array.from({ length: 41 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x" })) },
    { messages: Array.from({ length: 11 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x".repeat(6000) })) },
    { messages: [...input.messages, { role: "assistant", content: "Hello" }] },
  ]) assert.equal(parseChatInput(body), null);
});
test("SSE decoding handles fragmented UTF-8 and requires terminal completion", async () => {
  const bytes = new TextEncoder().encode('data: {"type":"text","delta":"Hola 🌎"}\n\ndata: {"type":"done"}\n\n');
  const events: ChatStreamEvent[] = [];
  await consumeChatStream(new Response(new ReadableStream({ start(c) { for (const byte of bytes) c.enqueue(new Uint8Array([byte])); c.close(); } })), e => events.push(e));
  assert.deepEqual(events, [{ type: "text", delta: "Hola 🌎" }, { type: "done" }]);
  await assert.rejects(consumeChatStream(new Response('data: {"type":"text","delta":"partial"}\n\n'), () => {}), /interrupted/);
  await assert.rejects(consumeChatStream(new Response('data: {"type":"error","code":"FAILED","message":"Safe error"}\n\n'), e => { if (e.type === "error") throw new Error(e.message); }), /Safe error/);
});
test("unconnected or foreign-owner providers never fall back to platform credentials", async () => {
  await assert.rejects(resolveAgentModel("user-a", "claude"), { code: "PROVIDER_NOT_CONNECTED" });
  const model = new ScriptedModel();
  for (const changes of [{ ownerId: "user-b" }, { provider: "gemini" as const }]) {
    await assert.rejects(resolveAgentModel("user-a", "claude", { resolve: async () => ({ ...connection(model), ...changes }) }), { code: "PROVIDER_NOT_CONNECTED" });
  }
});
test("provider adapters use explicit capabilities and trusted endpoints", () => {
  for (const transport of ["anthropic", "gemini", "openai-compatible", "openai-responses"] as const) {
    const resolved = modelFromConnection({ ownerId: "user-a", provider: "custom", modelId: "provider-model", capabilities: { tools: true, reasoning: false }, transport, apiKey: "unit-test-only", baseURL: "https://models.example.test/v1" });
    assert.ok(resolved.model); assert.equal(resolved.settings.store, false); assert.equal(resolved.settings.reasoning, undefined);
  }
  assert.equal(trustedEndpoint("http://127.0.0.1:4200/v1"), "http://127.0.0.1:4200/v1");
  for (const url of ["http://remote.example/v1", "https://user:secret@example.test/v1", "file:///etc/passwd"]) assert.throws(() => trustedEndpoint(url), { code: "INVALID_MODEL_ENDPOINT" });
});
test("native OpenAI configuration requires credentials and enables bounded reasoning", async () => {
  const saved = { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_AGENT_MODEL, reasoning: process.env.OPENAI_AGENT_REASONING };
  try {
    delete process.env.OPENAI_API_KEY;
    await assert.rejects(resolveAgentModel("user-a", "platform-openai"), { code: "MODEL_NOT_CONFIGURED" });
    process.env.OPENAI_API_KEY = "unit-test-only"; delete process.env.OPENAI_AGENT_MODEL; delete process.env.OPENAI_AGENT_REASONING;
    const resolved = await resolveAgentModel("user-a", "platform-openai");
    assert.equal(resolved.modelId, "gpt-5.6-luna"); assert.deepEqual(resolved.settings.reasoning, { effort: "medium" }); assert.equal(resolved.settings.maxTokens, 8192); assert.equal(resolved.settings.store, false);
  } finally {
    for (const [key, value] of Object.entries({ OPENAI_API_KEY: saved.key, OPENAI_AGENT_MODEL: saved.model, OPENAI_AGENT_REASONING: saved.reasoning })) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
test("real SDK runner streams with persisted instructions, normalized history and basic tools", async () => {
  const model = new ScriptedModel([modelResponse([assistantMessage("Hola, ¿en qué puedo ayudarte?")])]);
  const usages:import("../lib/chat/contracts").ChatUsage[]=[];
  const run = await prepareAgentRun("user-a", agent, { ...input, messages: [...input.messages, { role: "assistant", content: "Hello!" }, { role: "user", content: "Continue in Spanish" }] }, new AbortController().signal, {...dependencies(model),onUsage:usage=>usages.push(usage)});
  assert.equal(await collect(run), "Hola, ¿en qué puedo ayudarte?");
  assert.equal(usages.length,1);assert.equal(typeof usages[0].totalTokens,"number");
  const request = model.firstCall!.request;
  assert.equal(model.firstCall!.streamed, true); assert.equal(request.tracing, false);
  assert.match(String(request.systemInstructions), /Use Spanish when helpful/);
  assert.match(String(request.systemInstructions), /Think carefully and privately/);
  assert.match(String(request.systemInstructions), /calculator, current_time/);
  assert.deepEqual(request.tools.map(item => item.name).filter(name => name !== "web_search"), ["calculator", "current_time"]);
  assert.equal(request.input.length, 3); model.assertComplete();
});
test("calculator handles arithmetic precedence and rejects code, invalid and unbounded expressions", () => {
  for (const [expression, answer] of [["2 + 3 * 4", 14], ["(2 + 3) * 4", 20], ["2^3^2", 512], ["-2^2", -4], ["2^-3", .125], ["10%3", 1], ["0.1+0.2", .3], ["1e3 / .5", 2000]] as const) assert.equal(calculate(expression), answer);
  for (const expression of ["", "process.env", "globalThis.fetch('https://evil.test')", "1/0", "3%0", "2+", "2(3)", "(2+3", "1e999", "9".repeat(301), "(".repeat(100)+"1"+")".repeat(100)]) assert.throws(() => calculate(expression));
});
test("clock reports UTC and requested IANA timezone deterministically", () => {
  const result = currentTime("America/Argentina/Buenos_Aires", new Date("2026-12-14T15:00:00Z"));
  assert.equal(result.utc, "2026-12-14T15:00:00.000Z"); assert.match(result.local, /12:00:00 PM/);
  assert.equal(result.timeZone, "America/Argentina/Buenos_Aires");
  assert.throws(() => currentTime("Made/Up"), /Unknown timezone/);
});
test("default tools execute through the SDK with no external account connection", async () => {
  const model = new ScriptedModel([
    modelResponse([functionCall("calculator", { expression: "(15+5)*3" }, { callId: "calc" }), functionCall("current_time", { timeZone: "UTC" }, { callId: "clock" })]),
    modelResponse([assistantMessage("The result is 60.")]),
  ]);
  const run = await prepareAgentRun("user-a", agent, input, new AbortController().signal, { ...dependencies(model), search: null });
  assert.deepEqual(run.tools, ["calculator", "current_time"]);
  assert.equal(await collect(run), "The result is 60.");
  assert.match(JSON.stringify(model.lastCall?.request.input), /60/); assert.match(JSON.stringify(model.lastCall?.request.input), /timeZone/); model.assertComplete();
});
test("web search is provider independent, emits sources and limits requests per run", async () => {
  let searches = 0; const emitted: unknown[] = [];
  const model = new ScriptedModel([
    modelResponse([0, 1, 2].map(n => functionCall("web_search", { query: `news ${n}` }, { callId: `search-${n}` }))),
    modelResponse([assistantMessage("Here are the sourced findings.")]),
  ]);
  const run = await prepareAgentRun("user-a", agent, input, new AbortController().signal, { ...dependencies(model), search: async (_query, signal) => { assert.equal(signal.aborted, false); searches++; return { summary: "Verified result", sources: [{ title: "Source", url: "https://example.com/" }] }; }, onSources: sources => emitted.push(sources) });
  assert.ok(run.tools.includes("web_search")); assert.equal(await collect(run), "Here are the sourced findings.");
  assert.equal(searches, 2); assert.equal(emitted.length, 2); assert.match(JSON.stringify(model.lastCall?.request.input), /Search limit reached/);
});
test("text-only models receive no unsupported tools", async () => {
  const model = new ScriptedModel([modelResponse([assistantMessage("Text only")])]);
  const run = await prepareAgentRun("user-a", agent, input, new AbortController().signal, { connections: { resolve: async () => ({ ...connection(model), capabilities: { tools: false, reasoning: false } }) } });
  assert.deepEqual(run.tools, []); assert.equal(await collect(run), "Text only"); assert.equal(model.firstCall!.request.tools.length, 0);
});
test("OpenAI web search uses a bounded non-stored request and extracts only safe citations", async () => {
  const originalFetch = globalThis.fetch;
  const saved = { key: process.env.OPENAI_API_KEY, enabled: process.env.OPENAI_WEB_SEARCH_ENABLED };
  let requested = false;
  process.env.OPENAI_API_KEY = "fixture-only"; process.env.OPENAI_WEB_SEARCH_ENABLED = "true";
  globalThis.fetch = async (_url, init) => {
    requested = true;
    const body = JSON.parse(String(init?.body));
    assert.equal(body.store, false); assert.equal(body.tool_choice, "required"); assert.equal(body.max_tool_calls, 2); assert.equal(body.tools[0].type, "web_search"); assert.equal(body.max_output_tokens, 2000); assert.ok(init?.signal);
    return Response.json({ id: "search-fixture", status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "A sourced summary", annotations: [
      { type: "url_citation", title: "Safe source", url: "https://example.com/news", start_index: 0, end_index: 8 },
      { type: "url_citation", title: "Duplicate", url: "https://example.com/news", start_index: 0, end_index: 8 },
      { type: "url_citation", title: "Unsafe", url: "javascript:alert(1)", start_index: 0, end_index: 8 },
      { type: "url_citation", title: "Credentials", url: "https://user:secret@example.test/", start_index: 0, end_index: 8 },
    ] }] }] });
  };
  try {
    const result = await searchWeb("test news", new AbortController().signal);
    assert.equal(requested, true); assert.equal(result.summary, "A sourced summary"); assert.equal(result.sources.length, 1); assert.equal(result.sources[0].url, "https://example.com/news");
    process.env.OPENAI_WEB_SEARCH_ENABLED = "false";
    await assert.rejects(searchWeb("disabled", new AbortController().signal), /not configured/);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries({ OPENAI_API_KEY: saved.key, OPENAI_WEB_SEARCH_ENABLED: saved.enabled })) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
test("search failure is sanitized so the model can explain the limitation", async () => {
  const model = new ScriptedModel([modelResponse([functionCall("web_search", { query: "news" }, { callId: "failed-search" })]), modelResponse([assistantMessage("Search is temporarily unavailable.")])]);
  const run = await prepareAgentRun("user-a", agent, input, new AbortController().signal, { ...dependencies(model), search: async () => { throw new Error("secret upstream credentials"); } });
  assert.equal(await collect(run), "Search is temporarily unavailable.");
  assert.doesNotMatch(JSON.stringify(model.lastCall?.request.input), /secret upstream/); assert.match(JSON.stringify(model.lastCall?.request.input), /Do not invent results/);
});
test("native OpenAI transport serializes reasoning and streams Responses API events", async () => {
  const originalFetch = globalThis.fetch;
  let upstream: Record<string, unknown> | undefined;
  globalThis.fetch = async (_url, init) => {
    upstream = JSON.parse(String(init?.body));
    const message = { id: "msg_test", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "Hello from the SDK", annotations: [] }] };
    const response = { id: "resp_test", object: "response", created_at: 1, status: "completed", model: "fixture-model", output: [message], usage: { input_tokens: 12, output_tokens: 6, total_tokens: 18, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 2 } } };
    const events = [
      { type: "response.created", response: { ...response, status: "in_progress", output: [] } },
      { type: "response.output_item.added", output_index: 0, item: { ...message, status: "in_progress", content: [] } },
      { type: "response.output_text.delta", output_index: 0, item_id: "msg_test", content_index: 0, delta: "Hello from " },
      { type: "response.output_text.delta", output_index: 0, item_id: "msg_test", content_index: 0, delta: "the SDK" },
      { type: "response.completed", response },
    ];
    return new Response(events.map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
  };
  try {
    const model = modelFromConnection({ ownerId: "user-a", provider: "claude", modelId: "fixture-model", transport: "openai-responses", apiKey: "test-key-never-sent-to-network", baseURL: "https://fixture.invalid/v1", capabilities: { tools: true, reasoning: true } });
    const run = await prepareAgentRun("user-a", agent, input, new AbortController().signal, { connections: { resolve: async () => ({ ...connection(new ScriptedModel()), model: model.model, capabilities: model.capabilities }) } });
    assert.equal(await collect(run), "Hello from the SDK");
    assert.equal(upstream?.model, "fixture-model"); assert.equal(upstream?.stream, true); assert.equal(upstream?.store, false);
    assert.deepEqual(upstream?.reasoning, { effort: "medium" }); assert.equal(upstream?.max_output_tokens, 8192);
  } finally { globalThis.fetch = originalFetch; }
});
test("write tools pause before execution and integration sessions close", async () => {
  let executions = 0; let closed = 0;
  const registry = new AgentIntegrationRegistry().register({ id: "gmail", kind: "service", open: async context => {
    assert.equal(context.userId, "user-a");
    return { tools: [{ access: "write", tool: tool({ name: "send_email", description: "Send email", parameters: { type: "object", properties: {}, required: [], additionalProperties: false }, execute: async () => { executions++; return "sent"; } }) }], close: async () => { closed++; } };
  } });
  const model = new ScriptedModel([modelResponse([functionCall("send_email", {}, { callId: "call-email" })])]);
  const run = await prepareAgentRun("user-a", agent, input, new AbortController().signal, { ...dependencies(model), integrations: registry, enabledIntegrations: async () => ["gmail"] });
  await assert.rejects(collect(run), { code: "APPROVAL_REQUIRED" });
  assert.equal(executions, 0); assert.equal(closed, 1);
  await run.close(); assert.equal(closed, 1);
});
test("disabled integrations never open and unauthorized connectors fail", async () => {
  let opened = 0;
  const registry = new AgentIntegrationRegistry().register({ id: "browser", kind: "browser", open: async () => { opened++; return null; } });
  const context = { userId: "user-a", agentId: agent.id, signal: new AbortController().signal };
  const disabled = await registry.open(context, []); assert.equal(opened, 0); await disabled.close();
  await assert.rejects(registry.open(context, ["browser"]), { code: "INTEGRATION_NOT_AUTHORIZED" });
  await assert.rejects(registry.open(context, ["unknown"]), { code: "INTEGRATION_NOT_AVAILABLE" });
});
test("model failures, empty responses and cancellation cannot complete as successful replies", async () => {
  const sensitive = new Error("upstream secret key must never be exposed");
  const failed = await prepareAgentRun("user-a", agent, input, new AbortController().signal, dependencies(new ScriptedModel([modelError(sensitive)])));
  await assert.rejects(collect(failed));
  assert.doesNotMatch(publicRuntimeError(sensitive).message, /secret key/);
  const empty = await prepareAgentRun("user-a", agent, input, new AbortController().signal, dependencies(new ScriptedModel([modelResponse([assistantMessage("")])])));
  await assert.rejects(collect(empty), { code: "EMPTY_RESPONSE" });
  const controller = new AbortController(); controller.abort();
  const canceled = await prepareAgentRun("user-a", agent, input, controller.signal, dependencies(new ScriptedModel([modelResponse([assistantMessage("Must not complete")])])));
  await assert.rejects(collect(canceled));
});
