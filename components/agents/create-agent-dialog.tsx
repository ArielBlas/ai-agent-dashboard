"use client";
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Check, ChevronDown, LoaderCircle, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { agentAvatars, agentColors, agentProviders, type AgentAvatarName, type AgentDetails, type AgentProvider } from "@/lib/agent-options";

export function CreateAgentDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (agent: AgentDetails) => void }) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<AgentAvatarName>("orbit");
  const [color, setColor] = useState<string>(agentColors[0].value);
  const [provider, setProvider] = useState<AgentProvider>("platform-openai");
  const [instructions, setInstructions] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const submitting = useRef(false);
  const requestId = useRef<string | null>(null);
  const selectedProvider = agentProviders.find(option => option.id === provider)!;
  const selectedAvatar = agentAvatars.find(option => option.id === avatar)!;
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (!name.trim()) { setError("Give your new agent a name first."); return; }
    submitting.current = true; setPending(true); setError(""); setSessionExpired(false);
    requestId.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/agents", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, avatar, color, provider, instructions, requestId: requestId.current }), signal: AbortSignal.timeout(25_000) });
      const data = await response.json();
      if (!response.ok) { setSessionExpired(response.status === 401); throw new Error(data.message || "Your agent could not be saved. Please try again."); }
      onCreated(data.agent as AgentDetails);
    } catch (error) {
      setError(error instanceof Error && error.name !== "TimeoutError" ? error.message : "The request timed out. Please retry—we’ll prevent a duplicate agent.");
      submitting.current = false; setPending(false);
    }
  }
  return <Dialog open onOpenChange={open => { if (!open && !submitting.current) onClose(); }}><DialogContent className="agent-create-dialog" showCloseButton={!pending}>
    <header className="agent-dialog-header"><span className="agent-dialog-heading-icon"><Sparkles size={22} strokeWidth={1.7} /></span><div><DialogTitle>Create your AI agent</DialogTitle><DialogDescription>A little personality. A world of possibilities.</DialogDescription></div></header>
    <form onSubmit={create} aria-busy={pending}>
      <div className="agent-dialog-body"><aside className="agent-live-preview" aria-label="Agent preview" style={{ "--agent-accent": color } as CSSProperties}><span className="agent-preview-eyebrow">MEET YOUR NEXT TEAMMATE</span><div className="agent-preview-character"><span className="agent-preview-orbit" /><AgentAvatar avatar={avatar} color={color} size={134} /><span className="agent-preview-spark"><Sparkles size={17} /></span></div><strong className="agent-preview-name">{name.trim() || "Your new teammate"}</strong><span className="agent-preview-personality">{selectedAvatar.name} · A little character, a lot of potential.</span><div className="agent-preview-provider"><Sparkles size={13} /> {selectedProvider.shortName}</div><p>Made for your ideas.<br />Styled by you.</p></aside>
      <fieldset className="agent-form-fields" disabled={pending}>
        <div className="agent-field"><label htmlFor="agent-name">Agent name <span>{name.length}/60</span></label><input id="agent-name" name="name" value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Luna, your creative sidekick" required maxLength={60} autoComplete="off" /></div>
        <fieldset className="agent-choice-field"><legend>Choose an avatar</legend><div className="agent-avatar-options">{agentAvatars.map(option => <label key={option.id} className="agent-avatar-option" title={option.description}><input type="radio" name="agent-avatar" checked={avatar === option.id} onChange={() => setAvatar(option.id)} value={option.id} aria-label={option.name} /><span className="agent-avatar-choice"><AgentAvatar avatar={option.id} color={color} size={48} /><small>{option.name}</small>{avatar === option.id && <i><Check size={10} strokeWidth={3} /></i>}</span></label>)}</div></fieldset>
        <fieldset className="agent-choice-field"><legend>Pick a color <span>A little personality goes a long way.</span></legend><div className="agent-color-options">{agentColors.map(option => <label key={option.value} style={{ "--swatch": option.value } as CSSProperties}><input type="radio" name="agent-color" checked={color === option.value} onChange={() => setColor(option.value)} value={option.value} aria-label={option.name} /><span>{color === option.value && <Check size={15} />}</span></label>)}</div></fieldset>
        <div className="agent-field"><label htmlFor="agent-provider">AI model / provider <span className="agent-selection-badge">Preference only</span></label><div className="agent-select-wrap"><select id="agent-provider" value={provider} onChange={event => setProvider(event.target.value as AgentProvider)} aria-describedby="agent-provider-note"><optgroup label="Platform agent"><option value="platform-openai">Built-in agent · OpenAI</option></optgroup><optgroup label="Use an existing subscription">{agentProviders.filter(option => option.connectionType === "subscription").map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</optgroup></select><ChevronDown size={17} aria-hidden="true" /></div><p id="agent-provider-note" className="agent-provider-note">{provider === "platform-openai" ? "The platform’s OpenAI-powered agent is planned. We’ll save your preference now." : `Want to use your ${selectedProvider.shortName} subscription? We’ll save your choice so you can connect it later.`} Connections and AI execution aren’t enabled yet.</p></div>
        <div className="agent-field agent-instructions-field"><label htmlFor="agent-instructions">Instructions <span>Optional</span></label><textarea id="agent-instructions" value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="Tell your agent how you like to work. For example: Be concise, think creatively, and ask before making assumptions." maxLength={4000} rows={3} aria-describedby="agent-instructions-count" /><span id="agent-instructions-count" className="agent-instructions-count">{instructions.length.toLocaleString()} / 4,000 characters</span></div>
      </fieldset></div>
      {error && <div className="agent-form-error" role="alert">{error}{sessionExpired && <a href="/sign-in" target="_blank" rel="noopener noreferrer">Sign in in a new tab, then retry</a>}</div>}
      <footer className="agent-dialog-actions"><span>{pending ? "Saving your new teammate…" : "Your agent’s details are saved to your account."}</span><div><button type="button" className="agent-cancel-button" onClick={onClose} disabled={pending}>Cancel</button><button type="submit" className="account-button primary agent-save-button" disabled={pending}>{pending ? <LoaderCircle size={17} className="animate-spin" /> : <PlusIcon />} {pending ? "Creating agent…" : "Create Agent"}</button></div></footer>
    </form>
  </DialogContent></Dialog>;
}
function PlusIcon() { return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>; }
