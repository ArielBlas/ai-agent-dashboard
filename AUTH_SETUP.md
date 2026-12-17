# Authentication setup

Cloudhike project: [ai-agent-dashboard](https://cloudhike.dev/dashboard/projects/ai-agent-dashboard-xhdkrc)

## Local development

1. Store Cloudhike's `DATABASE_URL`, `AUTH_URL`, `AUTH_PUBLISHABLE_KEY`, and `AUTH_SECRET_KEY` in the ignored `.env.local`. The local credentials were provisioned during initial setup. Use `.env.example` for variable names only.
2. Run `npm run db:migrate:dashboards` to create the profile and dashboard tables. These migrations were applied to the initial Cloudhike database. They are safe to repeat and do not change the scaffold's users/posts tables.
3. In Cloudhike Auth → Providers/Sign-in settings, enable Google and GitHub with Shared credentials (or your own OAuth credentials), and save `http://localhost:3000` as an allowed return site.
4. Run `npm run dev` and open `http://localhost:3000/sign-up` or `/sign-in`.

After any successful email or social authentication, users without a dashboard go to `/create-dashboard`; users with a saved dashboard go to `/dashboard`. These guards also apply to `/` and the auth pages. Signed-out visitors go to `/sign-in`. The setup page redirects existing dashboard owners to `/dashboard`.

## Identity and database storage

Cloudhike Auth owns passwords, provider accounts, and sessions. It currently uses managed storage. Application user information is also stored in this project's Postgres `public.user_profiles` table, keyed by Cloudhike's stable user ID. Every successful email signup/login and social callback verifies the Cloudhike session and upserts the name, email, avatar URL, email verification flag, and last sign-in time **before** issuing the application session cookie and redirecting. Separate Cloudhike identities are never merged solely by email. Passwords and session tokens are not copied into this profile table.

The scaffold's existing `users` and `posts` tables remain separate. Avoid `db:push` for this auth setup; use the targeted migration command above. Cloudhike's optional “Store users in project database” setting can move its own auth storage too, but the application profile persistence does not depend on that toggle.

## OAuth flow and cookies

- `/api/auth/social/google` and `/api/auth/social/github` issue a 10-minute HTTP-only nonce cookie, then redirect to Cloudhike.
- Cloudhike returns to `/auth/callback?state=...` with the session token in the URL fragment. The callback clears the fragment and sends the token and nonce to the same-origin server endpoint.
- The server checks the nonce, verifies the token against Cloudhike, saves the profile, and sets the HTTP-only `agent_session` cookie. Mutating endpoints enforce same-origin requests. Cookies use SameSite=Lax and Secure in production.
- Dashboard requests validate the session against Cloudhike; a cookie's presence alone never grants access. Sign-out revokes the upstream session and clears the cookie.
- If email verification is enabled in Cloudhike, signup displays the verification notice and users sign in after verification.

## Production

Add the production HTTPS origin to Cloudhike's allowed sites, deploy with the server-only environment variables, and run the profile migration against that deployment's database. Set `DIRECT_URL` for migrations if Cloudhike supplies a separate direct connection. Auth callback URLs are derived from the app request origin; keep your reverse proxy's public host/protocol configuration accurate.

The workspace MCP key belongs in your shell environment, not app code or committed env files. Codex's home configuration references `CLOUDHIKE_API_KEY`. Restart/reload Codex with that variable available to load the newly configured server.

## Validation

With the app running, `npm run test:auth` creates one temporary email account, checks profile persistence, protected routes, CSRF rejection, callback exchange, email login/logout, and Google/GitHub OAuth start redirects, then deletes that test account and profile. It requires `AUTH_SECRET_KEY` only for cleanup and uses the configured database. It does not complete real Google/GitHub account consent. It expects email verification to be disabled for the disposable email address.

API reference: [Cloudhike Auth docs](https://cloudhike.dev/docs/auth).

## Initial verification (2026-12-03)

TypeScript and `npm run build -- --webpack` passed. The default Turbopack build hit an execution-environment port restriction. Live tests passed email signup, database profile persistence, login, logout, protected routes, CSRF rejection, and nonce-checked callback exchange; temporary test users were removed. Google/GitHub OAuth starts remain blocked by Cloudhike returning HTTP 400, “This site is not allowed to sign users in,” for localhost, despite the reported provider settings update. Check the saved allowed return sites in this exact project's Auth settings before considering social login verified. Browser layout QA and real provider consent have not been performed.

## Dashboard setup

`/create-dashboard` has two steps: name/icon/color, then a template (Blank by default, Creator, Daily, Business, Developer, or Student). Step 2 previews are decorative placeholders. Create calls the same-origin `POST /api/dashboards`, which validates the live auth session and supported choices and persists the record in `public.dashboards`. The owner comes from the verified session. A unique owner constraint prevents retries or concurrent requests from creating duplicates; existing dashboards are returned without overwriting their settings. The dashboard page reads its name, icon, color, and selected template from that user's database record. One initial dashboard per account is supported.

Run `npm run test:dashboards` with the app running for database-backed integration checks. The test creates and removes its own temporary accounts, profiles, and dashboards. It checks onboarding/returning-user guards, input validation, ownership, concurrent retries, defaults, selected template persistence, and email/social-callback redirect targets.

When Cloudhike requires email verification, do not disable it for testing. A loopback auth fixture can exercise the application against the real database without creating Cloudhike users. In separate terminals:

```sh
node scripts/auth-test-server.mjs
AUTH_URL=http://127.0.0.1:4100/auth AUTH_PUBLISHABLE_KEY=dashboard-test-key AUTH_SECRET_KEY=dashboard-test-secret npm run dev
AUTH_URL=http://127.0.0.1:4100/auth AUTH_SECRET_KEY=dashboard-test-secret npm run test:dashboards
```

Stop any existing dev instance before starting the fixture-backed one; stop both fixture processes after testing. These non-secret test values are process-local overrides; never save them to deployment configuration. The fixture is loopback-only and accepts only disposable test-account names. Fixture-backed tests verify application session handling and real Postgres persistence, not Cloudhike's email delivery or provider consent.

Dashboard verification (2026-12-05): TypeScript and webpack production build passed. `test:dashboards` passed against real Cloudhike Postgres using the loopback auth fixture: fresh/returning email and callback routing, name/icon/color/template persistence, Blank default, validation/CSRF checks, owner isolation, concurrent submission handling, non-overwriting retries, and owner-specific dashboard rendering. Temporary fixture users, profiles, and dashboards were removed. Cloudhike-required email verification was preserved; real provider consent and interactive browser layout testing were not performed.

## Saved AI agents

Run `npm run db:migrate:runtime` on a new deployment to apply all profile, dashboard, agent and provider migrations. The initial Cloudhike database already has them. Agents are stored in `public.ai_agents`, owned by the authenticated user, and removed automatically if their profile is deleted. `GET /api/agents` lists only the current user's agents. `POST /api/agents` enforces same-origin requests, requires a dashboard, validates all fields, derives the connection type from the selected provider, and prevents duplicate creation using an owner-scoped request UUID.

The Create AI Agent dialog saves name (1–60 characters), SVG avatar key, palette color, provider preference, and optional instructions (up to 4,000 characters). The sidebar appends the saved response immediately and reloads the records on subsequent page visits. Cancelling before submission writes nothing. A failed save keeps the draft and its request UUID for a safe retry. Additional dashboard creation in the picker remains a UI preview.

Built-in OpenAI uses the Agents SDK when the administrator sets `OPENAI_API_KEY`. Claude, Codex, ChatGPT, Cursor, Kimi, Gemini and custom choices remain preferences until an authorized account connection is implemented. See [AGENT_RUNTIME.md](AGENT_RUNTIME.md) for setup, provider adapters, boundaries and future tools/browser integration.

With fixture auth and the local app running as documented above, run:

```sh
AUTH_URL=http://127.0.0.1:4100/auth AUTH_SECRET_KEY=dashboard-test-secret npm run test:agents
```

The test creates temporary accounts, dashboards and agents, checks auth/validation/CSRF, all provider choices, saved metadata, ownership isolation, duplicate submissions, and sidebar persistence after reload, then cleans up its records.

Agent verification (2026-12-09): TypeScript, production webpack build and `test:agents` passed with fixture authentication and the real project database. Temporary accounts, dashboards, profiles and agents were removed. Tests verified all saved fields/provider preferences, auth/CSRF/validation, owner isolation, duplicate concurrent requests, and persisted sidebar avatars after page reload. Immediate insertion is handled by client state from the successful save response; interactive browser/visual QA was unavailable.

## Agent chat UI

Selecting an agent opens `/dashboard/agents/<id>`. The server validates the session and resolves the agent only from the current user's records; another user's or an unknown ID returns 404. The existing dashboard requirement still applies. `/dashboard/agents/demo` provides an authenticated sample-agent view without writing a new agent to the database.

Saved agents stream real text replies through the owner-guarded Agents SDK endpoint when a model is configured; setup failures are explicit. Conversations stay in the current browser view and are not persisted. Enter sends, Shift+Enter adds a line break, and Stop cancels the run. Only the demo URL uses local canned replies/attachment previews/browser controls. Cloud Browser uses a lazy, private Browserbase session when configured; the schedule panel remains sample data. See [BROWSER_SETUP.md](BROWSER_SETUP.md) for credentials, manual login and action approvals. On smaller screens, agent details open in a drawer; browser expansion and sample history rows open detail dialogs. See [AGENT_RUNTIME.md](AGENT_RUNTIME.md) for current execution and verification details.

Chat verification (2026-12-11): TypeScript and the webpack production build passed. The agent integration suite passed with fixture auth and real Postgres, including own-agent chat rendering, cross-user/unknown-ID 404s, signed-out/setup redirects, saved instructions, demo fallback content, composer controls and configuration/browser/history panel markup. Its temporary records were cleaned up. Interactive browser and visual QA remain unverified.

## Editing agent configuration

The chat's Agent configuration panel supports inline editing of avatar, name, and optional instructions. Edit, the avatar/name area, or the instructions pencil opens the form. Save writes all three fields through `PATCH /api/agents/<id>`; Cancel discards the draft. The server validates the fields and session, enforces same-origin requests, scopes updates by both ID and owner, and returns 404 for another user's record. Only name, avatar and instructions are accepted; provider, color, identity and ownership cannot be changed through this endpoint. Instructions can be cleared, in which case the chat shows labeled sample text while the database retains the empty value.

A successful response updates sidebar, chat header, and configuration together without refreshing or resetting the current conversation. Errors keep the draft for retry. The sample `/dashboard/agents/demo` editor updates only local demo state. Horizontal dividers separate identity, instructions, Cloud Browser, and schedule history. No migration is needed.

Configuration verification (2026-12-12): TypeScript and the webpack production build passed. `test:agents` passed with fixture auth and real Postgres, checking persisted name/avatar/instructions, clearing instructions, invalid inputs, immutable fields, auth/CSRF/owner guards, and updated chat/sidebar/divider markup after reload. Temporary test records were removed. Browser interaction/visual QA remains unverified.
