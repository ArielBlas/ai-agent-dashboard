# Agent runtime

Saved agents use the OpenAI Agents SDK on the server. Their database instructions are combined with the application policy on every request. The chat streams assistant text, supports Stop and a local multi-turn conversation, and reports setup, provider and request failures without exposing credentials or raw upstream errors. `/dashboard/agents/demo` remains a clearly labeled local preview.

## Configure the default model

Add `OPENAI_API_KEY` to the deployment secrets or ignored `.env.local`, then restart the server. Never use a `NEXT_PUBLIC_` variable for credentials. `.env.example` lists the supported settings:

- `OPENAI_AGENT_MODEL`: defaults to `gpt-5.6-luna` through the Responses API. Choose a model available to the configured account.
- `OPENAI_AGENT_REASONING`: medium reasoning by default; set `off` when the selected model does not support reasoning settings.
- `OPENAI_BASE_URL`: optional administrator-controlled Responses-compatible endpoint. HTTPS required except loopback HTTP for testing.

Apply `npm run db:migrate:runtime` for all four migrations, including Gemini/custom provider choices. The migration preserves existing records. Select **Built-in agent · OpenAI** when creating an agent. Without a key, the app shows a setup message and does not send a model request. No production model credential was available during implementation; paid live-model execution has not been verified.

## Model connections

`lib/agent-runtime/providers.ts` resolves the model independently of the SDK runner. It supports native OpenAI Responses, Anthropic and Gemini through the SDK's AI SDK extension, OpenAI-compatible Chat Completions endpoints, and a custom SDK `Model` implementation. Capabilities explicitly declare tool/reasoning support; compatibility depends on the chosen model and transport.

To connect a user account, implement `ModelConnectionStore.resolve(userId, provider)` against an encrypted credential vault or an officially supported delegated authorization flow, and inject that store into `prepareAgentRun`. It must return a verified connection owned by that user with a model ID and capability flags. The runner rejects foreign-owner/provider mismatches. Never take credentials, model endpoints, authorization scopes or integration IDs from prompt text. The default store returns no connection; non-platform selections show **Setup required** and cannot silently use platform credentials.

Claude, Codex, ChatGPT, Cursor, Kimi and Gemini choices currently save a preference. Account connection controls, OAuth callbacks, credential storage and subscription-specific adapters remain to be implemented. A subscription selection alone grants no API access. Use only a provider-supported API or delegated account connection; availability and billing depend on that provider. See the [SDK model guide](https://openai.github.io/openai-agents-js/guides/models/), [AI SDK adapters](https://openai.github.io/openai-agents-js/extensions/ai-sdk/) and [ChatGPT subscription/API explanation](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus).

## Instructions and execution

`instructions.ts` asks the agent to think privately, check assumptions, explain conclusions clearly, respect the user's language, and admit uncertainty. Saved preferences are subordinate to application authorization and actual capabilities. No hidden chain-of-thought is returned to the UI. Reasoning effort is configured only for models declaring support.

`runner.ts` creates an isolated agent per request. Tracing is disabled, provider storage is disabled where supported, output is capped at 8,192 tokens and runs at four turns. The authenticated, same-origin chat endpoint caps history at 40 alternating user/assistant messages, 6,000 characters per message and 60,000 total, with a 90-second timeout and two simultaneous runs per user/process. Stop/disconnect propagates cancellation. Only metadata, assistant text, completion and sanitized errors reach the client; SDK/tool/reasoning events stay on the server.

Conversation history stays in the browser component and resets on reload, new chat or agent navigation. It is sent again on each request and is not authoritative evidence of actions or permission. Add server-owned conversation storage and authorization/audit records before enabling integrations with external side effects. Multi-instance production deployments also need shared concurrency/rate limits and account quotas.

## External tools and Cloud Browser

`integrations.ts` provides a session-based registry for future Gmail, Notion, Slack, MCP or Cloud Browser connectors. A connector's `open(context)` must validate the authenticated user's account/scopes, return its tools, and supply cleanup. A trusted `enabledIntegrations(context)` server policy supplies IDs. No connector is registered or enabled by default.

Tools are marked read or write. Write function tools are forced to require SDK approval; unsupported write tool types are rejected. The runner reports `APPROVAL_REQUIRED` without executing the action until an approval/resume UI and authorization checks are implemented. Never automatically resume approval interruptions. Integration sessions close on completion/error. Future browser sessions should be owned by the user/run, isolate credentials and close resources through the same lifecycle.

The browser preview and schedule history remain labeled samples. File processing and browser composer controls are disabled for real agents; their demo equivalents are local previews only.

## Verification

- `npm run test:runtime`: deterministic SDK execution, native Responses transport fixture, stream decoding, instructions/history, provider ownership, configuration, cancellation/errors and write-tool approval. No paid model calls.
- `npm run test:agents`: fixture-auth/real-Postgres API, provider migration/persistence, ownership, input validation, setup failures, configuration and rendered-page checks. See `AUTH_SETUP.md` for fixture commands. Test records are cleaned up.
- `npx tsc --noEmit` and `npm run build -- --webpack`: type and production compilation checks.

Interactive browser/visual QA and production model/provider authorization remain separate verification steps.
