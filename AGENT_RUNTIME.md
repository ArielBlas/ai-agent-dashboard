# Agent runtime

Saved agents use the OpenAI Agents SDK on the server. Their database instructions are combined with the application policy on every request. The chat streams assistant text, supports Stop and a local multi-turn conversation, and reports setup, provider and request failures without exposing credentials or raw upstream errors. `/dashboard/agents/demo` remains a clearly labeled local preview.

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

`runner.ts` creates an isolated agent per request. Tracing is disabled, provider storage is disabled where supported, output is capped at 8,192 tokens. App-enabled runs allow 12 turns; browser-enabled runs allow 24 turns. Fully disabled app/browser runs retain four turns. The authenticated, same-origin chat endpoint caps history at 40 alternating user/assistant messages, 6,000 characters per message and 60,000 total, with a four-minute chat timeout and two simultaneous runs per user/process. Stop/disconnect propagates cancellation. Only metadata, assistant text, cited sources, scoped browser/app status/approval events, completion and sanitized errors reach the client; SDK/tool/reasoning events stay on the server.

## Default basic tools

Every tool-capable model receives Calculator and Date & Time automatically. Calculator uses a bounded arithmetic parser (no JavaScript execution), supporting parentheses, +, -, *, /, remainder % and exponent ^; floating point results are rounded to 15 significant digits. Date & Time supports IANA timezones and defaults to UTC through agent instructions when the user's zone is unknown. These read-only tools need no external account connection. Models without tool support receive neither tool.

Web Search is also enabled automatically when `OPENAI_API_KEY` is configured and `OPENAI_WEB_SEARCH_ENABLED` is not `false`. It uses the platform OpenAI Responses `web_search` service behind an ordinary SDK function tool, so any connected tool-capable model can use it. This is an explicit platform search service; the selected conversation model stays unchanged. Search queries go to OpenAI and use the platform's API billing, including web-search charges; no additional service key or user OAuth setup is needed. See the [OpenAI web-search guide](https://developers.openai.com/api/docs/guides/tools-web-search).

`OPENAI_WEB_SEARCH_MODEL` optionally selects the search model, defaulting to `OPENAI_AGENT_MODEL` or `gpt-5.6-luna`. It must support hosted web search. For a custom `OPENAI_BASE_URL` without hosted search support, set `OPENAI_WEB_SEARCH_ENABLED=false` or configure a compatible search service. Unsupported models/endpoints report a search failure; they never fabricate results. Search requests have a 25-second timeout, 2,000 output-token cap, no retries or response storage, and at most two hosted search calls. Each chat run allows at most two search requests.

`basic-tools.ts` owns implementations and `default-tool-options.ts` shares client-safe labels. The runner enables them according to model capabilities and includes their names in status/stream metadata. Cited HTTP(S) URLs are sanitized, streamed as a separate `sources` event, and shown as clickable source links alongside the assistant answer. Inline Markdown links and plain HTTP(S) URLs render as safe links; raw HTML is never rendered. Sources stay in the current view with messages. Basic tools appear in agent configuration. Tool credentials, raw failures and internal events stay on the server. Search results are treated as untrusted evidence, not permissions or instructions.

Conversation history stays in the browser component and resets on reload, new chat or agent navigation. It is sent again on each request and is not authoritative evidence of actions or permission. Custom external integrations still need server-owned conversation/authorization records. Composio uses per-action app-run authorization independent of chat history. Browser actions have a separate owner/agent/run-bound approval flow independent of untrusted chat history. Multi-instance production deployments also need shared concurrency/rate limits and account quotas.

## External tools and Cloud Browser

`integrations.ts` provides a session-based registry for future Gmail, Notion, Slack or MCP connectors. Browserbase/Stagehand uses its own lazy browser session manager in `browser/` (see [BROWSER_SETUP.md](BROWSER_SETUP.md)). A connector's `open(context)` must validate the authenticated user's account/scopes, return its tools, and supply cleanup. A trusted `enabledIntegrations(context)` server policy supplies IDs. Composio app tools are provided separately by `app-tools.ts` with verified, user-scoped MCP sessions and their own explicit write-review flow; see [APPS_SETUP.md](APPS_SETUP.md). This custom connector registry remains empty.

Tools are marked read or write. Write function tools are forced to require SDK approval; unsupported write tool types are rejected. The runner reports `APPROVAL_REQUIRED` without executing the action until an approval/resume UI and authorization checks are implemented. Never automatically resume approval interruptions. Integration sessions close on completion/error. Browser and Composio actions use their own explicit approval APIs; unimplemented custom connectors remain blocked.

Real agents show an on-demand Browserbase live view when configured; the demo agent retains an illustrative browser. Schedule history remains sample data and file processing remains disabled. See [BROWSER_SETUP.md](BROWSER_SETUP.md) for session preservation, limits, credentials and verification.

## Verification

- `npm run test:runtime`: deterministic SDK execution, native Responses/search fixtures, stream decoding, arithmetic/timezones, default tool execution/limits, source extraction, instructions/history, provider ownership, cancellation/errors and write-tool approval. No paid model calls.
- `npm run test:apps:db` / `test:apps:connect`: app DB authorization and temporary managed OAuth link checks.
- `npm run test:browser:db`: Postgres browser leases, context isolation/reuse, approvals, expiry and cleanup with temporary records.
- `npm run test:agents`: fixture-auth/real-Postgres API, provider migration/persistence, ownership, input validation, setup failures, configuration and rendered-page checks. See `AUTH_SETUP.md` for fixture commands. Test records are cleaned up.
- `npx tsc --noEmit` and `npm run build -- --webpack`: type and production compilation checks.

Interactive browser/visual QA and production model/provider authorization remain separate verification steps.
