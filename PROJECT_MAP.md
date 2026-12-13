# Project map

Last verified: 2026-12-12. Read this index first; open only the source needed for the current task.

## Overview

`ai-agent-dashboard` is a Next.js App Router application, with React, strict TypeScript, Tailwind CSS v4, shadcn/Base UI components, Cloudhike managed Auth, and Drizzle ORM for Cloudhike PostgreSQL. Dependencies and scripts are defined in `package.json`; npm uses `package-lock.json`.

## Files and folders

```text
/
├── AGENTS.md                       Agent workflow and token-saving rules
├── agent.md                        Pointer to canonical instructions
├── PROJECT_MAP.md                  This index and project memory
├── AUTH_SETUP.md                   Cloudhike setup, auth flow, deployment and smoke testing
├── app/
│   ├── page.tsx                    Redirect to dashboard or sign-in based on session
│   ├── sign-in/page.tsx            Email/password and Google/GitHub sign-in
│   ├── sign-up/page.tsx            Email/password and Google/GitHub sign-up
│   ├── dashboard/agents/[agentId]/page.tsx  Owner-guarded agent chat route; demo URL supported
│   ├── dashboard/page.tsx          Auth/owner guard; passes minimal user/dashboard props to client shell
│   ├── create-dashboard/page.tsx   Guarded two-step first-dashboard setup
│   ├── auth/callback/page.tsx      Clear OAuth fragment; exchange token for cookie
│   ├── auth/callback/layout.tsx    No-referrer metadata for callback
│   ├── layout.tsx                  Root HTML/body, metadata, global CSS import
│   ├── globals.css                 Tailwind imports, theme tokens, global styles
│   ├── api/agents/[agentId]/route.ts  Owner-guarded PATCH for name/avatar/instructions
│   ├── api/agents/route.ts         Authenticated owner-scoped list/create, validation, retry safety
│   ├── api/dashboards/route.ts     Authenticated, validated, retry-safe dashboard creation
│   └── api/auth/[...better-auth]/route.ts  Cloudhike proxy and dashboard-aware auth redirects
├── components/brand.tsx           Shared agentspace wordmark and icon
├── components/workspace-visual.tsx Decorative auth workspace concept illustration
├── components/agents/
│   ├── agent-avatar.tsx            Eight recolorable SVG characters shared by gallery/sidebar
│   ├── create-agent-dialog.tsx     Persisted agent form, live preview, provider preference, save/error states
│   ├── agent-configuration.tsx     Inline avatar/name/instructions editor, save/cancel, local demo mode
│   └── agent-chat-workspace.tsx    Local demo chat/composer, configuration, browser preview and run history
├── components/dashboards/
│   ├── create-dashboard-form.tsx   Name/icon/color step and template-card step
│   ├── dashboard-icon.tsx          Shared safe icon-name rendering
│   └── dashboard-workspace.tsx     Collapsible sidebar, picker, agents, account/notification UI, empty canvas
├── components/auth/
│   ├── auth-form.tsx               Shared responsive sign-in/sign-up form
│   └── sign-out-button.tsx         Revoke session and return to sign-in
├── components/ui/                  Shared UI components (full filename index below)
├── hooks/
│   ├── use-mobile.ts               Responsive viewport hook
│   └── use-highlighted-code.ts     Client syntax-highlighting hook
├── lib/
│   ├── agent-chat-demo.ts          Clearly labeled sample agent/messages/instructions/schedule data
│   ├── agent-options.ts            Shared avatar/color/provider choices, validation and DTO types
│   ├── agents.ts                   Owner-scoped agent loading and safe DTO serialization
│   ├── auth.ts                     Cloudhike server HTTP client, validated sessions, cookie settings
│   ├── auth-client.ts              Same-origin client auth POST helper
│   ├── dashboard-options.ts        Shared icon/color/template choices and input validation
│   ├── dashboards.ts               Owner-scoped lookup and post-auth destination
│   ├── highlighter.tsx             Shiki language loading and highlighting
│   ├── user-profile.ts             Upsert verified identity before auth redirect
│   └── utils.ts                    clsx + tailwind-merge cn helper
├── db/
│   ├── index.ts                    PostgreSQL client, Drizzle instance, schema exports
│   ├── schema.ts                   Legacy users, profiles, dashboards and ai_agents schema/types
│   ├── migrations/0001_user_profiles.sql  Targeted, repeatable profile table migration
│   ├── migrations/0002_dashboards.sql     Dashboard table, choices, unique owner and cascade FK
│   └── migrations/0003_ai_agents.sql      Agents, owner FK, choice constraints and request-key uniqueness
├── scripts/
│   ├── migrate-profiles.mjs        Apply profile migration using direct DB URL if set
│   ├── auth-smoke.mjs              Temporary account auth integration test and cleanup
│   ├── migrate-agents.mjs          Apply profile/dashboard/agent migrations
│   ├── agent-smoke.mjs             Agent API/DB/ownership/retry/sidebar integration checks
│   ├── migrate-dashboards.mjs      Apply profile + dashboard migrations
│   ├── dashboard-smoke.mjs         Onboarding, persistence, isolation, retry and redirect checks
│   └── auth-test-server.mjs        Loopback-only auth fixture for verified-email test environments
├── package.json                   Dependencies/scripts; package-lock.json is the generated npm lock
├── components.json                shadcn base-nova configuration and aliases
├── drizzle.config.ts              PostgreSQL schema/config; migration output: drizzle/
├── next.config.ts                 Next.js configuration
├── postcss.config.mjs             PostCSS configuration
├── tsconfig.json                  Strict TypeScript; @/* resolves to repository root
├── .gitignore                     Dependencies, build output, local env exclusions
├── .env.example                   Environment template; inspect only when needed
├── .env.local                     Ignored Cloudhike credentials; never print values
└── .env                           Original local environment; never copy secrets
```

