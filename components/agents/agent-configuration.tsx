"use client";
import { useId, useRef, useState, type FormEvent } from "react";
import { Check, LoaderCircle, Pencil } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { agentAvatars, agentProviders, parseAgentConfiguration, type AgentAvatarName, type AgentDetails } from "@/lib/agent-options";
import type { AgentRuntimeStatus } from "@/lib/agent-runtime/contracts";
import { sampleInstructions } from "@/lib/agent-chat-demo";

export function AgentConfiguration({ agent, onUpdated, runtimeStatus }: { agent: AgentDetails; onUpdated: (agent: AgentDetails) => void; runtimeStatus?: AgentRuntimeStatus | null }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(agent.name);
  const [avatar, setAvatar] = useState<AgentAvatarName>(agent.avatar);
  const [instructions, setInstructions] = useState(agent.instructions);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const submitting = useRef(false);
  const provider = agentProviders.find(option => option.id === agent.provider)!;
  function edit() {
    setName(agent.name); setAvatar(agent.avatar); setInstructions(agent.instructions);
    setError(""); setNotice(""); setEditing(true);
  }
  function cancel() { setEditing(false); setError(""); setNotice(""); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const input = parseAgentConfiguration({ name, avatar, instructions });
    if (!input) { setError("Use a name between 1 and 60 characters, a valid avatar, and up to 4,000 characters of instructions."); return; }
    setError(""); submitting.current = true; setPending(true);
    try {
      let updated: AgentDetails;
      if (agent.id === "demo") updated = { ...agent, ...input };
      else {
        const response = await fetch(`/api/agents/${agent.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(25_000) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Your changes could not be saved.");
        updated = data.agent as AgentDetails;
      }
      onUpdated(updated); setEditing(false);
      setNotice(agent.id === "demo" ? "Demo updated. Changes reset on refresh." : "Changes saved.");
    } catch (error) { setError(error instanceof Error && error.name !== "TimeoutError" ? error.message : "The save timed out. Your draft is still here; please retry."); }
    finally { submitting.current = false; setPending(false); }
  }
  return <section className="ac-config-section ac-editable-config"><div className="ac-section-heading"><h2>Agent configuration</h2>{!editing && <button className="ac-config-edit" onClick={edit}><Pencil size={13} /> Edit</button>}</div>
    {editing ? <form className="ac-config-form" onSubmit={save} aria-busy={pending}><fieldset disabled={pending}>
      <label htmlFor={`${id}-name`} className="ac-config-label">Agent name <span>{name.length}/60</span></label><input id={`${id}-name`} value={name} onChange={event => setName(event.target.value)} required maxLength={60} autoComplete="off" />
      <fieldset className="ac-config-avatar-field"><legend>Choose avatar</legend><div className="ac-config-avatar-options">{agentAvatars.map(option => <label key={option.id} title={option.description}><input type="radio" name={`${id}-avatar`} value={option.id} checked={avatar === option.id} onChange={() => setAvatar(option.id)} aria-label={option.name} /><span><AgentAvatar avatar={option.id} color={agent.color} size={43} /><small>{option.name}</small>{avatar === option.id && <i><Check size={10} /></i>}</span></label>)}</div></fieldset>
      <hr className="ac-section-divider ac-config-inner-divider" />
      <label htmlFor={`${id}-instructions`} className="ac-config-label">Instructions <span>Optional</span></label><textarea id={`${id}-instructions`} value={instructions} onChange={event => setInstructions(event.target.value)} rows={6} maxLength={4000} placeholder="How should your agent help you?" aria-describedby={`${id}-count`} /><span className="ac-config-count" id={`${id}-count`}>{instructions.length.toLocaleString()} / 4,000 characters</span>
    </fieldset>{agent.id === "demo" && <p className="ac-config-demo-note">Sample agent: these edits stay in this view only.</p>}{error && <p className="ac-config-error" role="alert">{error}</p>}<div className="ac-config-actions"><button type="button" onClick={cancel} disabled={pending}>Cancel</button><button type="submit" disabled={pending}>{pending && <LoaderCircle size={14} className="animate-spin" />}{pending ? "Saving…" : "Save changes"}</button></div></form> : <>
      <button className="ac-agent-identity ac-edit-identity" onClick={edit} aria-label="Edit agent avatar and name" title="Edit avatar and name"><span className="ac-edit-avatar"><AgentAvatar avatar={agent.avatar} color={agent.color} size={57} /><span><Pencil size={11} /></span></span><div><strong>{agent.name}</strong><span>{provider.shortName} <i /> {runtimeStatus?.available ? "Configured" : "Setup required"}</span></div></button>
      <hr className="ac-section-divider ac-config-inner-divider" />
      <div className="ac-instructions"><div className="ac-instructions-heading"><h3>Instructions {(!agent.instructions || agent.id === "demo") && <span className="ac-demo-tag">Sample</span>}</h3><button className="ac-config-icon-edit" onClick={edit} aria-label="Edit agent instructions" title="Edit instructions"><Pencil size={13} /></button></div><p>{agent.instructions || sampleInstructions}</p></div>
    </>}{notice && <p className="ac-config-saved" role="status"><Check size={13} />{notice}</p>}</section>;
}
