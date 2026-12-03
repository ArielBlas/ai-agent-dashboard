# Agent instructions

## Start every session

1. Read `PROJECT_MAP.md` before exploring source files. It is the project index and persistent handoff.
2. Check `git status --short` to identify existing changes; preserve work unrelated to the request.
3. Use the map to open only files needed for the task and their direct dependencies.

## Save context and tokens

- Do not scan the whole repository, dump a recursive tree, or read every source file for orientation.
- Search known paths first: `rg -n 'pattern' app/page.tsx` or `rg --files components/ui -g '*dialog*'`.
- Read bounded sections of large files. Expand a search only when the mapped paths do not answer the question.
- Avoid reading `node_modules/`, `.next/`, `.git/`, build output, or lockfile contents unless the task specifically requires them.
- Do not read or copy `.env` secrets into documentation or responses. Inspect configuration names only when needed.
- Treat the map as an index, not proof of current source behavior. Verify the relevant source before editing. If a mapped path is missing or outdated, inspect that area and repair the map.
- Keep responses and command output focused. Run checks appropriate to the change; documentation-only edits do not require an application build.

## Keep project memory current

- Update `PROJECT_MAP.md` in the same task when adding, moving, or deleting files, changing architecture, scripts, setup, or important project behavior.
- Keep all maintained source paths indexed; group routine UI filenames compactly instead of explaining each component.
- Record only verified facts, durable decisions, and actionable unfinished work. Replace stale notes instead of appending session transcripts.
- Do not record temporary git status, secrets, large code excerpts, or speculative features. Keep the map concise (aim for under 150 lines).
- Before ending, check the diff for your changes and ensure the map reflects any structural changes you made.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
