# Project map

Last verified: 2026-12-01. Read this index first; open only the source needed for the current task.

## Overview

`ai-agent-dashboard` is currently a Next.js App Router scaffold, with React, strict TypeScript, Tailwind CSS v4, shadcn/Base UI components, Better Auth, and Drizzle ORM for PostgreSQL. Dependencies and scripts are defined in `package.json`; npm uses `package-lock.json`.

## Files and folders

```text
/
├── AGENTS.md                       Agent workflow and token-saving rules
├── agent.md                        Pointer to canonical instructions
├── PROJECT_MAP.md                  This index and project memory
├── app/
│   ├── page.tsx                    Home route; currently returns an empty div
│   ├── layout.tsx                  Root HTML/body, metadata, global CSS import
│   ├── globals.css                 Tailwind imports, theme tokens, global styles
│   └── api/auth/[...better-auth]/route.ts  Better Auth GET/POST handlers
├── components/ui/                  Shared UI components (full filename index below)
├── hooks/
│   ├── use-mobile.ts               Responsive viewport hook
│   └── use-highlighted-code.ts     Client syntax-highlighting hook
├── lib/
│   ├── auth.ts                     Better Auth server configuration
│   ├── auth-client.ts              React auth client and public app URL
│   ├── highlighter.tsx             Shiki language loading and highlighting
│   └── utils.ts                    clsx + tailwind-merge cn helper
├── db/
│   ├── index.ts                    PostgreSQL client, Drizzle instance, schema exports
│   └── schema.ts                   users/posts tables and inferred TypeScript types
├── package.json                   Dependencies and npm scripts
├── package-lock.json              Generated dependency lock; avoid reading for orientation
├── components.json                shadcn base-nova configuration and aliases
├── drizzle.config.ts              PostgreSQL schema/config; migration output: drizzle/
├── next.config.ts                 Next.js configuration
├── postcss.config.mjs             PostCSS configuration
├── tsconfig.json                  Strict TypeScript; @/* resolves to repository root
├── .gitignore                     Dependencies, build output, local env exclusions
├── .env.example                   Environment template; inspect only when needed
└── .env                           Local environment; never copy secrets into memory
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
| Authentication | `lib/auth.ts`, `lib/auth-client.ts`, auth API route |
| Database tables or queries | `db/schema.ts`, `db/index.ts`, `drizzle.config.ts` |
| Code rendering | `lib/highlighter.tsx`, `hooks/use-highlighted-code.ts`, `components/ui/code-block.tsx` |
| Dependencies or commands | `package.json`; inspect lockfile only for dependency-specific work |

## Commands

- `npm run dev`: development server.
- `npm run build`: production build; `npm start`: production server.
- `npm run lint`: currently invokes `next lint`; compatibility with the installed Next.js version has not been verified. No standalone ESLint configuration is currently indexed.
- `npx tsc --noEmit`: TypeScript check using the installed compiler.
- `npm run db:generate`: generate migrations; `npm run db:push`: apply schema directly; `npm run db:studio`: database browser. Run database operations only when needed for the authorized task.
- No test script or test suite is currently present in the maintained source index. No application checks were run for this documentation setup.

## Current implementation notes

- Home currently renders an empty div but retains a large unused inline styles object and imports. Read the relevant section instead of loading the entire file for orientation.
- Root metadata still describes a Next.js boilerplate; no dashboard features are established by the current home route.
- Better Auth enables email/password but has no database adapter configured. The Drizzle users/posts schema is separate from auth configuration.
- Configuration references `DATABASE_URL` and `NEXT_PUBLIC_APP_URL`; auth client defaults to `http://localhost:3000`. Check the relevant configuration when working on setup.
- There are no additional feature routes in the current index beyond home and the auth API.

## Maintenance

Update this map when project structure or durable behavior changes. Amend the affected entries and verification date; keep this as a compact current snapshot, not a session log. If a detail is stale, verify the affected area and correct it without rescanning unrelated folders.
