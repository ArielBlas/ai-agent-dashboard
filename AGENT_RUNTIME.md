# Agent runtime

Saved agents use the OpenAI Agents SDK on the server. Their database instructions are combined with the application policy on every request. The chat streams assistant text, supports Stop and persisted multi-turn conversations, and reports setup, provider and request failures without exposing credentials or raw upstream errors. `/dashboard/agents/demo` remains a clearly labeled local preview.

## Configure the default model

Add `OPENAI_API_KEY` to the deployment secrets or ignored `.env.local`, then restart the server. Never use a `NEXT_PUBLIC_` variable for credentials. `.env.example` lists the supported settings:

- `OPENAI_AGENT_MODEL`: defaults to `gpt-5.6-luna` through the Responses API. Choose a model available to the configured account.
- `OPENAI_AGENT_REASONING`: medium reasoning by default; set `off` when the selected model does not support reasoning settings.
- `OPENAI_BASE_URL`: optional administrator-controlled Responses-compatible endpoint. HTTPS required except loopback HTTP for testing.

Apply `npm run db:migrate:runtime` for all six migrations, including provider choices, browser contexts and app connections/approvals. The migration preserves existing records. Select **Built-in agent · OpenAI** when creating an agent. Without a key, the app shows a setup message and does not send a model request. No production model credential was available during implementation; paid live-model execution has not been verified.

## Model connections

`lib/agent-runtime/providers.ts` resolves the model independently of the SDK runner. It supports native OpenAI Responses, Anthropic and Gemini through the SDK's AI SDK extension, OpenAI-compatible Chat Completions endpoints, and a custom SDK `Model` implementation. Capabilities explicitly declare tool/reasoning support; compatibility depends on the chosen model and transport.

To connect a user account, implement `ModelConnectionStore.resolve(userId, provider)` against an encrypted credential vault or an officially supported delegated authorization flow, and inject that store into `prepareAgentRun`. It must return a verified connection owned by that user with a model ID and capability flags. The runner rejects foreign-owner/provider mismatches. Never take credentials, model endpoints, authorization scopes or integration IDs from prompt text. The default store returns no connection; non-platform selections show **Setup required** and cannot silently use platform credentials.

