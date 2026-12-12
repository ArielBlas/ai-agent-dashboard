"use client";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, CalendarClock, Check, CheckCircle2, ChevronDown, Clock3, Copy, FileText, Globe2, Maximize2, MessageSquarePlus, Paperclip, SlidersHorizontal, Sparkles, Square, X } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { agentProviders, type AgentDetails } from "@/lib/agent-options";
import { demoScheduleHistory, initialDemoMessages, sampleInstructions, type ChatMessage } from "@/lib/agent-chat-demo";

function BrowserPreview({ large = false }: { large?: boolean }) {
  return <div className={`ac-browser${large ? " ac-browser-large" : ""}`} aria-label="Illustrative browser preview, not a live browser">
    <div className="ac-browser-chrome"><span className="ac-browser-dots" aria-hidden="true"><i /><i /><i /></span><span><Globe2 size={11} /> demo.agentspace / research</span></div>
    <div className="ac-browser-page"><div className="ac-browser-page-header"><span><span className="ac-browser-logo"><Sparkles size={14} /></span> Research board</span><span>Example workspace</span></div><h4>A little inspiration,<br />all in one place.</h4><p>Your agent’s browser activity will appear here.</p><div className="ac-browser-tiles" aria-hidden="true"><div><span className="ac-browser-mini-chart"><i /><i /><i /><i /></span><b>Ideas & insights</b><span className="ac-browser-skeleton" /></div><div><span className="ac-browser-mini-note"><FileText size={21} /></span><b>Research notes</b><span className="ac-browser-skeleton" /></div></div><div className="ac-browser-example">DEMO PREVIEW</div></div>
  </div>;
}

