"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Bot, Github, LoaderCircle } from "lucide-react";
import { authAction } from "@/lib/auth-client";

export function AuthForm({ mode, initialError }: { mode: "sign-in" | "sign-up"; initialError?: string }) {
  const signup = mode === "sign-up";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(initialError ?? "");
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const data = await authAction(`${mode}/email`, { name: form.get("name"), email: form.get("email"), password: form.get("password") });
      if (data.verificationRequired) { setNotice(data.message ?? "Check your email to continue."); setPending(false); return; }
      window.location.assign("/dashboard");
    } catch (error) { setError(error instanceof Error ? error.message : "Something went wrong."); setPending(false); }
  }
  return <main className="account-shell">
    <section className="account-story" aria-label="About Agent Dashboard">
      <Link href="/" className="account-brand"><Bot size={28} /> Agent Dashboard</Link>
      <div><span className="account-eyebrow">YOUR WORKSPACE FOR WHAT’S NEXT</span>
        <h1>Your agents.<br />One clear view.</h1>
        <p>A focused space to bring your AI workflows together. Start with your account and make it yours.</p>
        <div className="account-story-note"><span className="account-note-line" /> Less switching. More building.</div>
      </div>
      <p className="account-footer">Built for the way you work.</p>
    </section>
    <section className="account-panel"><div className="account-card">
      <span className="account-eyebrow">LET’S GET YOU SET UP</span>
      <h2>{signup ? "Create your account" : "Welcome back"}</h2>
      <p className="account-description">{signup ? "A new workspace starts with you." : "Sign in to your Agent Dashboard workspace."}</p>
      <div className="account-social">
        <a href="/api/auth/social/google" aria-disabled={pending} onClick={e => { if (pending) e.preventDefault(); }} className="account-button secondary"><span className="google-mark" aria-hidden="true">G</span> Continue with Google</a>
        <a href="/api/auth/social/github" aria-disabled={pending} onClick={e => { if (pending) e.preventDefault(); }} className="account-button secondary"><Github size={19} /> Continue with GitHub</a>
      </div>
      <div className="account-divider"><span />or use your email<span /></div>
      <form onSubmit={submit} className="account-form">
        <fieldset disabled={pending}>
          {signup && <label>Full name<input name="name" autoComplete="name" placeholder="Alex Morgan" required maxLength={100} /></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@company.com" required maxLength={254} /></label>
          <label>Password<input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} placeholder={signup ? "At least 8 characters" : "Enter your password"} required minLength={8} maxLength={128} /></label>
          {signup && <p className="account-hint">Use 8–128 characters for your password.</p>}
          {error && <p className="account-error" role="alert">{error}</p>}
          {notice && <p className="account-notice" role="status">{notice}</p>}
          <button type="submit" className="account-button primary">{pending && <LoaderCircle size={18} className="animate-spin" />}{pending ? "Please wait…" : signup ? "Create account" : "Sign in"}</button>
        </fieldset>
      </form>
      <p className="account-switch">{signup ? "Already have an account?" : "New to Agent Dashboard?"} <Link href={signup ? "/sign-in" : "/sign-up"}>{signup ? "Sign in" : "Create an account"}</Link></p>
    </div></section>
  </main>;
}
