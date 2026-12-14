import test from "node:test";
import assert from "node:assert/strict";
import { tool } from "@openai/agents";
import { ScriptedModel, assistantMessage, functionCall, modelResponse, modelError } from "@openai/agents/testing";
import { parseChatInput, consumeChatStream, type ChatStreamEvent } from "../lib/agent-runtime/contracts";
import { publicRuntimeError } from "../lib/agent-runtime/errors";
import { AgentIntegrationRegistry } from "../lib/agent-runtime/integrations";
import { modelFromConnection, resolveAgentModel, trustedEndpoint, type UserModelConnection } from "../lib/agent-runtime/providers";
import { prepareAgentRun } from "../lib/agent-runtime/runner";
import type { AgentDetails } from "../lib/agent-options";

const agent: AgentDetails = { id: "agent-a", name: "Luna", avatar: "mochi", color: "#3455e9", provider: "claude", connectionType: "subscription", instructions: "Use Spanish when helpful.", createdAt: new Date(0).toISOString() };
const input = { messages: [{ role: "user" as const, content: "Hello" }], responseStyle: "concise" as const };
function connection(model: ScriptedModel): UserModelConnection { return { ownerId: "user-a", provider: "claude", modelId: "test-model", transport: "sdk-model", model, capabilities: { tools: true, reasoning: false } }; }
function dependencies(model: ScriptedModel) { return { connections: { resolve: async () => connection(model) } }; }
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
test("real SDK runner streams with persisted instructions, normalized history and no default tools", async () => {
  const model = new ScriptedModel([modelResponse([assistantMessage("Hola, ¿en qué puedo ayudarte?")])]);
  const run = await prepareAgentRun("user-a", agent, { ...input, messages: [...input.messages, { role: "assistant", content: "Hello!" }, { role: "user", content: "Continue in Spanish" }] }, new AbortController().signal, dependencies(model));
  assert.equal(await collect(run), "Hola, ¿en qué puedo ayudarte?");
  const request = model.firstCall!.request;
  assert.equal(model.firstCall!.streamed, true); assert.equal(request.tracing, false);
  assert.match(String(request.systemInstructions), /Use Spanish when helpful/);
  assert.match(String(request.systemInstructions), /Think carefully and privately/);
  assert.match(String(request.systemInstructions), /none; text conversation only/);
  assert.equal(request.tools.length, 0); assert.equal(request.input.length, 3); model.assertComplete();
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
