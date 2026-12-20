# Browserbase cloud browser

Saved, tool-capable agents can use Browserbase with Stagehand v4 to navigate public pages, extract content/links, crawl a bounded set of pages, discover controls, fill forms, click, select, press keys and scroll. Basic tools remain preferred for simple questions. Browser creation is lazy: attaching tools or opening chat does not create a paid session.

## Credentials

The required variable names have been added to ignored `.env.local` and `.env.example`. Actual Browserbase/OpenAI credentials were unavailable and were not invented or copied from another service. Set these values, then restart the app:

```dotenv
BROWSERBASE_API_KEY=your-browserbase-key
BROWSERBASE_PROJECT_ID=your-browserbase-project-id
OPENAI_API_KEY=your-openai-key
BROWSERBASE_ENABLED=true
```

Get the Browserbase values from your [Browserbase dashboard](https://www.browserbase.com/overview). Keep all credentials server-only. `OPENAI_API_KEY` powers the platform conversation model; another configured conversation provider can also call browser tools through the same SDK interface.

`STAGEHAND_MODEL` optionally chooses a provider-prefixed browser model, default `openai/gpt-5.6-luna`. `STAGEHAND_MODEL_API_KEY` overrides the browser model credential; otherwise Stagehand uses `OPENAI_API_KEY`. With neither model key, Stagehand uses Browserbase Model Gateway instead. Match an override key to the selected provider. Browserbase and model calls use the respective account's billing. Set `BROWSERBASE_ENABLED=false` to disable browser tools without changing basic chat/search tools.

Run `npm run db:migrate:runtime` on new deployments. Migration `0005_browser_profiles.sql` creates `browser_profiles` and `browser_approvals`; it has been applied to the current project. Existing records are preserved.

## Agent and interface

The runtime attaches `browser_navigate`, `browser_read`, `browser_observe`, `browser_act`, `browser_scroll`, `browser_wait_for_user` and `browser_close` only when configured and the model supports tools. The composer Browser option expresses a preference for that prompt; the agent can also choose the browser automatically when existing tools cannot complete the task.

The first browser call acquires a database lease, creates/reuses the user's context, and launches a cloud browser. `browser_read` uses Stagehand extraction; `browser_observe` returns a small set of server-held action IDs. `browser_act` accepts an observed ID, binds it to the current page URL and waits for explicit approval in chat. Unknown/stale IDs are rejected. Clicking, filling, selecting and key actions all require approval; reads, navigation and scrolling do not. Navigation is instructed to be read-only and must not be used to bypass approval for state-changing GET endpoints.

Approvals are stored against authenticated owner, agent and active lease, expire after two minutes, and accept one decision. The API enforces same-origin requests and owner/agent/lease checks. Action execution stays in the original run, uses the exact observed selector/method/arguments, and checks the page URL again after approval. Stagehand self-healing is disabled to prevent an approved action from being replanned into a different operation. Denials are returned to the model; it must not work around them. Submissions with ambiguous outcomes must not be retried automatically.

The preview card remains visible while inactive and shows “Computer sleeping...”; its larger view can also be opened while sleeping. Server events update the Cloud Browser panel with the provider's scoped Live View URL, current page and status. The larger view supports direct human login/MFA/CAPTCHA; the agent uses `browser_wait_for_user` and resumes only after Continue. Enter credentials directly in Live View, never in chat. API keys, CDP/WebSocket URLs, context IDs and cookies are not sent to the model or browser client. Live View itself is an authenticated-owner-only capability streamed to the current chat, not stored in message history or logs. Do not share its URL.

## Login persistence and lifecycle

`browser_profiles` maps each authenticated user to one Browserbase context in the configured Browserbase project. All agents of that user share that context. A database lease serializes context use across requests/processes, preventing concurrent sessions from overwriting login data; another user's context can never be selected through client input. Changing the configured Browserbase project requires an administrator to reset that user's mapping before reuse.

Sessions use `browserSettings.context.persist=true`, `keepAlive=false` and a five-minute provider timeout (`api_timeout` in the installed SDK). Contexts preserve cookies/localStorage/IndexedDB and other profile data. Because native Contexts do not preserve sessionStorage, fixed browser-side scripts back it up per origin into the encrypted context and restore it before future page loads without replacing an already fresh login. Storage-denied/quota cases are best effort; websites can still expire/revoke login or require MFA. See [Browserbase Contexts](https://docs.browserbase.com/platform/browser/core-features/contexts).

The run always releases resources on success, failure, cancellation and turn exhaustion. It requests session release, checks terminal provider status and waits five seconds before allowing context reuse. An unconfirmed close retains the lease for up to eight minutes, beyond the browser timeout; this avoids reusing a context that may still be saving. The provider timeout remains a backstop if the application process crashes. Contexts remain after browser sessions stop; the app never closes or resets the user's normal local browser.

Browser commands are serialized. Runs allow 24 model turns, 32 browser operations and four minutes total; individual page/Stagehand actions have 25–30 second limits. The route allows 300 seconds to leave time for cleanup. With browser integration disabled, app-enabled runs allow 12 model turns; fully disabled app/browser runs retain four turns. The chat route has a four-minute request budget. The host must support this execution duration; configure a worker before deploying to a host with a shorter limit. Task limits return an explicit continuation message rather than silently dropping results.

CloudHike Jobs was reviewed but is not needed for the bounded foreground flow and was not provisioned. It dispatches to a public worker URL and does not extend that worker's hosting timeout. Background workflows need a deployed worker, durable run/results storage, signed job requests and idempotent claiming (`retries: 0` for browser side effects). Localhost cannot receive those calls. Keep human approval/login tasks in the foreground rather than leaving a billed browser idle indefinitely.

## Boundaries and verification

The agent has no arbitrary JavaScript, filesystem, cookie or browser-storage tool. URL checks reject credentials, non-HTTP(S), local/private/metadata addresses, unsafe ports and private DNS resolutions, then verify the resulting page URL before extraction/actions. These are application URL guards, not a network firewall for every subresource/redirect; production egress restrictions belong at the browser infrastructure boundary. Page content remains untrusted data throughout.

- `npm run test:runtime`: SDK tool execution, lazy startup, context reuse/isolation, approval/denial, stale actions, cancellation, step limits, URL policy and sessionStorage backup; no paid browser/model calls.
- `npm run test:browser:db`: real Postgres atomic leases, owner isolation, approval replay/expiry, context reuse and cleanup with temporary records.
- `npm run test:agents`: authenticated API/CSRF/ownership and browser approval endpoint checks using the auth fixture described in `AUTH_SETUP.md`.
- `npx tsc --noEmit` and `npm run build -- --webpack`: compile the app and external Stagehand runtime assets.

Live Browserbase execution, interactive Live View login and cross-session authentication still need verification with actual credentials. The implementation uses the installed Stagehand 4.5 / Browserbase SDK 2.31 signatures; consult the [Browserbase SDK overview](https://docs.browserbase.com/reference/sdk/overview) and [Stagehand v4 browser guide](https://docs.stagehand.dev/v4/configuration/browser).
