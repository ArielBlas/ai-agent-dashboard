"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Github, LoaderCircle, LockKeyhole, Sparkles } from "lucide-react";
import { Brand } from "@/components/brand";
import { WorkspaceVisual } from "@/components/workspace-visual";
import { authAction } from "@/lib/auth-client";

export function AuthForm({ mode, initialError }: { mode: "sign-in" | "sign-up"; initialError?: string }) {
  const signup = mode === "sign-up";
  const [showPassword, setShowPassword] = useState(false);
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
      window.location.assign(data.redirectTo || "/dashboard");
    } catch (error) { setError(error instanceof Error ? error.message : "Something went wrong."); setPending(false); }
  }
  return <main className="account-shell">
    <section className="account-story" aria-label="About Agent Dashboard">
      <Link href="/" className="brand-link" aria-label="Agent Dashboard home"><Brand light /></Link>
      <div className="account-story-content"><span className="story-tag"><Sparkles size={14} /> A LITTLE SPACE. BIG POSSIBILITIES.</span>
        <h1>Your next big idea.<br /><span>All together here.</span></h1>
        <p>A calmer place for your agents, your workflows, and whatever you build next.</p>
        <WorkspaceVisual />
      </div>
      <div className="account-story-footer"><span>Less switching. More creating.</span><span className="story-footer-line" /></div>
    </section>
    <section className="account-panel">
      <div className="account-top-link">{signup ? "Already a member?" : "Don’t have an account?"} <Link href={signup ? "/sign-in" : "/sign-up"}>{signup ? "Sign in" : "Get started"}</Link></div>
      <div className="account-card">
        <div className="account-heading-icon"><Sparkles size={25} strokeWidth={1.7} /></div>
        <span className="account-eyebrow">{signup ? "MAKE ROOM FOR POSSIBILITY" : "YOUR SPACE IS WAITING"}</span>
        <h2>{signup ? "Start something great." : "Good to see you again."}</h2>
        <p className="account-description">{signup ? "Create an account. Your next chapter starts here." : "Sign in and pick up where inspiration left off."}</p>
        <div className="account-social">
          <a href="/api/auth/social/google" aria-disabled={pending} onClick={e => { if (pending) e.preventDefault(); }} className="account-button secondary"><svg className="google-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-1.99 3.02v2.51h3.23c1.89-1.74 2.98-4.31 2.98-7.36Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.23-2.51c-.9.6-2.05.96-3.39.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.92a6 6 0 0 1 0-3.84V7.49H3.07a10 10 0 0 0 0 9.02l3.34-2.59Z"/><path fill="#EA4335" d="M12 5.96c1.47 0 2.79.51 3.82 1.51l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z"/></svg> Google</a>
          <a href="/api/auth/social/github" aria-disabled={pending} onClick={e => { if (pending) e.preventDefault(); }} className="account-button secondary"><Github size={19} /> GitHub</a>
        </div>
        <div className="account-divider"><span />or continue with email<span /></div>
        <form onSubmit={submit} className="account-form">
          <fieldset disabled={pending}>
            {signup && <label>Full name<input name="name" autoComplete="name" placeholder="Alex Morgan" required maxLength={100} /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@company.com" required maxLength={254} /></label>
            <label>Password<span className="password-field"><input name="password" type={showPassword ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} placeholder={signup ? "Create a strong password" : "Enter your password"} required minLength={8} maxLength={128} /><button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
            {signup && <p className="account-hint">At least 8 characters. Make it a good one.</p>}
            {error && <p className="account-error" role="alert">{error}</p>}
            {notice && <p className="account-notice" role="status">{notice}</p>}
            <button type="submit" className="account-button primary">{pending && <LoaderCircle size={18} className="animate-spin" />}{pending ? "Please wait…" : signup ? "Create your account" : "Sign in to your workspace"}</button>
          </fieldset>
        </form>
        <div className="account-security"><LockKeyhole size={14} /><span>Your space, securely yours.</span></div>
      </div>
      <footer className="account-panel-footer"><span>Agent Dashboard</span><span>A fresh perspective on your work.</span></footer>
    </section>
  </main>;
}
