import "server-only";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "agent_session";
export const OAUTH_COOKIE = "agent_oauth_state";
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerified?: boolean;
};
export type AuthSession = {
  user: AuthUser;
  session: { id: string; expiresAt: string };
};
export class AuthError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}
export function authConfig() {
  const url = process.env.AUTH_URL;
  const key = process.env.AUTH_PUBLISHABLE_KEY;
  if (!url || !key) throw new AuthError("Authentication is not configured. Please contact the administrator.", 503);
  return { url: url.replace(/\/$/, ""), key };
}
export async function authRequest<T>(path: string, options: { body?: unknown; token?: string; method?: string } = {}): Promise<T> {
  const { url, key } = authConfig();
  let response: Response;
  try {
    response = await fetch(`${url}/${path}`, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", "x-api-key": key,
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch { throw new AuthError("Authentication is temporarily unavailable. Please try again.", 503); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new AuthError(response.status >= 500 ? "Authentication is temporarily unavailable. Please try again." : data?.message || "Authentication failed. Please try again.", response.status);
  }
  return data as T;
}
export async function sessionForToken(token: string) {
  try {
    const data = await authRequest<AuthSession | null>("get-session", { token });
    return data?.user?.id && data?.session ? data : null;
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) return null;
    throw error;
  }
}
export async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? sessionForToken(token) : null;
}
