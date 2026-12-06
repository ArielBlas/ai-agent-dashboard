// Loopback-only auth fixture for integration tests. Never use for real users.
// Run this and Next with the overrides documented in AUTH_SETUP.md.
import { createServer } from "node:http";
import { randomUUID, randomBytes } from "node:crypto";
const users = new Map();
const tokens = new Map();
const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1:4100");
  const admin = url.pathname.startsWith("/auth/admin/");
  if (request.headers["x-api-key"] !== (admin ? "dashboard-test-secret" : "dashboard-test-key")) {
    response.writeHead(401, { "content-type": "application/json" }); response.end(JSON.stringify({ message: "Invalid fixture key" })); return;
  }
  const send = (data, status = 200) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(data)); };
  const publicUser = entry => ({ id: entry.id, name: entry.name, email: entry.email, emailVerified: true });
  const session = request.headers.authorization?.replace(/^Bearer /, "");
  if (url.pathname === "/auth/get-session") {
    const entry = users.get(tokens.get(session));
    send(entry ? { user: publicUser(entry), session: { id: session, expiresAt: new Date(Date.now() + 3600_000).toISOString() } } : null); return;
  }
  if (url.pathname === "/auth/sign-out") { tokens.delete(session); send({ ok: true }); return; }
  if (admin) {
    if (request.method === "DELETE") {
      const id = decodeURIComponent(url.pathname.split("/").at(-1));
      for (const [email, user] of users) if (user.id === id) { users.delete(email); for (const [token, subject] of tokens) if (subject === email) tokens.delete(token); }
      send({ deleted: true }); return;
    }
    send({ users: [...users.values()].filter(u => u.email.includes(url.searchParams.get("search") || "")).map(publicUser) }); return;
  }
  let body;
  try { let raw = ""; for await (const chunk of request) raw += chunk; body = JSON.parse(raw); }
  catch { send({ message: "Invalid fixture request" }, 400); return; }
  let user = users.get(body.email);
  if (url.pathname === "/auth/sign-up/email") {
    if (!body.email?.startsWith("dashboard-smoke-") && !body.email?.startsWith("auth-smoke-")) { send({ message: "Test accounts only" }, 400); return; }
    if (user) { send({ message: "Account already exists" }, 409); return; }
    user = { id: `dashboard-test-${randomUUID()}`, name: body.name, email: body.email, password: body.password };
    users.set(body.email, user);
  } else if (url.pathname !== "/auth/sign-in/email") { send({ message: "Fixture endpoint not found" }, 404); return; }
  if (!user || user.password !== body.password) { send({ message: "Invalid credentials" }, 401); return; }
  const token = randomBytes(32).toString("hex"); tokens.set(token, user.email);
  send({ token, user: publicUser(user) });
});
server.listen(4100, "127.0.0.1", () => console.log("Test auth fixture ready at http://127.0.0.1:4100/auth (temporary test accounts only)"));
