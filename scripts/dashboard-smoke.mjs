// Integration test: temporary accounts and dashboards are removed in finally.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const postgres = require("postgres");
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connect_timeout: 10 });
const origin = process.env.AUTH_TEST_ORIGIN || "http://localhost:3000";
const accounts = [];
async function post(path, body, cookie, requestOrigin = origin) {
  return fetch(`${origin}${path}`, { method: "POST", headers: { "content-type": "application/json", origin: requestOrigin, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body), redirect: "manual" });
}
async function page(path, cookie) { return fetch(`${origin}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" }); }
async function callback(cookie) {
  const start = await page("/api/auth/social/google");
  const nonceCookie = start.headers.get("set-cookie").split(";")[0];
  const state = nonceCookie.slice(nonceCookie.indexOf("=") + 1);
  const response = await post("/api/auth/callback", { state, token: cookie.slice(cookie.indexOf("=") + 1) }, nonceCookie);
  assert.equal(response.status, 200);
  return response.json();
}
async function account(label) {
  const entry = { email: `dashboard-smoke-${randomBytes(8).toString("hex")}@example.com`, password: randomBytes(24).toString("base64url") };
  accounts.push(entry);
  const response = await post("/api/auth/sign-up/email", { name: label, ...entry });
  const data = await response.json();
  assert.equal(response.status, 200, data.message);
  entry.id = data.user?.id;
  entry.cookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(entry.id && entry.cookie, "Test requires email verification disabled for temporary accounts.");
  assert.equal(data.redirectTo, "/create-dashboard");
  return entry;
}
try {
  const valid = { name: "My test dashboard", icon: "rocket", color: "#7c3aed" };
  assert.equal((await post("/api/dashboards", valid)).status, 401);
  assert.equal((await page("/create-dashboard")).headers.get("location"), "/sign-in");
  const a = await account("Dashboard smoke A");
  const b = await account("Dashboard smoke B");
  assert.equal((await callback(a.cookie)).redirectTo, "/create-dashboard");
  assert.equal((await page("/dashboard", a.cookie)).headers.get("location"), "/create-dashboard");
  assert.equal((await page("/", a.cookie)).headers.get("location"), "/create-dashboard");
  assert.equal((await page("/sign-in", a.cookie)).headers.get("location"), "/create-dashboard");
  const setup = await page("/create-dashboard", a.cookie);
  assert.equal(setup.status, 200);
  assert.match(await setup.text(), /Make yourself at home/);
  assert.equal((await post("/api/dashboards", valid, a.cookie, "https://other.example")).status, 403);
  for (const invalid of [{ name: " " }, { name: "x".repeat(61) }, { icon: "unknown" }, { color: "red" }, { template: "unknown" }]) {
    assert.equal((await post("/api/dashboards", { ...valid, ...invalid }, a.cookie)).status, 400);
  }
  assert.equal((await sql`select count(*)::int as n from dashboards where owner_id = ${a.id}`)[0].n, 0);
  // Simulate double-clicks/concurrent retries, including an attempted owner override.
  const concurrent = await Promise.all([post("/api/dashboards", { ...valid, ownerId: b.id }, a.cookie), post("/api/dashboards", valid, a.cookie)]);
  assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 201]);
  const results = await Promise.all(concurrent.map(r => r.json()));
  assert.equal(results[0].dashboard.id, results[1].dashboard.id);
  assert.equal(results[0].redirectTo, "/dashboard");
  const rows = await sql`select * from dashboards where owner_id = ${a.id}`;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, valid.name);
  assert.equal(rows[0].icon, valid.icon);
  assert.equal(rows[0].color, valid.color);
  assert.equal(rows[0].template, "blank");
  const retry = await post("/api/dashboards", { ...valid, name: "Should not overwrite", template: "daily" }, a.cookie);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).dashboard.name, valid.name);
  assert.equal((await callback(a.cookie)).redirectTo, "/dashboard");
  assert.equal((await sql`select count(*)::int as n from dashboards where owner_id = ${b.id}`)[0].n, 0);
  assert.equal((await page("/dashboard", b.cookie)).headers.get("location"), "/create-dashboard");
  const dashboardA = await page("/dashboard", a.cookie);
  assert.equal(dashboardA.status, 200);
  const html = await dashboardA.text();
  assert.match(html, /My test dashboard/);
  assert.match(html, /#7c3aed/);
  assert.match(html, /No widgets added yet/);
  assert.match(html, /Create AI Agent Bot/);
  assert.match(html, /Collapse sidebar/);
  assert.match(html, /Notifications/);
  assert.equal((await page("/create-dashboard", a.cookie)).headers.get("location"), "/dashboard");
  assert.equal((await page("/", a.cookie)).headers.get("location"), "/dashboard");
  const second = await post("/api/dashboards", { name: "Developer corner", icon: "code", color: "#0e7490", template: "developer" }, b.cookie);
  assert.equal(second.status, 201);
  const [savedB] = await sql`select * from dashboards where owner_id = ${b.id}`;
  assert.equal(savedB.template, "developer");
  assert.equal(savedB.icon, "code");
  const dashboardB = await (await page("/dashboard", b.cookie)).text();
  assert.match(dashboardB, /Developer corner/);
  assert.doesNotMatch(dashboardB, /My test dashboard/);
  const login = await post("/api/auth/sign-in/email", { email: a.email, password: a.password });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).redirectTo, "/dashboard");
  console.log("PASS: onboarding guards, validation, database persistence, Blank default, selected template, ownership isolation, concurrent retries, returning-user redirects and dashboard rendering.");
} finally {
  try {
    for (const entry of accounts) {
      if (!entry.id) {
        const response = await fetch(`${process.env.AUTH_URL}/admin/users?search=${encodeURIComponent(entry.email)}`, { headers: { "x-api-key": process.env.AUTH_SECRET_KEY } });
        if (response.ok) entry.id = (await response.json()).users?.find(user => user.email === entry.email)?.id;
      }
      if (entry.id) {
        const response = await fetch(`${process.env.AUTH_URL}/admin/users/${encodeURIComponent(entry.id)}`, { method: "DELETE", headers: { "x-api-key": process.env.AUTH_SECRET_KEY } });
        assert.ok(response.ok, "Temporary account cleanup failed.");
        await sql`delete from user_profiles where id = ${entry.id}`;
        assert.equal((await sql`select count(*)::int as n from dashboards where owner_id = ${entry.id}`)[0].n, 0);
      }
    }
    console.log("Temporary accounts, profiles and dashboards removed.");
  } finally { await sql.end(); }
}