export function AgentChatWorkspace({ agent, userName }: { agent: AgentDetails; userName: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => initialDemoMessages(agent.name));
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [useBrowser, setUseBrowser] = useState(false);
  const [style, setStyle] = useState("concise");
  const [pending, setPending] = useState(false);
  const [detailsVisible, setDetailsVisible] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [run, setRun] = useState<typeof demoScheduleHistory[number] | null>(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageList = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const provider = agentProviders.find(option => option.id === agent.provider)!;
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    const list = messageList.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [messages.length, pending]);
  function stop() { if (timer.current) clearTimeout(timer.current); timer.current = null; setPending(false); }
  function newChat() { stop(); setMessages([]); setDraft(""); setAttachments([]); setNotice("Started a new demo chat. Messages stay in this view only."); composer.current?.focus(); }
  function send(event?: FormEvent) {
    event?.preventDefault();
    if (timer.current || pending || (!draft.trim() && !attachments.length)) return;
    const text = draft.trim();
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", text: text || "Please review these attachments.", attachments };
    setMessages(previous => [...previous, userMessage]); setDraft(""); setAttachments([]); setPending(true); setNotice("");
    const browserNote = useBrowser ? " Browser mode is selected for this preview, but no website was opened." : "";
    timer.current = setTimeout(() => {
      const response = style === "detailed" ? `This is a demo reply from ${agent.name}; no model is connected yet.\n\nWhen connected, I could help break down your request into a clear objective, the context needed, and a practical plan. For now, your prompt is displayed only in this local chat preview.${browserNote}` : `Thanks for sharing. This is a demo reply from ${agent.name}. Once ${provider.shortName} is connected, your agent will be able to help with this request.${browserNote}`;
      setMessages(previous => [...previous, { id: crypto.randomUUID(), role: "assistant", text: response }]);
      timer.current = null; setPending(false);
    }, 650);
  }
  function onComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
  }
  function attach(event: ChangeEvent<HTMLInputElement>) {
    const names = Array.from(event.target.files || []).map(file => file.name);
    setAttachments(previous => [...new Set([...previous, ...names])].slice(0, 5));
    setNotice("Attachments are local previews only; file contents aren’t uploaded. Up to five filenames are shown."); event.target.value = "";
  }
  async function copy(message: ChatMessage) {
    try { await navigator.clipboard.writeText(message.text); setCopied(message.id); }
    catch { setNotice("Copy is unavailable in this browser. You can select and copy the message text."); }
  }
  function configuration() {
    return <aside className="ac-configuration" aria-label="Agent configuration">
      <section className="ac-config-section"><div className="ac-section-heading"><h2>Agent configuration</h2><span className="ac-subtle-tag">{agent.id === "demo" ? "Demo" : "Saved"}</span></div><div className="ac-agent-identity"><AgentAvatar avatar={agent.avatar} color={agent.color} size={57} /><div><strong>{agent.name}</strong><span>{provider.shortName} <i /> Not connected</span></div></div><div className="ac-instructions"><h3>Instructions {(!agent.instructions || agent.id === "demo") && <span className="ac-demo-tag">Sample</span>}</h3><p>{agent.instructions || sampleInstructions}</p></div></section>
      <section className="ac-config-section"><div className="ac-section-heading"><h2><Globe2 size={16} /> Cloud browser</h2><span className="ac-demo-tag">Demo</span></div><BrowserPreview /><button className="ac-expand-browser" onClick={() => { setDetailsOpen(false); setBrowserOpen(true); }}><Maximize2 size={14} /> View larger preview</button><p className="ac-section-note">Illustrative preview. A live browser will appear here when connected.</p></section>
      <section className="ac-config-section"><div className="ac-section-heading"><h2><CalendarClock size={16} /> Schedule history</h2><span className="ac-demo-tag">Sample</span></div><div className="ac-schedule-list">{demoScheduleHistory.map(item => <button key={item.id} className="ac-schedule-item" onClick={() => { setDetailsOpen(false); setRun(item); }}><span className={`ac-run-icon${item.status === "Scheduled" ? " scheduled" : ""}`}>{item.status === "Scheduled" ? <Clock3 size={16} /> : <CheckCircle2 size={16} />}</span><span><strong>{item.name}</strong><small>{item.when}</small></span><span className="ac-run-status">{item.status}</span></button>)}</div><p className="ac-section-note">Example activity only. No jobs have been scheduled or run.</p></section>
    </aside>;
  }
  return <div className={`ac-layout${detailsVisible ? "" : " ac-details-hidden"}`}>
    <section className="ac-chat" aria-label={`Chat with ${agent.name}`}><header className="ac-chat-header"><div className="ac-chat-identity"><AgentAvatar avatar={agent.avatar} color={agent.color} size={40} /><div><h1>{agent.name}</h1><span><Sparkles size={12} /> Demo chat · {provider.shortName}</span></div></div><div className="ac-chat-header-actions"><button className="dw-icon-button" onClick={newChat} aria-label="Start new demo chat" title="New chat"><MessageSquarePlus size={19} /></button><button className="dw-icon-button ac-details-inline-button" onClick={() => setDetailsVisible(!detailsVisible)} aria-label={detailsVisible ? "Hide agent details" : "Show agent details"} aria-expanded={detailsVisible} title="Agent details"><SlidersHorizontal size={19} /></button><button className="dw-icon-button ac-details-mobile-button" onClick={() => setDetailsOpen(true)} aria-label="Show agent details" title="Agent details"><SlidersHorizontal size={19} /></button></div></header>
      <div className="ac-messages" ref={messageList} role="log" aria-label="Demo conversation" aria-live="polite" aria-relevant="additions"><div className="ac-demo-banner"><Sparkles size={14} /><span>Preview conversation · messages and replies are local demo data.</span></div>{messages.length ? <div className="ac-message-list">{messages.map(message => <article key={message.id} className={`ac-message ac-message-${message.role}`}><span className="ac-message-avatar">{message.role === "assistant" ? <AgentAvatar avatar={agent.avatar} color={agent.color} size={31} /> : <span className="ac-user-initial">{userName.slice(0, 1).toUpperCase() || "Y"}</span>}</span><div className="ac-message-main"><div className="ac-message-author"><strong>{message.role === "assistant" ? agent.name : userName || "You"}</strong>{message.role === "assistant" && <span>Demo response</span>}</div><div className="ac-message-text">{message.text}</div>{message.attachments?.length ? <div className="ac-message-files">{message.attachments.map(name => <span key={name}><FileText size={13} />{name}</span>)}</div> : null}{message.role === "assistant" && <button className="ac-copy-message" onClick={() => copy(message)} aria-label="Copy agent message">{copied === message.id ? <Check size={13} /> : <Copy size={13} />}<span>{copied === message.id ? "Copied" : "Copy"}</span></button>}</div></article>)}</div> : <div className="ac-chat-welcome"><AgentAvatar avatar={agent.avatar} color={agent.color} size={78} /><h2>A little help for your next idea.</h2><p>What would you like to work on with {agent.name}?</p><div>{["Plan my day", "Summarize a page", "Brainstorm ideas"].map(prompt => <button key={prompt} onClick={() => { setDraft(prompt); composer.current?.focus(); }}>{prompt}</button>)}</div></div>}{pending && <div className="ac-thinking" role="status"><AgentAvatar avatar={agent.avatar} color={agent.color} size={26} /><span>Preparing a demo reply<span className="ac-typing-dots">…</span></span></div>}</div>
      <div className="ac-composer-area"><form className="ac-composer" onSubmit={send}><label htmlFor={`agent-prompt-${agent.id}`} className="sr-only">Prompt for {agent.name}</label>{attachments.length > 0 && <div className="ac-attachments">{attachments.map(name => <span key={name}><FileText size={13} /><span>{name}</span><button type="button" onClick={() => setAttachments(previous => previous.filter(item => item !== name))} aria-label={`Remove ${name}`}><X size={13} /></button></span>)}</div>}<textarea id={`agent-prompt-${agent.id}`} ref={composer} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={onComposerKey} placeholder={`Ask ${agent.name} anything…`} rows={2} maxLength={6000} /><div className="ac-composer-toolbar"><div className="ac-composer-options"><input ref={fileInput} type="file" multiple onChange={attach} className="sr-only" tabIndex={-1} aria-label="Attach local preview files" /><button type="button" className="dw-icon-button" onClick={() => fileInput.current?.click()} aria-label="Attach preview files" title="Attach files · local preview"><Paperclip size={18} /></button><button type="button" className={`ac-browser-toggle${useBrowser ? " active" : ""}`} aria-pressed={useBrowser} onClick={() => setUseBrowser(!useBrowser)} title="Use browser · demo option"><Globe2 size={15} /><span>Browser</span></button><span className="ac-composer-divider" /><label className="ac-style-select"><span className="sr-only">Demo reply style</span><select value={style} onChange={event => setStyle(event.target.value)}><option value="concise">Concise</option><option value="detailed">Detailed</option></select><ChevronDown size={13} aria-hidden="true" /></label></div>{pending ? <button type="button" className="ac-send-button" onClick={() => { stop(); setNotice("Demo reply stopped."); }} aria-label="Stop demo reply"><Square size={15} fill="currentColor" /></button> : <button type="submit" className="ac-send-button" disabled={!draft.trim() && !attachments.length} aria-label="Send prompt"><ArrowUp size={19} /></button>}</div></form><div className="ac-composer-caption"><span>Demo mode · no AI model connected</span><span>Enter to send · Shift + Enter for a new line</span></div>{notice && <p className="ac-inline-notice" role="status">{notice}</p>}</div>
    </section>
    {detailsVisible && <div className="ac-details-desktop">{configuration()}</div>}
    <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}><DialogContent className="ac-details-drawer" showCloseButton><DialogTitle className="sr-only">Agent details</DialogTitle><DialogDescription className="sr-only">Configuration, example browser preview and sample schedule history.</DialogDescription>{configuration()}</DialogContent></Dialog>
    <Dialog open={browserOpen} onOpenChange={setBrowserOpen}><DialogContent className="ac-browser-dialog"><DialogTitle>Cloud browser preview</DialogTitle><DialogDescription>Demo browser view. Live browsing will be connected later.</DialogDescription><BrowserPreview large /></DialogContent></Dialog>
    <Dialog open={run !== null} onOpenChange={open => { if (!open) setRun(null); }}><DialogContent className="dw-dialog"><span className="dw-dialog-symbol"><CalendarClock size={23} /></span><DialogTitle>{run?.name}</DialogTitle><DialogDescription>Sample schedule history · illustrative data</DialogDescription><dl className="dw-settings-details"><div><dt>Status</dt><dd>{run?.status}</dd></div><div><dt>When</dt><dd>{run?.when}</dd></div><div><dt>Duration</dt><dd>{run?.duration}</dd></div></dl><p className="dw-dialog-note">{run?.detail}</p><button className="dw-dialog-secondary" onClick={() => setRun(null)}>Close</button></DialogContent></Dialog>
  </div>;
}
