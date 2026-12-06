"use client";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Check, ChevronLeft, LayoutGrid, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { DashboardIcon } from "@/components/dashboards/dashboard-icon";
import { dashboardColors, dashboardIcons, dashboardTemplates, type DashboardIconName, type DashboardTemplate } from "@/lib/dashboard-options";

export function CreateDashboardForm() {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<DashboardIconName>("layout");
  const [color, setColor] = useState<string>(dashboardColors[0].value);
  const [template, setTemplate] = useState<DashboardTemplate>("blank");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const submission = useRef(false);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current !== step) {
      heading.current?.focus();
      previousStep.current = step;
    }
  }, [step]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submission.current) return;
    if (!name.trim() || name.trim().length > 60) { setError("Give your dashboard a name between 1 and 60 characters."); return; }
    setError("");
    if (step === 1) { setStep(2); return; }
    submission.current = true; setPending(true);
    try {
      const response = await fetch("/api/dashboards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, icon, color, template }) });
      const data = await response.json();
      if (response.status === 401) { window.location.assign("/sign-in"); return; }
      if (!response.ok) throw new Error(data.message || "Your dashboard could not be saved.");
      window.location.assign("/dashboard");
    } catch (error) { setError(error instanceof Error ? error.message : "Something went wrong. Please try again."); setPending(false); submission.current = false; }
  }
  const selectedTemplate = dashboardTemplates.find(option => option.id === template)!;
  return <div className="setup-shell" style={{ "--dashboard-color": color } as CSSProperties}>
    <header className="setup-header"><a href="/" className="brand-link" aria-label="Agent Dashboard home"><Brand /></a><SignOutButton /></header>
    <main className="setup-main">
      <aside className="setup-aside"><span className="setup-kicker"><Sparkles size={15} /> MAKE IT YOURS</span><h1>A little space.<br />A lot of possibility.</h1><p>Let’s set up a dashboard that feels like you. It only takes a moment.</p>
        <ol className="setup-steps" aria-label="Dashboard setup progress"><li aria-current={step === 1 ? "step" : undefined} className={step === 1 ? "current" : "complete"}><span>{step === 2 ? <Check size={17} /> : "1"}</span><div><strong>Make it personal</strong><small>A name, an icon, your color.</small></div></li><li aria-current={step === 2 ? "step" : undefined} className={step === 2 ? "current" : ""}><span>2</span><div><strong>Find your starting point</strong><small>Choose a template to begin.</small></div></li></ol>
        <div className="setup-live-preview"><span className="setup-preview-caption">YOUR DASHBOARD</span><div className="setup-preview-identity"><span className="dashboard-identity-icon"><DashboardIcon name={icon} size={25} /></span><div><strong>{name.trim() || "Your next big idea"}</strong><small>{step === 2 ? `${selectedTemplate.name} template` : "A fresh start, just for you"}</small></div></div><div className="setup-preview-skeleton" aria-hidden="true"><span /><span /><span /></div></div>
        <p className="setup-private"><ShieldCheck size={15} /> Private to your account.</p>
      </aside>
      <section className="setup-panel"><form onSubmit={submit} aria-busy={pending}>
        <div className="setup-step-label">STEP {step} OF 2</div><h2 ref={heading} tabIndex={-1}>{step === 1 ? "Make yourself at home." : "Start with a little inspiration."}</h2><p className="setup-description">{step === 1 ? "Give your dashboard a name and a personality of its own." : "Choose a starting point, or keep things simple with a blank canvas."}</p>
        <fieldset className="setup-fields" disabled={pending}>
          {step === 1 ? <div className="setup-personalize">
            <label className="setup-name-label" htmlFor="dashboard-name">Dashboard name <span>{name.length}/60</span></label><input id="dashboard-name" className="setup-name-input" value={name} onChange={event => setName(event.target.value)} placeholder="e.g. My creative space" maxLength={60} required autoComplete="off" aria-describedby="dashboard-name-help" /><p id="dashboard-name-help" className="setup-field-hint">Something simple, meaningful, or entirely you.</p>
            <fieldset className="setup-choice-group"><legend>Choose an icon</legend><div className="setup-icon-grid">{dashboardIcons.map(option => <label className="setup-icon-option" key={option}><input type="radio" name="icon" value={option} checked={icon === option} onChange={() => setIcon(option)} aria-label={option === "layout" ? "Grid" : option} /><span><DashboardIcon name={option} size={23} /></span></label>)}</div></fieldset>
            <fieldset className="setup-choice-group"><legend>Pick your color</legend><div className="setup-color-grid">{dashboardColors.map(option => <label className="setup-color-option" key={option.value} style={{ "--swatch": option.value } as CSSProperties}><input type="radio" name="color" value={option.value} checked={color === option.value} onChange={() => setColor(option.value)} aria-label={option.name} /><span>{color === option.value && <Check size={18} />}</span></label>)}</div><p className="setup-field-hint">A little color goes a long way.</p></fieldset>
          </div> : <div className="setup-template-grid">{dashboardTemplates.map(option => <label className="template-card" key={option.id}><input type="radio" name="template" checked={template === option.id} onChange={() => setTemplate(option.id)} value={option.id} aria-describedby={`template-description-${option.id}`} /><div className={`template-preview template-preview-${option.id}`} aria-hidden="true"><div className="template-mini-header"><i /><span /><b /></div>{option.id === "blank" ? <div className="template-blank-art"><LayoutGrid size={24} strokeWidth={1.3} /><span>A world of possibility</span></div> : <div className="template-mini-content"><div className="template-mini-title" /><div className="template-mini-blocks"><span /><span /><span /><span /></div></div>}<span className="template-placeholder-label">Preview concept</span></div><div className="template-card-info"><div><strong>{option.name}</strong>{option.id === "blank" && <span className="template-default">Default</span>}<span className="template-selected" aria-hidden="true">{template === option.id && <Check size={12} />}</span></div><p id={`template-description-${option.id}`}>{option.description}</p></div></label>)}<p className="template-preview-note">Template previews are placeholders for now. We’ll save your choice with your dashboard.</p></div>}
        </fieldset>
        {error && <p className="account-error setup-error" role="alert">{error}</p>}
        <div className="setup-actions"><div>{step === 2 ? <button type="button" className="setup-back" disabled={pending} onClick={() => { setError(""); setStep(1); }}><ChevronLeft size={17} /> Back</button> : <span className="setup-action-hint">Your space starts here.</span>}</div><button type="submit" className="account-button primary setup-submit" disabled={pending}>{pending && <LoaderCircle size={17} className="animate-spin" />}{pending ? "Creating your dashboard…" : step === 1 ? "Next" : "Create dashboard"}</button></div>
      </form></section>
    </main><footer className="setup-footer">One small step toward a little more clarity.</footer>
  </div>;
}
