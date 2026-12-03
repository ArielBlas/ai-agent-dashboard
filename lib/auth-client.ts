"use client";

export async function authAction(path: string, body?: unknown) {
  const response = await fetch(`/api/auth/${path}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Please try again.");
  return data as { redirectTo?: string; message?: string; verificationRequired?: boolean };
}