Installed/generated directories: `node_modules/`; Next.js may create `.next/` and `next-env.d.ts`. These are not source to scan. `drizzle/` is configured as migration output but was not present at verification.

### UI filename index

All names below are relative to `components/ui/` and have the `.tsx` extension. Read only the component relevant to the task.

```text
accordion alert alert-dialog aspect-ratio attachment avatar badge breadcrumb
bubble button button-group calendar card carousel chart checkbox code-block
collapsible combobox command context-menu dialog direction drawer dropdown-menu
empty field hover-card input input-group input-otp item kbd label marker menubar
message message-scroller native-select navigation-menu pagination popover progress
questionnaire radio-group resizable scroll-area select separator sheet sidebar
skeleton slider spinner switch table tabs textarea toast toggle toggle-group
tooltip trace
```

## Where to work

| Task | Start here |
| --- | --- |
| Home page/dashboard content | `app/page.tsx` |
| Metadata and document shell | `app/layout.tsx` |
| Global theme and styling | `app/globals.css`, then relevant UI component |
| Reusable controls | Specific file in `components/ui/`; `components.json` for generator settings |
| Authentication | `AUTH_SETUP.md`, `lib/auth.ts`, `lib/auth-client.ts`, auth API route |
| Auth screens | `components/auth/auth-form.tsx`, `app/sign-in/`, `app/sign-up/` |
| Profile persistence | `lib/user-profile.ts`, `db/schema.ts`, `db/migrations/0001_user_profiles.sql` |
| Database tables or queries | `db/schema.ts`, `db/index.ts`, `drizzle.config.ts` |
| Code rendering | `lib/highlighter.tsx`, `hooks/use-highlighted-code.ts`, `components/ui/code-block.tsx` |
| Dependencies or commands | `package.json`; inspect lockfile only for dependency-specific work |

## Commands

- `npm run dev`: development server.
- `npm run build`: production build; `npm start`: production server.
- `npm run lint`: currently invokes `next lint`; compatibility with the installed Next.js version has not been verified. No standalone ESLint configuration is currently indexed.
- `npx tsc --noEmit`: TypeScript check using the installed compiler.
- `npm run db:generate`: generate migrations; `npm run db:push`: apply schema directly; `npm run db:studio`: database browser. Run database operations only when needed for the authorized task.
- `npm run db:migrate:profiles` / `npm run db:migrate:dashboards`: apply the profile or profile + dashboard prerequisites.
- `npm run db:migrate:agents`: apply all three migrations; applied to Cloudhike.
- `npm run test:agents`: DB-backed agent integration checks; supports the same auth-fixture overrides as dashboard tests.
- `npm run test:dashboards`: database-backed onboarding tests; see `AUTH_SETUP.md` for local auth-fixture overrides when email verification is required. Cleans up its temporary records.
- `npm run test:auth`: live integration test against localhost and Cloudhike; creates/deletes a temporary account/profile, checks auth, database persistence and provider start redirects. Requires a running app and configured credentials. Does not complete provider consent.