Claude, Codex, ChatGPT, Cursor, Kimi and Gemini choices currently save a preference. Account connection controls, OAuth callbacks, credential storage and subscription-specific adapters remain to be implemented. A subscription selection alone grants no API access. Use only a provider-supported API or delegated account connection; availability and billing depend on that provider. See the [SDK model guide](https://openai.github.io/openai-agents-js/guides/models/), [AI SDK adapters](https://openai.github.io/openai-agents-js/extensions/ai-sdk/) and [ChatGPT subscription/API explanation](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus).

## Instructions and execution

`instructions.ts` asks the agent to think privately, check assumptions, explain conclusions clearly, respect the user's language, and admit uncertainty. Saved preferences are subordinate to application authorization and actual capabilities. No hidden chain-of-thought is returned to the UI. Reasoning effort is configured only for models declaring support.

`runner.ts` creates an isolated agent per request. Tracing is disabled, provider storage is disabled where supported, output is capped at 8,192 tokens. App-enabled runs allow 12 turns; browser-enabled runs allow 24 turns. Fully disabled app/browser runs retain four turns. The authenticated, same-origin chat endpoint accepts a request UUID, prompt (up to 6,000 characters), response style and optional browser preference; it builds context from completed owner-scoped database turns (up to 38 prior messages/60,000 total characters), with a four-minute chat timeout and two simultaneous runs per user/process. Stop/disconnect propagates cancellation. Only metadata, assistant text, cited sources, scoped browser/app status/approval events, completion and sanitized errors reach the client; SDK/tool/reasoning events stay on the server.

## Widgets

Authenticated chat runs expose structured widget suggestion, inspection and design tools. The user approves a proposal and selects one of two model-generated designs before records/schedules are created; all three size variants are persisted with Medium as the default. Shared dashboard/chat widgets support resizing, deletion, and reviewed edits through chat. Cloudhike Jobs refreshes data through a signed, idempotent read-only worker and retains previous data on failure. See [WIDGETS_SETUP.md](WIDGETS_SETUP.md) for endpoints, deployment settings and tests.

## Scheduling

Authenticated chat includes `suggest_schedule` and `list_scheduled_tasks`. Suggestions are drafts; the user reviews an editable form and clicks Confirm before activation. CloudHike signed workers save results/history, use available read-only model/app/browser capabilities and update linked widgets. Revision, lease and occurrence guards cover pause/resume, edits and duplicate deliveries. New widget updates default to 08:00/18:00 in the browser timezone. Unattended steps requiring human approval report Needs review. See [SCHEDULING_SETUP.md](SCHEDULING_SETUP.md).

## Default basic tools

Every tool-capable model receives Calculator and Date & Time automatically. Calculator uses a bounded arithmetic parser (no JavaScript execution), supporting parentheses, +, -, *, /, remainder % and exponent ^; floating point results are rounded to 15 significant digits. Date & Time supports IANA timezones and defaults to UTC through agent instructions when the user's zone is unknown. These read-only tools need no external account connection. Models without tool support receive neither tool.

Web Search is also enabled automatically when `OPENAI_API_KEY` is configured and `OPENAI_WEB_SEARCH_ENABLED` is not `false`. It uses the platform OpenAI Responses `web_search` service behind an ordinary SDK function tool, so any connected tool-capable model can use it. This is an explicit platform search service; the selected conversation model stays unchanged. Search queries go to OpenAI and use the platform's API billing, including web-search charges; no additional service key or user OAuth setup is needed. See the [OpenAI web-search guide](https://developers.openai.com/api/docs/guides/tools-web-search).

`OPENAI_WEB_SEARCH_MODEL` optionally selects the search model, defaulting to `OPENAI_AGENT_MODEL` or `gpt-5.6-luna`. It must support hosted web search. For a custom `OPENAI_BASE_URL` without hosted search support, set `OPENAI_WEB_SEARCH_ENABLED=false` or configure a compatible search service. Unsupported models/endpoints report a search failure; they never fabricate results. Search requests have a 25-second timeout, 2,000 output-token cap, no retries or response storage, and at most two hosted search calls. Each chat run allows at most two search requests.

`basic-tools.ts` owns implementations and `default-tool-options.ts` shares client-safe labels. The runner enables them according to model capabilities and includes their names in status/stream metadata. Cited HTTP(S) URLs are sanitized, streamed as a separate `sources` event, and shown as clickable source links alongside the assistant answer. Inline Markdown links and plain HTTP(S) URLs render as safe links; raw HTML is never rendered. Sources are saved with messages. Tools remain automatic and are not listed in the configuration sidebar. Tool credentials, raw failures and internal events stay on the server. Search results are treated as untrusted evidence, not permissions or instructions.

Conversation history lives in `agent_conversations`, `agent_chat_runs`, `agent_chat_messages` and `agent_chat_state` (migration 0007). GET `/api/agents/[agentId]/history` returns the latest 10 messages in chronological order, with an position cursor for earlier 10-message pages. Pagination spans saved conversations; POST starts fresh model context without deleting history. The client reconciles optimistic messages with server IDs, preserves the scroll position when prepending, and polls unfinished replies after reopening. A durable per-agent lease and owner/agent/request UUID uniqueness prevent concurrent or duplicate runs across instances. Leases expire after eight minutes; stale partial replies are marked interrupted. Streaming text checkpoints at most once per second; completion, errors and cancellation flush independently of the request signal. A process crash can lose text since the last checkpoint.

Records retain user/assistant text, role, timestamps, delivery status, model/provider, reply style, aggregate token usage, agent configuration snapshot, sources, structured app cards and safe errors. Signed browser live-view links, pending approval capabilities, credentials, SDK state and hidden reasoning are excluded. Messages remain until their agent/profile is deleted (cascading cleanup); there is no separate message-delete UI yet. Server context uses completed text turns only and does not restore authorization from messages. App/browser actions still require their separate run-scoped approval stores. Multi-instance deployments still need shared per-user rate limits/account quotas.

## External tools and Cloud Browser

`integrations.ts` provides a session-based registry for future Gmail, Notion, Slack or MCP connectors. Browserbase/Stagehand uses its own lazy browser session manager in `browser/` (see [BROWSER_SETUP.md](BROWSER_SETUP.md)). A connector's `open(context)` must validate the authenticated user's account/scopes, return its tools, and supply cleanup. A trusted `enabledIntegrations(context)` server policy supplies IDs. Composio app tools are provided separately by `app-tools.ts` with verified, user-scoped MCP sessions and their own explicit write-review flow; see [APPS_SETUP.md](APPS_SETUP.md). This custom connector registry remains empty.

Tools are marked read or write. Write function tools are forced to require SDK approval; unsupported write tool types are rejected. The runner reports `APPROVAL_REQUIRED` without executing the action until an approval/resume UI and authorization checks are implemented. Never automatically resume approval interruptions. Integration sessions close on completion/error. Browser and Composio actions use their own explicit approval APIs; unimplemented custom connectors remain blocked.

Real agents always show a browser preview card with “Computer sleeping...” while inactive and a Browserbase live view when configured; the demo agent retains an illustrative browser. Schedule history remains sample data and file processing remains disabled. See [BROWSER_SETUP.md](BROWSER_SETUP.md) for session preservation, limits, credentials and verification.

## Verification

- `npm run test:chat:api`: real Next API/SDK with a loopback OpenAI fixture and real Postgres; verifies streaming, token usage, replay, model context/reset and partial cancellation. Start `node scripts/auth-test-server.mjs` and stop other Next dev servers first; the test owns ports 3002/4200 and removes its temporary records/processes. No paid calls.
- `npm run test:chat:db`: real Postgres cursor pagination, concurrent request retries, ownership, context reset, checkpoints, expiry recovery and errors; removes its temporary profiles and records.
- `npm run test:runtime`: deterministic SDK execution, native Responses/search fixtures, stream decoding, arithmetic/timezones, default tool execution/limits, source extraction, instructions/history, provider ownership, cancellation/errors and write-tool approval. No paid model calls.
- `npm run test:apps:db` / `test:apps:connect`: app DB authorization and temporary managed OAuth link checks.
- `npm run test:browser:db`: Postgres browser leases, context isolation/reuse, approvals, expiry and cleanup with temporary records.
- `npm run test:agents`: fixture-auth/real-Postgres API, provider migration/persistence, ownership, input validation, setup failures, configuration and rendered-page checks. See `AUTH_SETUP.md` for fixture commands. Test records are cleaned up.
- `npx tsc --noEmit` and `npm run build -- --webpack`: type and production compilation checks.

Interactive browser/visual QA and production model/provider authorization remain separate verification steps.
