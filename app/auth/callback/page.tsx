"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { authAction } from "@/lib/auth-client";

export default function AuthCallback() {
  const started = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const state = new URLSearchParams(window.location.search).get("state");
    const token = fragment.get("token");
    window.history.replaceState(null, "", "/auth/callback");
    if (fragment.get("error") || !token || !state) { setError("Sign-in was cancelled or could not be completed."); return; }
    authAction("callback", { token, state }).then(data => window.location.replace(data.redirectTo || "/dashboard")).catch(error => setError(error instanceof Error ? error.message : "Sign-in failed."));
  }, []);
  return <main className="callback-shell"><div className="account-card"><h1>{error ? "Let’s try that again" : "Finishing sign-in…"}</h1>{error ? <><p role="alert">{error}</p><Link href="/sign-in" className="account-button primary">Back to sign in</Link></> : <p role="status">Connecting you to your workspace.</p>}</div></main>;
}