## Current implementation notes

- Cloudhike project: `ac7d9081-7cc1-47d6-8163-d6a25bc63e18`, slug `ai-agent-dashboard-xhdkrc`. Postgres and Auth are provisioned. Configuration lives in ignored `.env.local`; `.env.example` contains names only.
- Cloudhike owns passwords, provider accounts and sessions in managed auth storage. Verified user information is upserted into project Postgres `public.user_profiles` by stable auth ID before setting a cookie/redirecting. Scaffold users/posts remain separate.
- `lib/auth.ts` validates sessions with Cloudhike; dashboard access never relies on cookie presence alone. Session cookies are HTTP-only, SameSite=Lax, and Secure in production. API mutations require same-origin requests.
- Social sign-in starts through the app API; Cloudhike returns a fragment token plus app nonce to `/auth/callback`. The callback clears the URL, then exchanges the verified token for an HTTP-only cookie. Provider enablement and allowed return sites are configured in Cloudhike's dashboard.
- Social OAuth starts currently fail Cloudhike’s localhost return-site allowlist check (HTTP 400). Email auth, database persistence and callback exchange passed live tests; TypeScript and webpack production build passed. See `AUTH_SETUP.md` for the remaining setup and verification limits.
- `DATABASE_URL` is required for app profiles. Drizzle scripts load `.env.local` and prefer `DIRECT_URL` for migrations. The hot-reload-safe database pool has at most five connections.
- First-dashboard onboarding: `/create-dashboard` saves name/icon/color/template to `dashboards` via `POST /api/dashboards`. Blank is default; other templates are placeholders. All login/callback and page guards choose setup or dashboard from an owner-scoped DB lookup. One initial dashboard per owner; concurrent retries return the existing record without updating it.
- Configuration verification (2026-12-12): TypeScript, webpack build and fixture-auth/real-Postgres tests passed for saved/cleared edits, validation, protected fields, cross-owner denial, chat/sidebar reload and section dividers. Browser click-through/visual QA remains unverified.
- Dashboard shell: saved dashboard initializes the picker; additional dashboard previews remain session-only. Agents are persisted per owner in `ai_agents`, loaded on page requests, and appended immediately from the creation API response without refresh. Sidebar collapses to an icon/avatar rail; mobile uses a focus-managed drawer. Dashboard content starts with the widgets empty state; agent links open owner-guarded chat URLs. Chat uses saved config plus labeled local demo replies/browser/schedules, with no message persistence or execution. `/dashboard/agents/demo` previews a sample agent; timers/drafts reset when switching agents.
- Agent creation/editing: name/avatar/color/provider/instructions at creation; PATCH supports owner-scoped name/avatar/instructions updates only. Inline config Save/Cancel retains failed drafts; successful saves update sidebar/header/config via shared client state. Demo-agent edits remain local. Explicit dividers separate configuration identity, instructions, browser and history. eight native SVG avatars recolor live. Provider choices (built-in OpenAI, Claude, Codex, ChatGPT, Cursor, Kimi) are preferences only; connection type is server-derived, and credentials/connections/execution are not implemented. Request UUIDs scoped to owner prevent duplicates on retries. Existing dashboard required before creation.
- Interface: self-hosted Manrope Variable (`@fontsource-variable/manrope` in root layout), cobalt blue accents, light canvas, responsive auth split layout and dashboard sidebar. Sidebar agent rows use 44px avatars and 16px semibold names, with ellipsis for long names; collapsed rails retain avatars only. Shared styles/tokens live in `app/globals.css`; auth includes an accessible password visibility toggle.
- Installed Next.js updates JSX/dev types in `tsconfig.json` and appends its framework guidance to `AGENTS.md` during development. Better Auth remains installed from the scaffold but is no longer used by application auth.

## Maintenance

Update this map when project structure or durable behavior changes. Amend the affected entries and verification date; keep this as a compact current snapshot, not a session log. If a detail is stale, verify the affected area and correct it without rescanning unrelated folders.
