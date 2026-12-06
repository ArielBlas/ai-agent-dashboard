// Creates one temporary user, checks auth and database persistence, then removes it.
// Run with the local app running: node scripts/auth-smoke.mjs
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const postgres = require("postgres");
const origin = process.env.AUTH_TEST_ORIGIN || "http://localhost:3000";
const email = `auth-smoke-${randomBytes(8).toString("hex")}@example.com`;
const password = randomBytes(24).toString("base64url");
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connect_timeout: 10 });
const authBase = process.env.AUTH_URL.replace(/\/$/, "");
let userId, cookie;
async function post(action, data, sessionCookie, requestOrigin = origin) {
  return fetch(`${origin}/api/auth/${action}`, {
    method: "POST", headers: { "content-type": "application/json", origin: requestOrigin, ...(sessionCookie ? { cookie: sessionCookie } : {}) },
    body: JSON.stringify(data), redirect: "manual",
  });
}
try {
  assert.equal((await fetch(`${origin}/dashboard`, { redirect: "manual" })).headers.get("location"), "/sign-in");
  for (const path of ["/sign-in", "/sign-up"]) assert.equal((await fetch(`${origin}${path}`)).status, 200);
  assert.equal((await post("sign-up/email", { name: "Auth smoke test", email, password }, undefined, "https://other.example")).status, 403);
  assert.equal((await post("sign-up/email", { name: "", email, password: "short" })).status, 400);
  assert.equal((await post("callback", { state: "bad", token: "bad" })).status, 403);
  const signup = await post("sign-up/email", { name: "Auth smoke test", email, password });
  const created = await signup.json();
  assert.equal(signup.status, 200, created.message);
  userId = created.user?.id;
  assert.ok(userId, "Expected an immediately signed-in test account. Disable required email verification for this test.");
  cookie = signup.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  assert.match(signup.headers.get("set-cookie"), /httponly/i);
  assert.match(signup.headers.get("set-cookie"), /samesite=lax/i);
  assert.equal(created.redirectTo, "/create-dashboard");
  const tables = await sql`select table_schema, table_name from information_schema.columns where column_name = 'email' and table_schema not in ('pg_catalog','information_schema')`;
  let found = false;
  for (const table of tables) {
    const rows = await sql`select count(*)::int as count from ${sql(table.table_schema)}.${sql(table.table_name)} where email = ${email}`;
    if (rows[0].count > 0) { found = true; console.log(`Verified persisted user in ${table.table_schema}.${table.table_name}`); }
  }
  assert.ok(found, "New auth user must be stored in the project database.");
  assert.equal((await fetch(`${origin}/dashboard`, { headers: { cookie }, redirect: "manual" })).headers.get("location"), "/create-dashboard");
  const setup = await fetch(`${origin}/create-dashboard`, { headers: { cookie }, redirect: "manual" });
  assert.equal(setup.status, 200);
  const createDashboard = await fetch(`${origin}/api/dashboards`, { method: "POST", headers: { origin, "content-type": "application/json", cookie }, body: JSON.stringify({ name: "Auth test dashboard", icon: "layout", color: "#3455e9", template: "blank" }) });
  assert.equal(createDashboard.status, 201);
  const dashboard = await fetch(`${origin}/dashboard`, { headers: { cookie }, redirect: "manual" });
  assert.equal(dashboard.status, 200);
  assert.match(await dashboard.text(), /Auth smoke test/);
  assert.equal((await fetch(`${origin}/sign-in`, { headers: { cookie }, redirect: "manual" })).headers.get("location"), "/dashboard");
  // Exercise fragment-to-cookie exchange with a real session token and issued nonce.
  const oauthStart = await fetch(`${origin}/api/auth/social/google`, { redirect: "manual" });
  const nonceCookie = oauthStart.headers.get("set-cookie").split(";")[0];
  const nonce = nonceCookie.slice(nonceCookie.indexOf("=") + 1);
  const exchanged = await post("callback", { token: cookie.slice(cookie.indexOf("=") + 1), state: nonce }, nonceCookie);
  assert.equal(exchanged.status, 200, (await exchanged.json()).message);
  assert.match(exchanged.headers.get("set-cookie"), /agent_session=/);
  const signedOut = await post("sign-out", {}, cookie);
  assert.equal(signedOut.status, 200);
  assert.match(signedOut.headers.get("set-cookie"), /max-age=0/i);
  assert.equal((await fetch(`${origin}/dashboard`, { headers: { cookie }, redirect: "manual" })).headers.get("location"), "/sign-in");
  assert.equal((await post("sign-in/email", { email, password: "incorrect-password" })).status, 401);
  const login = await post("sign-in/email", { email, password });
  assert.equal(login.status, 200, (await login.json()).message);
  cookie = login.headers.get("set-cookie")?.split(";")[0];
  console.log("PASS: screens, route protection, CSRF, signup, database persistence, callback exchange, login and logout.");
  const providerFailures = [];
  for (const provider of ["google", "github"]) {
    const social = await fetch(`${origin}/api/auth/social/${provider}`, { redirect: "manual" });
    assert.equal(social.status, 307);
    assert.match(social.headers.get("set-cookie"), /agent_oauth_state=/);
    const upstream = await fetch(social.headers.get("location"), { redirect: "manual" });
    if (![302,303,307].includes(upstream.status)) {
      providerFailures.push(`${provider}: Cloudhike HTTP ${upstream.status}: ${(await upstream.text()).slice(0,200)}`);
      continue;
    }
    const target = new URL(upstream.headers.get("location"));
    if (target.hostname !== (provider === "google" ? "accounts.google.com" : "github.com")) {
      providerFailures.push(`${provider}: unexpected redirect host ${target.hostname}`);
      continue;
    }
    console.log(`Verified ${provider} OAuth start`);
  }
  assert.equal(providerFailures.length, 0, providerFailures.join("\n"));
  console.log("PASS: screens, route protection, CSRF, signup, database persistence, login, logout and OAuth start.");
} finally {
  if (cookie) await post("sign-out", {}, cookie).catch(() => {});
  if (!userId) {
    const res = await fetch(`${authBase}/admin/users?search=${encodeURIComponent(email)}`, { headers: { "x-api-key": process.env.AUTH_SECRET_KEY } });
    if (res.ok) userId = (await res.json()).users?.find(user => user.email === email)?.id;
  }
  if (userId) {
    const cleanup = await fetch(`${authBase}/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE", headers: { "x-api-key": process.env.AUTH_SECRET_KEY } });
    assert.ok(cleanup.ok, "Temporary test user cleanup failed.");
    await sql`delete from public.user_profiles where id = ${userId}`;
    console.log("Temporary test user and profile removed.");
  }
  await sql.end();
}
