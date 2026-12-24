# Agent widgets

Widgets use the existing Agents SDK and owner-scoped PostgreSQL database. Apply migration 0008 with `npm run db:migrate:runtime` when deploying against a new database. It adds `widget_proposals`, `widgets`, and `widget_refresh_runs`.

## Chat and design flow

The SDK receives `list_widgets`, `inspect_widget`, `suggest_widget`, `inspect_widget_suggestion`, and `design_widget` for authenticated chat runs. The agent suggests a widget only when the actual information benefits from a persistent overview. It supplies validated chart, metric, list or summary data. A suggestion is saved against its chat run and appears as a generative review card.

Widget references travel as owner-checked structured chat context; user prompts remain readable and do not expose tool names or internal UUID instructions.

The user clicks **Yes, show designs** to approve that particular suggestion. This database transition is required before `design_widget` may save two distinct design options. Chat automatically continues the design request, or offers a retry if the model fails. An existing draft is retained until the user sends/clears it. The user selects an option and clicks Add widget. No widget or schedule exists before this selection. Double clicks/replays return the same record. Cancel dismisses a pending suggestion.

Designs are model-selected names, palette and layout styles using professional, maintained renderers; generated JavaScript, HTML, CSS and remote assets are never executed. Blue, violet, teal, orange, rose and slate palettes support editorial, spotlight, soft and outline layouts. All widgets save three layout variants with different content density and chart heights. New widgets default to Medium; Small/Medium/Large controls persist changes. The same database record is rendered on its dashboard and in a compact horizontal strip above its agent chat; card widths and content density follow the saved size without crowding the conversation.

**Edit with agent** opens/focuses chat with the widget ID and lets the user describe changes. The model inspects the current widget and proposes edits through the same approval/design-selection flow. Edits retain the selected size. Version checks reject outdated edits and prevent older scheduled refreshes from overwriting a newer edit. Delete removes the widget from both views, stops its schedule, and tombstones the record so old chat cards/delayed jobs cannot recreate it.

Chat history stores proposal cards. Cards revalidate current proposal status rather than trusting historical snapshots as consent. All user API mutations require a verified session, same-origin request and owner-scoped lookup. SDK tools additionally scope to the current agent. Only the model tool can generate choices; the HTTP API does not accept client-supplied designs/data.

## Automatic updates

Cloudhike Jobs is provisioned for project `ai-agent-dashboard-xhdkrc`. `JOBS_API_URL` and `JOBS_API_KEY` are saved in ignored `.env.local`; copy these names to deployment secrets. Keep keys server-only. Set **APP_URL** to the public HTTPS app origin. `NEXT_PUBLIC_APP_URL` is a fallback, but localhost cannot receive Cloudhike requests. Without a public origin, widgets still save and show an explicit automatic-update setup error with a Retry action.

Widget timing is now managed by the unified confirmed scheduling flow in [SCHEDULING_SETUP.md](SCHEDULING_SETUP.md). New widgets suggest 08:00 and 18:00 in the user's timezone; the design card includes editable timing and an explicit Confirm action. Existing approved cadences are migrated without changing user preferences. Widget Scheduling, Regular Scheduling and History tabs separate settings from results, with pause/resume and later frequency edits. Per-revision CloudHike schedules replace the previous fixed cadence helper.
New Jobs POST to `/api/schedules/execute`; `/api/widgets/refresh` handles migrated legacy bindings only. The endpoint verifies Cloudhike's timestamped HMAC signature and run ID, then resolves the owner from the stored widget. Per-widget leases and unique delivery IDs prevent simultaneous/repeated model execution. Deleting a widget makes late deliveries skip it. Provider retries are disabled; an uncertain run is not silently re-executed. Database lease expiry permits future deliveries after a crash; earlier run status becomes interrupted.

A refresh runs the saved agent with Web Search/basic tools and verified Composio connections, plus `publish_widget_data`. Browserbase navigation/read/scroll is available when allowed and configured; interactive browser steps and write/unknown app actions require review and cannot run unattended. Missing connections or model failures keep the last successful data. The model must return structured, validated data before an atomic update; widget title, description, icon, type, design and schedule are preserved. A version check discards results if an edit/deletion raced the refresh. Manual Refresh now uses the same worker, with authenticated owner checks. Refresh history/status/timestamps are stored without SDK reasoning, credentials or raw provider errors.

Dashboard and chat poll every ten seconds while visible and refresh on focus, visibility changes and local widget mutations. They always show the saved-data timestamp and distinguish snapshots, updating, update failures and schedule setup failures. This is eventual synchronization; provider outages/limits can delay updates. The last successful dataset remains visible. The agent configuration sidebar shows actual widget schedules and the recent durable task runs; sample history is reserved for the demo agent. Cloudhike's own schedule timing/limits apply.

## Validation

- `npm run test:runtime`: SDK, structured widget contracts, signature checks and read-only action isolation.
- `npm run test:widgets:db`: real Postgres approval gates, ownership, idempotency, all sizes, concurrent/stale edits and tombstones. Removes temporary records.
- `node scripts/auth-test-server.mjs`, then `npm run test:widgets:api` with other Next dev servers stopped: local OpenAI/Jobs fixtures, real SDK/Next/Postgres, persisted cards, selection, schedules, signed refresh replay, edits and deletion. Owns ports 3002/4200/4201 and cleans up. No paid model or production job calls.
- `npx tsc --noEmit` and `npm run build -- --webpack`: static and production checks.

The platform OpenAI key remains a deployment prerequisite for live generation/refreshes. User subscription choices do not supply model credentials. Actual provider consent, production recurring delivery and private-data refreshes need separate verification once a public app origin and model/connections are configured.

Verified: 51 runtime tests, widget DB smoke, full widget API/SDK fixture (including refresh failure retention/replay), TypeScript and webpack build. Desktop browser checks covered design approval/selection, immediate pinning, horizontal scrolling, resize persistence, edit prompts, terminal-card restoration and console errors. Real Cloudhike Jobs list/create/update/delete passed using a temporary paused schedule that was removed; no production recurring run was triggered.
