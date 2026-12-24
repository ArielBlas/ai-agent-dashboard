# Confirmed agent scheduling

CloudHike Jobs is the scheduler for regular agent tasks and widget refreshes. Apply `npm run db:migrate:runtime` (through migration 0009). Jobs credentials are already configured in ignored `.env.local`. Set server-side `APP_URL` to the public HTTPS origin of the deployed app; Jobs cannot call localhost. `NEXT_PUBLIC_APP_URL` is a fallback. Missing configuration produces a visible Setup needed state; saving a draft/confirmation never falsely reports successful provisioning.

## User flow

- `suggest_schedule` creates one owner/agent/chat-run-scoped draft and streams a saved generative card. The model cannot activate a draft. `list_scheduled_tasks` gives the model owner-scoped task/history context.
- The card shows an editable form: task name, instructions, start date, local time(s), timezone, frequency, weekly days, optional associated widget, and browser permission. Clicking **Confirm schedule** is the activation boundary. The same form edits an existing schedule.
- The selected real agent's sidebar has **Scheduling** with **Widget Scheduling**, **Regular Scheduling**, and **History** tabs. Every confirmed task has a pause/resume toggle. Drafts must be confirmed before enabling; completed/past one-time tasks need a new date.
- New widgets suggest two daily updates at **08:00 and 18:00 in the browser's IANA timezone**. The design-selection card includes editable timing and an opt-out. **Confirm schedule & add widget** saves both choices; clients that omit schedule confirmation save a draft rather than silently activating it. The calendar button on widgets opens their schedule. Existing approved widget cadences are preserved by migration.
- History stores execution status, start/end, answer, sources/app cards, token usage where available, errors, and associated widget updates. Results open separately from schedule settings. Snapshots of chat cards are not treated as authorization; live task state is rechecked.

## Dates and frequencies

Once, hourly, twice-daily, daily, weekly (selected weekdays), and monthly are supported. Calendar/date inputs and stored timing are interpreted in the selected timezone. `lib/scheduling/time.ts` round-trips local times using Intl, rejects invalid dates and spring-forward gaps at confirmation, uses the first occurrence of a repeated fall-back local time, and skips missing recurring occurrences. Per-occurrence deduplication prevents a repeated local clock time from executing twice. One-time confirmations require at least one minute of lead time. Future recurring start dates are enforced by the worker.

CloudHike cron schedules are grouped by minute, so 08:00/18:00 uses `0 8,18 * * *`. Different minute values use separate provider schedules. Weekly/monthly constraints remain explicit. One-time tasks use a date-constrained cron plus an application year/time window and durable once-only claim; this also supports dates beyond Jobs' seven-day delayed-run limit. One-time provider schedules are removed after completion/failure. Recurring schedules follow the provider's timezone/DST behavior and once-a-minute dispatch granularity.

## Execution and synchronization

`POST /api/schedules/execute` verifies the timestamped CloudHike HMAC signature and run UUID before resolving task ownership. The request contains only the task UUID and confirmed revision. Delivery IDs, local occurrence keys, row locks, durable per-task leases and revision checks protect against duplicate/overlapping execution. Old revisions, paused tasks, unconfirmed drafts and deleted widgets do not execute. Provider retries are zero; uncertain tasks are not silently replayed.

Regular tasks run the saved agent through the Agents SDK. The worker saves actual assistant results and sanitized errors. Tasks associated with widgets use `publish_widget_data` and the same validated atomic widget-refresh path. Widget version and task revision/enable checks stop stale results from overwriting edits or a pause. Both dashboard and chat consume the same updated widget record and refresh on events/focus/visible polling.

Browserbase/Stagehand is attached only when permitted and configured, launches lazily, and preserves the account's isolated login context using the existing browser lifecycle. Unattended navigation, extraction and scrolling work normally. Clicks/forms, external app writes, login/MFA/CAPTCHA and other interactive approvals are **not pre-approved by scheduling**. They return Needs review and never bypass the app's existing approval boundaries. `report_task_issue` lets the model explicitly record unavailable capabilities or unverifiable work. Browser cleanup runs on completion, failure and cancellation. Live browser/model credentials remain deployment prerequisites.

Pause and edits immediately invalidate the old revision. The worker checks for changes while running and before committing results. Old workers release only their lease and cannot disable or overwrite the new revision. Schedule synchronization uses its own lease, stable per-revision provider names, reconciliation and stale-delivery guards. Provider failures remain visible and retryable. Regular tasks linked to a removed widget are paused and can be edited to choose another widget or save results only in History.

## Storage and source map

- `agent_scheduled_tasks`: draft/confirmed timing, permissions, owner/agent/widget linkage, enabled state, revision, provider bindings, next run and leases.
- `agent_task_runs`: delivery ID, revision, occurrence key, terminal status and durable result/error.
- `agent_chat_runs.user_timezone`: validated browser timezone used when suggesting schedules.
- `lib/scheduling/{contracts,time,store,jobs,execute}.ts`: shared validation, date conversion, persistence, provider synchronization and execution.
- `lib/agent-runtime/schedule-tools.ts`: suggestion/list tools; browser tools expose unattended review handling without weakening existing approvals.
- `components/scheduling/{schedule-form,scheduling-panel}.tsx`: reusable confirmation and management/history UI.
- `/api/schedules`, `/api/schedules/[taskId]`, `/api/schedules/execute`: scoped list/update and signed worker endpoints.
- `/api/widgets/refresh` accepts migrated revision-1 legacy bindings only; confirmed edits move them to the new signed worker.

## Checks

`npm run test:runtime` includes timezones/DST/calendar rules and unattended Browserbase lifecycle/approval checks. `npm run test:scheduling:db` verifies consent, ownership, revision conflicts, once-only execution, pause/resume, result storage, setup failures and replay handling using disposable records with model calls disabled. `npm run test:widgets:api` (with `node scripts/auth-test-server.mjs` running and other Next dev servers stopped) verifies real Next/SDK/Postgres flows with loopback model/Jobs fixtures, including regular schedules, signed execution, pause/resume during a run, widget updates and failure retention. These fixtures make no paid model/browser calls and remove their temporary accounts/processes. Production recurring delivery still requires a reachable public app URL and configured model/browser/app connections.

Verified: 51 runtime tests including timezone/DST and unattended browser lifecycle tests, real Postgres confirmation/replay/pause/once-only checks, SDK/Next/Jobs fixture execution including pause/resume during a run and widget failure retention. Desktop UI checks covered confirmation forms, per-widget frequency/timezone edits, tab separation, disabled draft toggles, pause and saved-result dialogs. TypeScript and the webpack production build passed. Actual CloudHike delivery to production remains pending the public app origin.
