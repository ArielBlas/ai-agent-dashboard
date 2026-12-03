"use client";
import { useState } from "react";
import { authAction } from "@/lib/auth-client";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return <div><button className="account-button secondary" disabled={pending} onClick={async () => {
    setPending(true); setError("");
    try { await authAction("sign-out"); window.location.replace("/sign-in"); }
    catch { setError("Unable to sign out. Please try again."); setPending(false); }
  }}>{pending ? "Signing out…" : "Sign out"}</button>{error && <p role="alert" className="account-error">{error}</p>}</div>;
}
