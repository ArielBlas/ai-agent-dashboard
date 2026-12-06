import { getPostAuthPath } from "@/lib/dashboards";
import { saveUserProfile } from "@/lib/user-profile";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AuthError, authConfig, authRequest, cookieOptions, OAUTH_COOKIE, SESSION_COOKIE, sessionForToken } from "@/lib/auth";

export const runtime = "nodejs";
function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
export async function GET(request: NextRequest) {
  const action = request.nextUrl.pathname.split("/api/auth/")[1];
  if (action !== "social/google" && action !== "social/github") return json({ message: "Not found" }, 404);
  try {
    const { url } = authConfig();
    const state = randomBytes(32).toString("hex");
    const callback = new URL("/auth/callback", request.nextUrl.origin);
    callback.searchParams.set("state", state);
    const target = new URL(`${url}/${action}`);
    target.searchParams.set("to", callback.toString());
    const response = NextResponse.redirect(target);
    response.cookies.set(OAUTH_COOKIE, state, { ...cookieOptions, maxAge: 600 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch { return NextResponse.redirect(new URL("/sign-in?error=unavailable", request.url)); }
}
export async function POST(request: NextRequest) {
  // Cookie-authenticated mutations must originate from this app.
  if (request.headers.get("origin") !== request.nextUrl.origin) return json({ message: "Invalid request origin." }, 403);
  const action = request.nextUrl.pathname.split("/api/auth/")[1];
  try {
    const jar = await cookies();
    if (action === "sign-out") {
      const token = jar.get(SESSION_COOKIE)?.value;
      if (token) await authRequest("sign-out", { token, method: "POST" });
      const response = json({ ok: true });
      response.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
      return response;
    }
    if (!["sign-in/email", "sign-up/email", "callback"].includes(action)) return json({ message: "Not found" }, 404);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return json({ message: "Invalid request." }, 400);
    let token: string;
    if (action === "callback") {
      const expected = jar.get(OAUTH_COOKIE)?.value;
      const state = body.state;
      if (!expected || typeof state !== "string" || Buffer.byteLength(state) !== Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(state), Buffer.from(expected))) {
        return json({ message: "Sign-in expired. Please start again." }, 403);
      }
      jar.delete(OAUTH_COOKIE);
      if (typeof body.token !== "string" || !body.token || body.token.length > 4096) return json({ message: "Invalid session." }, 400);
      token = body.token;
    } else {
      const { email, password, name } = body;
      if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== "string" || password.length < 8 || password.length > 128) {
        return json({ message: "Enter a valid email and a password between 8 and 128 characters." }, 400);
      }
      if (action === "sign-up/email" && (typeof name !== "string" || !name.trim() || name.length > 100)) return json({ message: "Enter your name (up to 100 characters)." }, 400);
      const result = await authRequest<{ token?: string }>(action, { body: { email: email.trim(), password, ...(action === "sign-up/email" ? { name: name.trim() } : {}) } });
      if (!result.token) return json({ message: "Check your email to verify your account, then sign in.", verificationRequired: true });
      token = result.token;
    }
    const session = await sessionForToken(token);
    if (!session) return json({ message: "Your session could not be verified. Please sign in again." }, 401);
    // Save only the identity returned by Cloudhike, never client-supplied profile data.
    await saveUserProfile(session.user);
    const response = json({ user: session.user, redirectTo: await getPostAuthPath(session.user.id) });
    const expires = new Date(session.session.expiresAt);
    response.cookies.set(SESSION_COOKIE, token, { ...cookieOptions, ...(Number.isNaN(expires.getTime()) ? {} : { expires }) });
    return response;
  } catch (error) {
    return json({ message: error instanceof AuthError ? error.message : "Unable to complete sign-in. Please try again." }, error instanceof AuthError ? error.status : 500);
  }
}
