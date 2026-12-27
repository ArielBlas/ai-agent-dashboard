# External apps with Composio

`/dashboard/apps` lists 20 curated integrations: Gmail, Slack, Notion, Google Drive, Google Calendar, Google Sheets, Google Docs, GitHub, Microsoft Teams, Outlook, Dropbox, Linear, Asana, Trello, ClickUp, Airtable, HubSpot, Salesforce, Calendly and Zoom. Their toolkit IDs and managed OAuth availability were checked against the project's live Composio catalog. This is an initial app selection, not a claim of a provider popularity ranking.

## Configuration

- Use Node **22.22.3 or newer**, as required by Composio SDK 0.36; `.nvmrc` selects that minimum patch. The current machine's 22.22.2 passed compilation/tests but is below the SDK's declared supported minimum.
- Keep `COMPOSIO_API_KEY` in ignored `.env.local` or deployment secrets. The current project already has this key; its value was not printed or replaced. No key, OAuth token or MCP header belongs in a `NEXT_PUBLIC_` variable.
- `COMPOSIO_ENABLED=false` disables connection service access. The catalog remains visible with an administrator setup state.
- `OPENAI_API_KEY` is still required for the default conversation model. App sign-in/status works independently; a configured alternate conversation model can also call the ordinary SDK app tools.
- Run `npm run db:migrate:runtime` for all six migrations. `0006_app_connections.sql` has been applied to the current project.

Composio manages OAuth consent, token exchange and refresh. The provider's scopes, administrator policies and account permissions determine what an app can do. Managed apps are used by default; configure custom OAuth apps/scopes in Composio if required for production branding or provider approval. Sessions need the project key's session management and MCP tool execution permissions. See [Composio connection selection](https://docs.composio.dev/docs/sessions/connections) and [MCP sessions](https://docs.composio.dev/docs/sessions-via-mcp).

## Connecting an app

The Apps page supports search, category/status filters, details, connection verification and disconnect. Status is read from Composio for the authenticated user's private accounts, not trusted from a cookie, callback query or local cache. Provider outages show a verification error instead of falsely claiming the user is disconnected. The app chooses the first active private account for each toolkit; a multi-account picker is not implemented.

Clicking Connect opens a separate Composio sign-in window so chat stays available. Server-generated links use the app request origin and `/apps/callback`. A random 256-bit state is stored only as a SHA-256 hash with owner, app, pending account, session and a 15-minute expiry. The callback clears its query string before verification and checks the signed-in owner, state and exact account against a fresh remote ACTIVE status. Query parameters never grant access. OAuth tokens remain with Composio; the local DB stores account IDs and verification timestamps only.

The parent polls its own authenticated status endpoint while sign-in is open and verifies remotely before continuing. A same-origin completion message, when an opener exists, merely triggers the same verification; it never directly sets a connected flag. The sign-in window normally has no opener. Closing the window after consent does not lose the connection. Blocked pop-ups, denied/pending authorization, expired state, missing project setup and provider errors have retryable UI states.

Disconnect only removes this user's Composio connections for that app, clears the local mapping, and refreshes status. It does not delete email, documents, tasks or other provider data. Another user cannot select those account IDs through client input.

## Agent flow and generative UI

Every tool-capable agent receives three small local SDK tools rather than thousands of provider definitions:

1. `request_app_connection` checks an app and emits a typed Connect/Checking/Verified card. If missing, the model stops to let the user sign in.
2. After server verification, chat resumes the original unfinished request once, then the agent verifies again. A new chat or Stop cancels the old automatic continuation; an existing draft is preserved until the user clears it. Resuming does not pre-approve a write or repeat already completed actions.
3. `find_app_tools` discovers up to six relevant tools and their current schemas from the selected app's catalog.
4. `execute_app_tool` validates JSON arguments with that schema, rechecks the account, reviews writes/unknown actions, and executes the discovered tool through Composio MCP.

Typed `app_card` stream events render connection prompts, progress, tables, labeled fields, detail sections and failures next to the assistant's answer. React text rendering escapes provider content; the model cannot generate executable UI or arbitrary HTML. Provider responses are untrusted evidence, sensitive credential-shaped fields are removed, and long responses are shortened. The model is instructed to identify partial results and narrow/page queries rather than imply it read an entire account.

User-requested sending and publishing are supported through discovered Composio send/post tools. The agent distinguishes draft-only requests from send/publish requests, resolves the exact destination/content, presents the existing approval card, and reports completion only after a confirmed provider result. Uncertain submissions are never automatically resent. `app_approval` events show the tool name and exact arguments before writes. Read-only classification uses trusted Composio metadata; unknown operations require approval. Pending approvals are bound to an authenticated owner, agent and expiring app run, accept one decision, and are removed when the run ends. Denial does not execute the action. Client IDs cannot substitute an account or approve someone else's run. Cancelled/uncertain writes are not automatically retried; identical write arguments are deduplicated within a run.

App runs allow 12 SDK turns and 16 app-tool operations, within the chat's four-minute budget. Browser-enabled runs retain their 24-turn budget. Approvals expire after two minutes. Structured app cards and results are saved with assistant messages and restored from paginated chat history. Action approvals remain run-scoped; saved cards never authorize execution. The user reviews another approval if they explicitly request a write again in a later run.

## MCP boundary

Execution creates a short-lived `DIRECT_TOOLS` session for `agentspace:<stable auth user ID>`, pins the freshly verified connected account and exposes exactly one discovered app tool. Instant accounts, sandbox/workbench, arbitrary proxy execution and remote connection-management tools are disabled. The MCP URL must have the SDK API's HTTPS origin; headers come from `session.mcp` and are never sent to the client/model or forwarded through redirects. The MCP client verifies the tool exists before calling it, uses timeouts/cancellation, then closes the transport and deletes the session.

Discovery is metadata-only through Composio's SDK; actual app execution uses MCP. Hosted MCP is not handed straight to the model, which would bypass the application's write-review and structured-result handling. Tool slugs must have been discovered for the selected app during that run, schemas are validated locally, and account identity is reverified immediately before the pinned session is created. Provider errors never surface raw exceptions or credentials. File auto-upload/download is disabled.

## Source and verification

- `lib/apps/`: catalog/contracts, provider/MCP boundary, OAuth/status service, DB state/approvals, structured result normalization and HTTP helpers.
- `lib/agent-runtime/app-tools.ts`: model-facing tools, per-run discovery, review and result events.
- `components/apps/`: Apps page, icons, connection hook/callback and generative chat cards.
- `npm run test:runtime`: 37 SDK/browser/app tests, including missing connections, schema checks, write review, cancellation, stale connections, structured results and failed-write deduplication.
- `npm run test:apps:db`: real Postgres ownership, approval replay/expiry, OAuth state binding, cleanup and rejection of cached authorization.
- `npm run test:apps:connect`: creates a temporary Gmail Connect link and removes its pending account/session/profile. It does not complete Google consent or read email.
- `npm run test:agents`: fixture-auth/real-Postgres Apps page/API and agent/approval integration checks; see `AUTH_SETUP.md` for fixture commands.

Live catalog, managed Gmail link generation and a temporary single-tool MCP handshake/listing passed with the configured project key. End-user provider consent, private app reads/writes and live model-driven chat still require a real user connection and a configured model credential. Interactive/visual browser QA remains unverified.
