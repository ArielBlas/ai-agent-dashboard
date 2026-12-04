# Authentication setup

Cloudhike project: [ai-agent-dashboard](https://cloudhike.dev/dashboard/projects/ai-agent-dashboard-xhdkrc)

## Local development

1. Store Cloudhike's `DATABASE_URL`, `AUTH_URL`, `AUTH_PUBLISHABLE_KEY`, and `AUTH_SECRET_KEY` in the ignored `.env.local`. The local credentials were provisioned during initial setup. Use `.env.example` for variable names only.
2. Run `npm run db:migrate:profiles` to create the application profile table. This migration was applied to the initial Cloudhike database. It is safe to repeat and does not change the scaffold's users/posts tables.
3. In Cloudhike Auth → Providers/Sign-in settings, enable Google and GitHub with Shared credentials (or your own OAuth credentials), and save `http://localhost:3000` as an allowed return site.
4. Run `npm run dev` and open `http://localhost:3000/sign-up` or `/sign-in`.

After signing up or signing in, users go to `/dashboard`. Signed-out visitors to `/dashboard` go to `/sign-in`; signed-in visitors to the auth pages go to `/dashboard`.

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
