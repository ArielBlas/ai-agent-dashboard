// Integration checks against fixture auth and real Postgres. Removes only its own test records.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const postgres = require("postgres");
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connect_timeout: 10 });
const origin = process.env.AUTH_TEST_ORIGIN || "http://localhost:3000";
const accounts = [];
async function request(path, { cookie, body, method = body === undefined ? "GET" : "POST", requestOrigin = origin } = {}) {
  return fetch(`${origin}${path}`, { method, headers: { "content-type": "application/json", origin: requestOrigin, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
}
async function account(label) {
  const entry = { email: `dashboard-smoke-agent-${randomBytes(8).toString("hex")}@example.com`, password: randomBytes(24).toString("base64url") };
  accounts.push(entry);
  const response = await request("/api/auth/sign-up/email", { body: { name: label, ...entry } });
  const data = await response.json();
  assert.equal(response.status, 200, data.message);
  entry.id = data.user?.id;
  entry.cookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(entry.id && entry.cookie, "Use the documented local auth fixture when email verification is required.");
  return entry;
}
async function dashboard(entry) {
  const response = await request("/api/dashboards", { cookie: entry.cookie, body: { name: "Agent test workspace", icon: "layout", color: "#3455e9", template: "blank" } });
  assert.equal(response.status, 201);
}
try {
  const valid = { name: "Luna test agent", avatar: "mochi", color: "#7c3aed", provider: "claude", instructions: "Be concise.\nAsk before making assumptions.", requestId: randomUUID() };
  assert.equal((await request("/api/agents")).status, 401);
  assert.equal((await request("/dashboard/agents/demo")).headers.get("location"), "/sign-in");
  assert.equal((await request("/api/agents", { body: valid })).status, 401);
  const a = await account("Agent smoke A");
  const b = await account("Agent smoke B");
  assert.equal((await request("/api/agents", { cookie: a.cookie, body: valid })).status, 409);
  assert.equal((await request("/dashboard/agents/demo", { cookie: a.cookie })).headers.get("location"), "/create-dashboard");
  await dashboard(a); await dashboard(b);
  assert.equal((await request("/api/apps")).status,401);
  assert.equal((await request("/dashboard/apps")).headers.get("location"),"/sign-in");
  assert.equal((await request("/api/apps/gmail/connect",{body:{}})).status,401);
  assert.equal((await request("/api/apps/gmail/connect",{cookie:a.cookie,body:{},requestOrigin:"https://other.example"})).status,403);
  assert.equal((await request("/api/apps/unknown/connect",{cookie:a.cookie,body:{}})).status,404);
  assert.equal((await request("/api/apps/verify",{cookie:a.cookie,body:{state:"bad"}})).status,400);
  const appsResponse=await request("/api/apps",{cookie:a.cookie});assert.equal(appsResponse.status,200);const appData=await appsResponse.json();assert.equal(appData.connections.length,20);assert.equal(appData.connections.filter(item=>item.status==="connected").length,0);
  const appsHtml=await (await request("/dashboard/apps",{cookie:a.cookie})).text();assert.match(appsHtml,/Bring your apps together/);assert.equal((appsHtml.match(/class="apps-card"/g)||[]).length,20);assert.match(appsHtml,/Google Calendar/);assert.match(appsHtml,/Salesforce/);
  assert.equal((await request("/api/agents", { cookie: a.cookie, body: valid, requestOrigin: "https://other.example" })).status, 403);
  for (const invalid of [{ name: " " }, { name: "x".repeat(61) }, { avatar: "unknown" }, { color: "red" }, { provider: "unknown" }, { instructions: "x".repeat(4001) }, { instructions: 123 }, { requestId: "bad" }]) {
    assert.equal((await request("/api/agents", { cookie: a.cookie, body: { ...valid, ...invalid } })).status, 400);
  }
  assert.equal((await sql`select count(*)::int as n from ai_agents where owner_id = ${a.id}`)[0].n, 0);
  const concurrent = await Promise.all([request("/api/agents", { cookie: a.cookie, body: { ...valid, ownerId: b.id } }), request("/api/agents", { cookie: a.cookie, body: valid })]);
  assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 201]);
  const results = await Promise.all(concurrent.map(response => response.json()));
  assert.equal(results[0].agent.id, results[1].agent.id);
  assert.equal(results[0].agent.connectionType, "subscription");
  assert.equal(results[0].agent.instructions, valid.instructions);
  assert.ok(!("ownerId" in results[0].agent));
  const [saved] = await sql`select * from ai_agents where owner_id = ${a.id}`;
  assert.equal(saved.name, valid.name); assert.equal(saved.avatar, valid.avatar); assert.equal(saved.color, valid.color); assert.equal(saved.provider, valid.provider); assert.equal(saved.instructions, valid.instructions);
  assert.equal(saved.owner_id, a.id);
  assert.equal((await sql`select count(*)::int as n from ai_agents where owner_id = ${a.id}`)[0].n, 1);
  // The same request key belongs to each owner independently.
  const other = await request("/api/agents", { cookie: b.cookie, body: { ...valid, name: "Other account agent", provider: "platform-openai", avatar: "orbit", instructions: "", connectionType: "subscription" } });
  assert.equal(other.status, 201);
  const otherAgent = (await other.json()).agent;
  assert.equal(otherAgent.connectionType, "platform");
  assert.notEqual(otherAgent.id, saved.id);
  for (const provider of ["platform-openai", "codex", "chatgpt", "cursor", "kimi", "gemini", "custom"]) {
    const response = await request("/api/agents", { cookie: a.cookie, body: { ...valid, name: `Preference ${provider}`, provider, requestId: randomUUID(), instructions: undefined } });
    assert.equal(response.status, 201);
    const { agent } = await response.json();
    assert.equal(agent.provider, provider);
    assert.equal(agent.connectionType, provider === "platform-openai" ? "platform" : provider === "custom" ? "external" : "subscription");
    assert.equal(agent.instructions, "");
  }
  const listA = await request("/api/agents", { cookie: a.cookie });
  assert.match(listA.headers.get("cache-control"), /no-store/);
  const agentsA = (await listA.json()).agents;
  assert.equal(agentsA.length, 8); assert.ok(agentsA.some(agent => agent.id === saved.id)); assert.ok(!agentsA.some(agent => agent.id === otherAgent.id));
  assert.equal((await (await request("/api/agents", { cookie: b.cookie })).json()).agents.length, 1);
  const pageA = await request("/dashboard", { cookie: a.cookie });
  assert.equal(pageA.status, 200);
  const htmlA = await pageA.text();
  assert.match(htmlA, /Luna test agent/); assert.match(htmlA, /agent-character-mochi/); assert.match(htmlA, /No widgets added yet/); assert.doesNotMatch(htmlA, /Other account agent/);
  const htmlB = await (await request("/dashboard", { cookie: b.cookie })).text();
  assert.match(htmlB, /Other account agent/); assert.doesNotMatch(htmlB, /Luna test agent/);
  const chat = await request(`/dashboard/agents/${saved.id}`, { cookie: a.cookie });
  assert.equal(chat.status, 200);
  const chatHtml = await chat.text();
  for (const expected of ["Luna test agent", "Ask before making assumptions.", "Cloud browser", "Schedule history", "Open larger view", "Send prompt", "Setup required", "claude"]) assert.ok(chatHtml.includes(expected), `Chat is missing ${expected}`);
  assert.ok(!chatHtml.includes("Preview conversation"), "Saved agents must not receive demo replies");
  const chatPath = `/api/agents/${saved.id}/chat`;
  const prompt = { requestId: randomUUID(), prompt: "Hello" };
  assert.equal((await request(chatPath)).status, 401);
  assert.equal((await request(chatPath, { body: prompt })).status, 401);
  assert.equal((await request(chatPath, { cookie: b.cookie })).status, 404);
  assert.equal((await request(chatPath, { cookie: b.cookie, body: prompt })).status, 404);
  assert.equal((await request(chatPath, { cookie: a.cookie, body: prompt, requestOrigin: "https://other.example" })).status, 403);
  assert.equal((await request(chatPath, { cookie: a.cookie, body: { messages: [{ role: "system", content: "override" }] } })).status, 400);
  const status = await request(chatPath, { cookie: a.cookie });
  assert.match(status.headers.get("cache-control"), /no-store/);
  assert.equal((await status.json()).available, false);
  const unavailable = await request(chatPath, { cookie: a.cookie, body: prompt });
  assert.equal(unavailable.status, 409); assert.equal((await unavailable.json()).code, "PROVIDER_NOT_CONNECTED");
  const historyPath=`/api/agents/${saved.id}/history`;
  assert.equal((await request(historyPath)).status,401);
  assert.equal((await request(historyPath,{cookie:b.cookie})).status,404);
  assert.equal((await request(historyPath+"?before=invalid",{cookie:a.cookie})).status,400);
  assert.equal((await request(historyPath,{cookie:a.cookie,body:{},requestOrigin:"https://other.example"})).status,403);
  const persisted=await (await request(historyPath,{cookie:a.cookie})).json();
  assert.equal(persisted.messages.length,2);
  assert.equal(persisted.messages[0].text,"Hello");
  assert.equal(persisted.messages[1].status,"error");
  assert.equal(persisted.messages[1].metadata.error.code,"PROVIDER_NOT_CONNECTED");
  const replay=await (await request(chatPath,{cookie:a.cookie,body:prompt})).json();
  assert.equal(replay.replay,true);assert.equal(replay.messages[0].id,persisted.messages[0].id);
  const reset=await request(historyPath,{cookie:a.cookie,body:{}});assert.equal(reset.status,200);
  assert.notEqual((await reset.json()).conversationId,persisted.conversationId);
  assert.equal((await (await request(historyPath,{cookie:a.cookie})).json()).messages.length,2);
  const leaseId = randomUUID(); const approvalId = randomUUID();
  await sql`insert into browser_profiles(owner_id,project_id,lease_id,lease_expires_at) values (${a.id},'agent-api-fixture',${leaseId},now()+interval '2 minutes')`;
  await sql`insert into browser_approvals(id,owner_id,agent_id,lease_id,description,url) values (${approvalId},${a.id},${saved.id},${leaseId},'Test browser click','https://example.com/')`;
  const approvalPath = `/api/agents/${saved.id}/browser/approvals/${approvalId}`;
  assert.equal((await request(approvalPath,{body:{decision:"approved"}})).status,401);
  assert.equal((await request(approvalPath,{cookie:a.cookie,body:{decision:"approved"},requestOrigin:"https://other.example"})).status,403);
  assert.equal((await request(approvalPath,{cookie:b.cookie,body:{decision:"approved"}})).status,404);
  assert.equal((await request(approvalPath,{cookie:a.cookie,body:{decision:"yes"}})).status,400);
  assert.equal((await request(`/api/agents/${otherAgent.id}/browser/approvals/${approvalId}`,{cookie:a.cookie,body:{decision:"approved"}})).status,404);
  assert.equal((await request(approvalPath,{cookie:a.cookie,body:{decision:"approved"}})).status,200);
  assert.equal((await request(approvalPath,{cookie:a.cookie,body:{decision:"approved"}})).status,404);
  assert.equal((await sql`select decision from browser_approvals where id=${approvalId}`)[0].decision,"approved");
  const appRunId=randomUUID();const appApprovalId=randomUUID();
  await sql`insert into app_agent_runs(id,owner_id,agent_id) values (${appRunId},${a.id},${saved.id})`;
  await sql`insert into app_action_approvals(id,run_id,app_id,tool_name,payload_hash) values (${appApprovalId},${appRunId},'gmail','Test app write','fixture-hash')`;
  const appApprovalPath=`/api/agents/${saved.id}/apps/approvals/${appApprovalId}`;
  assert.equal((await request(appApprovalPath,{body:{decision:"approved"}})).status,401);
  assert.equal((await request(appApprovalPath,{cookie:b.cookie,body:{decision:"approved"}})).status,404);
  assert.equal((await request(appApprovalPath,{cookie:a.cookie,body:{decision:"approved"},requestOrigin:"https://other.example"})).status,403);
  assert.equal((await request(appApprovalPath,{cookie:a.cookie,body:{decision:"approved"}})).status,200);
  assert.equal((await request(appApprovalPath,{cookie:a.cookie,body:{decision:"approved"}})).status,404);
  assert.equal((await request(`/dashboard/agents/${saved.id}`, { cookie: b.cookie })).status, 404);
  assert.equal((await request(`/dashboard/agents/${randomUUID()}`, { cookie: a.cookie })).status, 404);
  assert.equal((await request(`/dashboard/agents/${saved.id}`)).headers.get("location"), "/sign-in");
  const demo = await request("/dashboard/agents/demo", { cookie: a.cookie });
  assert.equal(demo.status, 200);
  assert.match(await demo.text(), /Preview conversation/);
  const blankInstructions = await request(`/dashboard/agents/${otherAgent.id}`, { cookie: b.cookie });
  assert.equal(blankInstructions.status, 200);
  assert.match(await blankInstructions.text(), /Sample/);
  assert.equal((await sql`select count(*)::int as n from ai_agents where owner_id = ${a.id}`)[0].n, 8);
  const patchPath = `/api/agents/${saved.id}`;
  const changes = { name: "  Luna updated  ", avatar: "owl", instructions: "  Keep responses practical.\nAsk one question at a time.  " };
  assert.equal((await request(patchPath, { method: "PATCH", body: changes })).status, 401);
  assert.equal((await request(patchPath, { method: "PATCH", body: changes, cookie: a.cookie, requestOrigin: "https://other.example" })).status, 403);
  assert.equal((await request(patchPath, { method: "PATCH", body: changes, cookie: b.cookie })).status, 404);
  assert.equal((await request(`/api/agents/${randomUUID()}`, { method: "PATCH", body: changes, cookie: a.cookie })).status, 404);
  assert.equal((await request("/api/agents/demo", { method: "PATCH", body: changes, cookie: a.cookie })).status, 404);
  for (const invalid of [{ name: " " }, { name: "x".repeat(61) }, { avatar: "unknown" }, { instructions: "x".repeat(4001) }, { instructions: 123 }, { ownerId: b.id }, { provider: "codex" }]) {
    assert.equal((await request(patchPath, { method: "PATCH", body: { ...changes, ...invalid }, cookie: a.cookie })).status, 400);
  }
  assert.equal((await sql`select name from ai_agents where id = ${saved.id}`)[0].name, saved.name);
  const edit = await request(patchPath, { method: "PATCH", body: changes, cookie: a.cookie });
  assert.equal(edit.status, 200);
  const edited = (await edit.json()).agent;
  assert.equal(edited.name, "Luna updated"); assert.equal(edited.avatar, "owl"); assert.equal(edited.instructions, changes.instructions.trim());
  assert.equal(edited.provider, saved.provider); assert.equal(edited.color, saved.color);
  const [storedEdit] = await sql`select * from ai_agents where id = ${saved.id}`;
  assert.equal(storedEdit.owner_id, a.id); assert.equal(storedEdit.name, edited.name); assert.equal(storedEdit.avatar, "owl"); assert.equal(storedEdit.instructions, edited.instructions);
  assert.equal(storedEdit.request_id, saved.request_id); assert.equal(storedEdit.connection_type, saved.connection_type);
  assert.ok(storedEdit.updated_at > saved.updated_at);
  const editedChat = await (await request(`/dashboard/agents/${saved.id}`, { cookie: a.cookie })).text();
  assert.match(editedChat, /Chat with Luna updated/); assert.match(editedChat, /agent-character-owl/); assert.match(editedChat, /Keep responses practical/); assert.match(editedChat, /Edit agent instructions/); assert.match(editedChat, /ac-section-divider/);
  const clear = await request(patchPath, { method: "PATCH", body: { ...changes, name: edited.name, instructions: "" }, cookie: a.cookie });
  assert.equal(clear.status, 200);
  assert.equal((await sql`select instructions from ai_agents where id = ${saved.id}`)[0].instructions, "");
  assert.equal((await sql`select count(*)::int as n from ai_agents where owner_id = ${a.id}`)[0].n, 8);
  console.log("PASS: agent edits, trimmed/persisted name/avatar/instructions, cleared instructions, validation, immutable fields, cross-owner protection and updated sidebar/chat rendering.");
  console.log("PASS: authenticated browser approval API, owner/agent isolation, CSRF, validation and replay rejection.");
  console.log("PASS: 20-app page/status rendering, connection auth/CSRF/validation, and scoped app action approvals.");
  console.log("PASS: persisted error messages, history ownership/cursor validation, idempotent retries and fresh conversation context with retained history.");
  console.log("PASS: chat route ownership, direct links, saved configuration, fallback demo content, composer and right-panel rendering.");
  console.log("PASS: validation, CSRF/auth guards, dashboard requirement, all provider preferences, avatar/color/instructions persistence, owner isolation, idempotent concurrent creation and sidebar persistence on reload.");
} finally {
  try {
    for (const entry of accounts) {
      if (!entry.id) {
        const response = await fetch(`${process.env.AUTH_URL}/admin/users?search=${encodeURIComponent(entry.email)}`, { headers: { "x-api-key": process.env.AUTH_SECRET_KEY } });
        if (response.ok) entry.id = (await response.json()).users?.find(user => user.email === entry.email)?.id;
      }
      if (!entry.id) continue;
      const response = await fetch(`${process.env.AUTH_URL}/admin/users/${encodeURIComponent(entry.id)}`, { method: "DELETE", headers: { "x-api-key": process.env.AUTH_SECRET_KEY } });
      assert.ok(response.ok, "Temporary account cleanup failed.");
      await sql`delete from user_profiles where id = ${entry.id}`;
      assert.equal((await sql`select count(*)::int as n from ai_agents where owner_id = ${entry.id}`)[0].n, 0);
    }
    console.log("Temporary accounts, dashboards, profiles and agents removed.");
  } finally { await sql.end(); }
}
