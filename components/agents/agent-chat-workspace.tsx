"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, CalendarClock, Check, CheckCircle2, ChevronDown, Clock3, Copy, FileText, Globe2, Maximize2, MessageSquarePlus, Pencil, Paperclip, SlidersHorizontal, Sparkles, Square, X } from "lucide-react";
import { consumeChatStream, type AgentRuntimeStatus, type BrowserState, type BrowserApproval, type ChatSource } from "@/lib/agent-runtime/contracts";
import { SchedulingPanel,ScheduleProposalCard,notifySchedules } from "@/components/scheduling/scheduling-panel";
import { AgentWidgets } from "@/components/widgets/widgets-board";
import { WidgetProposalCard } from "@/components/widgets/widget-proposal-card";
import { notifyWidgets } from "@/components/widgets/use-widgets";
import type { WidgetRecord } from "@/lib/widgets/contracts";
import { AppActivityCard } from "@/components/apps/app-activity-card";
import { appById, type AppId } from "@/lib/apps/catalog";
import type { AppApproval } from "@/lib/apps/contracts";
import { mergeSaved } from "@/lib/chat/messages";
import type { HistoryPage } from "@/lib/chat/contracts";
import { CloudBrowserPanel } from "@/components/agents/cloud-browser-panel";
import { AgentConfiguration } from "@/components/agents/agent-configuration";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { agentProviders, type AgentDetails } from "@/lib/agent-options";
import { demoScheduleHistory, initialDemoMessages, type ChatMessage } from "@/lib/agent-chat-demo";

function AgentMessageText({ text }: { text: string }) {
  return <div className="ac-message-text">{text.split(/(\[[^\]\n]{1,200}\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<>]+)/g).map((part, index) => {
    const markdown = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    const href = markdown?.[2] || part;
    try { const url = new URL(href); if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return part; }
    catch { return part; }
    return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{markdown?.[1] || part}</a>;
  })}</div>;
}

function MessageSources({ sources }: { sources: ChatSource[] }) {
  const safe = sources.filter(source => { try { const url = new URL(source.url); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password; } catch { return false; } });
  if (!safe.length) return null;
  return <div className="ac-message-sources" aria-label="Web search sources"><strong>Sources</strong><div>{safe.map(source => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer"><Globe2 size={13} /><span>{source.title || new URL(source.url).hostname}</span></a>)}</div></div>;
}

function BrowserPreview({ large = false }: { large?: boolean }) {
  return <div className={`ac-browser${large ? " ac-browser-large" : ""}`} aria-label="Illustrative browser preview, not a live browser">
    <div className="ac-browser-chrome"><span className="ac-browser-dots" aria-hidden="true"><i /><i /><i /></span><span><Globe2 size={11} /> demo.agentspace / research</span></div>
    <div className="ac-browser-page"><div className="ac-browser-page-header"><span><span className="ac-browser-logo"><Sparkles size={14} /></span> Research board</span><span>Example workspace</span></div><h4>A little inspiration,<br />all in one place.</h4><p>Your agent’s browser activity will appear here.</p><div className="ac-browser-tiles" aria-hidden="true"><div><span className="ac-browser-mini-chart"><i /><i /><i /><i /></span><b>Ideas & insights</b><span className="ac-browser-skeleton" /></div><div><span className="ac-browser-mini-note"><FileText size={21} /></span><b>Research notes</b><span className="ac-browser-skeleton" /></div></div><div className="ac-browser-example">DEMO PREVIEW</div></div>
  </div>;
}

export function AgentChatWorkspace({ agent, userName, onAgentUpdated }: { agent: AgentDetails; userName: string; onAgentUpdated: (agent: AgentDetails) => void }) {
  const isDemo = agent.id === "demo";
  const [appApproval, setAppApproval] = useState<AppApproval | null>(null);
  const [appApprovalDecision, setAppApprovalDecision] = useState("");
  const [appApprovalPending, setAppApprovalPending] = useState(false);
  const [resumeApp, setResumeApp] = useState<{assistantId:string;appId:AppId;prompt:string}|null>(null);
  const [browserState, setBrowserState] = useState<BrowserState>({ status: "idle", message: "Browser starts only when needed" });
  const [approval, setApproval] = useState<BrowserApproval | null>(null);
  const [approvalPending, setApprovalPending] = useState(false);
  const [approvalDecision, setApprovalDecision] = useState("");
  const [runtimeStatus, setRuntimeStatus] = useState<AgentRuntimeStatus | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => isDemo ? initialDemoMessages(agent.name) : []);
  const [historyLoading,setHistoryLoading]=useState(!isDemo);
  const [historyError,setHistoryError]=useState("");
  const [nextCursor,setNextCursor]=useState<string|null>(null);
  const [conversationId,setConversationId]=useState<string|null>(null);
  const historyBusy=useRef(false);
  const historyAbort=useRef<AbortController|null>(null);
  const prependScroll=useRef<{height:number;top:number}|null>(null);
  const followBottom=useRef(true);
  const [resetting,setResetting]=useState(false);
  const cancelledAppResumes = useRef(new Set<string>());
  const currentMessages = useRef(messages); currentMessages.current = messages;
  const runController = useRef<AbortController | null>(null);
  const [editingWidget,setEditingWidget]=useState<WidgetRecord|null>(null);
  const [widgetDesignRequest,setWidgetDesignRequest]=useState<string|null>(null);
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
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); runController.current?.abort(); }, []);
  useEffect(() => {
    if (isDemo) return;
    const controller = new AbortController();
    fetch(`/api/agents/${agent.id}/chat`, { signal: controller.signal, cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Agent setup could not be checked.");
      setRuntimeStatus(data);
    }).catch(() => { if (!controller.signal.aborted) setRuntimeStatus({ available: false, provider: provider.shortName, message: "Agent setup could not be checked. Try sending again shortly.", tools: [] }); });
    return () => controller.abort();
  }, [agent.id, agent.provider, isDemo, provider.shortName]);
  async function fetchHistory(before:string|null=null) {
    if(isDemo||historyBusy.current)return;
    historyBusy.current=true;setHistoryLoading(true);setHistoryError("");
    const controller=new AbortController();historyAbort.current=controller;
    try {
      const response=await fetch(`/api/agents/${agent.id}/history${before?`?before=${encodeURIComponent(before)}`:""}`,{cache:"no-store",signal:controller.signal});
      const data=await response.json();if(!response.ok)throw new Error(data.message||"Chat history could not be loaded.");
      const page=data as HistoryPage;
      if(before&&messageList.current)prependScroll.current={height:messageList.current.scrollHeight,top:messageList.current.scrollTop};
      const updateCursor=!!before||!currentMessages.current.some(message=>message.persistedId);
      setMessages(previous=>mergeSaved(previous,page.messages));if(updateCursor)setNextCursor(page.nextCursor);setConversationId(page.conversationId);
    }catch(error){if(!controller.signal.aborted)setHistoryError(error instanceof Error?error.message:"Chat history could not be loaded.");}
    finally{if(!controller.signal.aborted){historyBusy.current=false;setHistoryLoading(false);}}
  }
  useEffect(()=>{void fetchHistory();return()=>{historyAbort.current?.abort();historyBusy.current=false;};},[agent.id,isDemo]);
  // A reloaded page observes an existing server run without starting another one.
  const savedStreaming=messages.some(message=>message.persistedId&&message.status==="streaming");
  useEffect(()=>{
    if(isDemo||pending||!savedStreaming)return;
    const timer=setInterval(()=>{if(!runController.current)void fetchHistory();},2500);
    return()=>clearInterval(timer);
  },[isDemo,pending,savedStreaming]);
  useLayoutEffect(()=>{
    const list=messageList.current;if(!list)return;
    if(prependScroll.current){list.scrollTop=prependScroll.current.top+list.scrollHeight-prependScroll.current.height;prependScroll.current=null;}
    else if(followBottom.current)list.scrollTop=list.scrollHeight;
  },[messages,pending]);
  function stop() { const last = currentMessages.current.at(-1); if (last) cancelledAppResumes.current.add(last.id); setAppApproval(null); setResumeApp(null); setWidgetDesignRequest(null); setEditingWidget(null); setApproval(null); setBrowserState(previous => previous.status === "active" || previous.status === "starting" ? { status: "stopped", message: "Browser stopping…", url: previous.url } : previous); runController.current?.abort(); if (timer.current) clearTimeout(timer.current); timer.current = null; setPending(false); }
  async function newChat() {
    if(resetting||historyLoading)return;
    stop();setResetting(true);
    try {
      if(isDemo)setMessages([]);
      else {const response=await fetch(`/api/agents/${agent.id}/history`,{method:"POST"});const data=await response.json();if(!response.ok)throw new Error(data.message||"New chat could not be started.");setConversationId(data.conversationId);}
      setDraft("");setAttachments([]);setNotice(isDemo?"Started a new demo chat.":"New conversation started. Earlier messages are saved above.");composer.current?.focus();
    }catch(error){setNotice(error instanceof Error?error.message:"New chat could not be started.");}finally{setResetting(false);}
  }
  async function send(event?: FormEvent, override?: string, widgetOptions?:{widgetProposalId?:string}) {
    event?.preventDefault();
    if (historyLoading || historyError || resetting || (!isDemo && savedStreaming) || timer.current || runController.current || pending || (!(override ?? draft).trim() && !attachments.length)) return;
    const text = (override ?? draft).trim();
    if (!isDemo && attachments.length) { setNotice("File processing is not connected yet. Send a text prompt to continue."); return; }
    const requestId=crypto.randomUUID();
    const input={requestId,prompt:text,responseStyle:style,browserPreferred:useBrowser,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,...widgetOptions,...(!widgetOptions?.widgetProposalId&&editingWidget?{widgetContextId:editingWidget.id}:{})};
    followBottom.current=true;
    const userMessage: ChatMessage = { id: crypto.randomUUID(), requestId, createdAt:new Date().toISOString(), conversationId:conversationId||undefined, role: "user", text: text || "Please review these attachments.", attachments };
    setMessages(previous => [...previous, userMessage]); setEditingWidget(null); setDraft(""); setAttachments([]); setPending(true); setNotice(""); setAppApproval(null); setAppApprovalDecision(""); setApproval(null); setApprovalDecision("");
    if (isDemo) {
      timer.current = setTimeout(() => {
        setMessages(previous => [...previous, { id: crypto.randomUUID(), role: "assistant", text: `This is a sample reply from ${agent.name}. Open a saved agent to use the Agents SDK with a configured model.`, status: "complete" }]);
        timer.current = null; setPending(false);
      }, 500);
      return;
    }
    const assistantId = crypto.randomUUID();
    setMessages(previous => [...previous, { id: assistantId, requestId, createdAt:new Date().toISOString(), conversationId:conversationId||undefined, role: "assistant", text: "", status: "streaming" }]);
    const controller = new AbortController(); runController.current = controller;
    try {
      const response = await fetch(`/api/agents/${agent.id}/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input), signal: controller.signal });
      if(!response.headers.get("content-type")?.includes("text/event-stream")){
        const data=await response.json();
        if(data.messages)setMessages(previous=>mergeSaved(previous,data.messages));
        else if(!response.ok)setMessages(previous=>previous.filter(message=>message.requestId!==requestId));
        if(!response.ok)throw new Error(data.message||"Your agent could not complete this request.");
        if(data.replay)return;
        throw new Error("The server returned an unexpected response.");
      }
      await consumeChatStream(response, event => {
        if(event.type==="saved"){
          setMessages(previous=>mergeSaved(previous,event.messages));
          if(event.messages[0])setConversationId(event.messages[0].conversationId);
        }
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "metadata") setRuntimeStatus({ available: true, provider: event.provider, model: event.model, message: "Model connected", tools: event.tools || [], browserAvailable: event.tools?.includes("browser_navigate") });
        if(event.type==="schedule_proposal"){setMessages(previous=>previous.map(message=>message.id===assistantId?{...message,scheduleProposals:[...(message.scheduleProposals||[]).filter(item=>item.id!==event.task.id),event.task]}:message));notifySchedules();}
        if(event.type==="widget_proposal"){setMessages(previous=>previous.map(message=>message.id===assistantId?{...message,widgetProposals:[...(message.widgetProposals||[]).filter(item=>item.id!==event.proposal.id),event.proposal]}:message));notifyWidgets();}
        if (event.type === "app_card") setMessages(previous => previous.map(message => message.id === assistantId ? { ...message, appCards: message.appCards?.some(card => card.id === event.card.id) ? message.appCards.map(card => card.id === event.card.id ? event.card : card) : [...(message.appCards || []), event.card] } : message));
        if (event.type === "app_approval") { setAppApproval(event.approval); setAppApprovalDecision(""); }
        if (event.type === "browser") setBrowserState(event.browser);
        if (event.type === "browser_approval") { setApproval(event.approval); setApprovalDecision(""); }
        if (event.type === "sources") setMessages(previous => previous.map(message => message.id === assistantId ? { ...message, sources: [...new Map([...(message.sources || []), ...event.sources].map(source => [source.url, source])).values()].slice(0, 16) } : message));
        if (event.type === "text") setMessages(previous => previous.map(message => message.id === assistantId ? { ...message, text: message.text + event.delta } : message));
        if (event.type === "done") setMessages(previous => previous.map(message => message.id === assistantId ? { ...message, status: "complete" } : message));
      });
    } catch (error) {
      const stopped = controller.signal.aborted;
      setMessages(previous => previous.map(message => message.id === assistantId ? { ...message, status: stopped ? "interrupted" : "error", appCards: message.appCards?.map(card => card.status === "running" || card.status === "checking" ? { ...card, status: "error", message: stopped ? "Stopped. If an action was in progress, verify its outcome in the app." : "This task was interrupted. Verify the app outcome before retrying an action." } : card), text: message.text || (stopped ? "Reply stopped." : "No response was generated.") } : message));
      setNotice(stopped ? "Reply stopped." : error instanceof Error ? error.message : "The reply was interrupted. Please try again.");
      if (!stopped) {setDraft(text);if(input.widgetContextId)setEditingWidget(editingWidget);}
    } finally { setAppApproval(null); setApproval(null); if (runController.current === controller) runController.current = null; setPending(false); if(!isDemo)void fetchHistory(); }
  }
  useEffect(() => {
    if (!resumeApp || pending || historyLoading || resetting) return;
    if (cancelledAppResumes.current.has(resumeApp.assistantId) || messages.at(-1)?.id !== resumeApp.assistantId) { setResumeApp(null); return; }
    if (draft.trim()) { setNotice(`${appById(resumeApp.appId)?.name} is connected. Clear your draft to continue the previous request automatically.`); return; }
    const prompt = `Continue only unfinished steps; do not repeat completed actions. Original request: ${resumeApp.prompt}\n${appById(resumeApp.appId)?.name} is connected; verify it first, then continue.`.slice(0, 6000);
    setResumeApp(null); void send(undefined, prompt);
  }, [resumeApp, pending, historyLoading, resetting, messages, draft]);
  useEffect(()=>{
    if(!widgetDesignRequest||pending||historyLoading||resetting||savedStreaming)return;
    if(draft.trim()){setNotice("Your widget suggestion is approved. Send or clear your draft to generate its designs.");return;}
    const id=widgetDesignRequest;setWidgetDesignRequest(null);
    void send(undefined,"Yes, show me two designs for this widget.",{widgetProposalId:id});
  },[widgetDesignRequest,pending,historyLoading,resetting,savedStreaming,draft]);
  function editWidget(widget:WidgetRecord){
    setEditingWidget(widget);setDraft(previous=>(previous.trim()?previous+"\n\n":"")+`Edit "${widget.data.title}": `);composer.current?.focus();
    setNotice("Describe your changes. Your agent will propose an update for you to review.");
  }
  useEffect(()=>{
    if(isDemo)return;const id=new URL(window.location.href).searchParams.get("editWidget");if(!id||!/^[a-f0-9-]{36}$/i.test(id))return;
    const controller=new AbortController();
    fetch(`/api/widgets/${id}`,{signal:controller.signal,cache:"no-store"}).then(async response=>{if(!response.ok)return;const data=await response.json();if(data.widget.agentId===agent.id)editWidget(data.widget);}).catch(()=>{});
    return()=>controller.abort();
  },[agent.id,isDemo]);
  async function decideAppAction(decision: "approved" | "denied") {
    if (!appApproval || appApprovalPending) return; setAppApprovalPending(true);
    try { const response = await fetch(`/api/agents/${agent.id}/apps/approvals/${appApproval.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision }) }); const data = await response.json(); if (!response.ok) throw new Error(data.message || "Decision could not be saved."); setAppApprovalDecision(decision); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Decision could not be saved."); } finally { setAppApprovalPending(false); }
  }
  async function decideApproval(decision: "approved" | "denied") {
    if (!approval || approvalPending) return;
    setApprovalPending(true);
    try {
      const response = await fetch(`/api/agents/${agent.id}/browser/approvals/${approval.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Decision could not be saved.");
      setApprovalDecision(decision);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Decision could not be saved."); }
    finally { setApprovalPending(false); }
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
      <AgentConfiguration agent={agent} onUpdated={onAgentUpdated} runtimeStatus={runtimeStatus} />

      <hr className="ac-section-divider" />
      <section className="ac-config-section"><div className="ac-section-heading"><h2><Globe2 size={16} /> Cloud browser</h2><span className="ac-demo-tag">{isDemo ? "Demo" : browserState.status === "active" ? "Live" : "On demand"}</span></div>{isDemo ? <><BrowserPreview /><button className="ac-expand-browser" onClick={() => { setDetailsOpen(false); setBrowserOpen(true); }}><Maximize2 size={14} /> View larger preview</button></> : <CloudBrowserPanel state={browserState} configured={Boolean(runtimeStatus?.browserAvailable)} onExpand={() => { setDetailsOpen(false); setBrowserOpen(true); }} />}</section>
      <hr className="ac-section-divider" />
      {isDemo ? <section className="ac-config-section"><div className="ac-section-heading"><h2><CalendarClock size={16} /> Schedule history</h2><span className="ac-demo-tag">Sample</span></div><div className="ac-schedule-list">{demoScheduleHistory.map(item => <button key={item.id} className="ac-schedule-item" onClick={() => { setDetailsOpen(false); setRun(item); }}><span className={`ac-run-icon${item.status === "Scheduled" ? " scheduled" : ""}`}>{item.status === "Scheduled" ? <Clock3 size={16} /> : <CheckCircle2 size={16} />}</span><span><strong>{item.name}</strong><small>{item.when}</small></span><span className="ac-run-status">{item.status}</span></button>)}</div><p className="ac-section-note">Example activity only. No jobs have been scheduled or run.</p></section> : <SchedulingPanel agentId={agent.id}/>}
    </aside>;
  }
  return <div className={`ac-layout${detailsVisible ? "" : " ac-details-hidden"}`}>
    <section className="ac-chat" aria-label={`Chat with ${agent.name}`}><header className="ac-chat-header"><div className="ac-chat-identity"><AgentAvatar avatar={agent.avatar} color={agent.color} size={40} /><div><h1>{agent.name}</h1><span><Sparkles size={12} /> {isDemo ? "Demo chat" : runtimeStatus?.available ? "Agents SDK" : "Setup required"} · {provider.shortName}</span></div></div><div className="ac-chat-header-actions"><button className="dw-icon-button" onClick={newChat} disabled={resetting || historyLoading} aria-label={isDemo ? "Start new demo chat" : "Start new chat"} title="New chat"><MessageSquarePlus size={19} /></button><button className="dw-icon-button ac-details-inline-button" onClick={() => setDetailsVisible(!detailsVisible)} aria-label={detailsVisible ? "Hide agent details" : "Show agent details"} aria-expanded={detailsVisible} title="Agent details"><SlidersHorizontal size={19} /></button><button className="dw-icon-button ac-details-mobile-button" onClick={() => setDetailsOpen(true)} aria-label="Show agent details" title="Agent details"><SlidersHorizontal size={19} /></button></div></header>
      <AgentWidgets agentId={agent.id} onEdit={editWidget}/>
      <div className="ac-messages" ref={messageList} onScroll={event=>{const list=event.currentTarget;followBottom.current=list.scrollHeight-list.scrollTop-list.clientHeight<100;if(list.scrollTop<48&&nextCursor&&!historyBusy.current)void fetchHistory(nextCursor);}} role="log" aria-label={isDemo ? "Demo conversation" : "Agent conversation"} aria-live="polite" aria-relevant="additions"><div className="ac-demo-banner"><Sparkles size={14} /><span>{isDemo ? "Preview conversation · messages and replies are local demo data." : runtimeStatus?.available ? "Powered by the Agents SDK · conversation history is saved securely." : runtimeStatus?.message || "Checking agent configuration…"}</span></div>{!isDemo && <div className="ac-history-controls">{historyLoading?<span role="status">Loading messages…</span>:historyError?<><span role="alert">{historyError}</span><button onClick={()=>void fetchHistory()}>Retry</button></>:nextCursor?<button onClick={()=>void fetchHistory(nextCursor)}>Load more · 10 earlier messages</button>:messages.length?<span>Beginning of your chat history</span>:null}</div>}{messages.length ? <div className="ac-message-list">{messages.map((message,index) => <article key={message.id} className={`ac-message ac-message-${message.role}`}><span className="ac-message-avatar">{message.role === "assistant" ? <AgentAvatar avatar={agent.avatar} color={agent.color} size={31} /> : <span className="ac-user-initial">{userName.slice(0, 1).toUpperCase() || "Y"}</span>}</span><div className="ac-message-main">{message.conversationId&&index>0&&messages[index-1].conversationId!==message.conversationId&&<div className="ac-conversation-divider">New conversation</div>}<div className="ac-message-author"><strong>{message.role === "assistant" ? agent.name : userName || "You"}</strong>{message.createdAt&&<time dateTime={message.createdAt} title={new Date(message.createdAt).toLocaleString()}>{new Date(message.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>}{message.role === "assistant" && <span>{isDemo ? "Demo response" : message.status === "streaming" ? "Responding…" : message.status === "interrupted" ? "Stopped" : message.status === "error" ? "Unavailable" : "Agent"}</span>}</div><AgentMessageText text={message.text || (message.status==="error"?"No response was generated.":message.status==="interrupted"?"Reply stopped.":"")} />{message.sources?.length ? <MessageSources sources={message.sources} /> : null}{message.scheduleProposals?.map(task=><ScheduleProposalCard key={task.id} task={task}/>)}{message.widgetProposals?.filter(proposal=>!messages.slice(index+1).some(later=>later.widgetProposals?.some(item=>item.id===proposal.id))).map(proposal=><WidgetProposalCard key={proposal.id} proposal={proposal} onContinue={setWidgetDesignRequest} busy={pending||historyLoading||resetting}/>)}{message.appCards?.map(card => <AppActivityCard key={card.id} card={card} onVerified={appId => { const latest = currentMessages.current; if ((isDemo || message.conversationId === conversationId) && latest.at(-1)?.id === message.id && !cancelledAppResumes.current.has(message.id) && latest.at(-1)?.status !== "interrupted") setResumeApp({ assistantId: message.id, appId, prompt: latest[latest.length-2]?.text || "Continue the previous task." }); }} />)}{message.attachments?.length ? <div className="ac-message-files">{message.attachments.map(name => <span key={name}><FileText size={13} />{name}</span>)}</div> : null}{message.role === "assistant" && <button className="ac-copy-message" onClick={() => copy(message)} aria-label="Copy agent message">{copied === message.id ? <Check size={13} /> : <Copy size={13} />}<span>{copied === message.id ? "Copied" : "Copy"}</span></button>}</div></article>)}</div> : !historyLoading && !historyError ? <div className="ac-chat-welcome"><AgentAvatar avatar={agent.avatar} color={agent.color} size={78} /><h2>A little help for your next idea.</h2><p>What would you like to work on with {agent.name}?</p><div>{["Plan my day", "Summarize a page", "Brainstorm ideas"].map(prompt => <button key={prompt} onClick={() => { setDraft(prompt); composer.current?.focus(); }}>{prompt}</button>)}</div></div> : null}{conversationId&&messages.length>0&&messages.at(-1)?.conversationId!==conversationId&&<div className="ac-conversation-divider">New conversation · ready for your next message</div>}{pending && <div className="ac-thinking" role="status"><AgentAvatar avatar={agent.avatar} color={agent.color} size={26} /><span>{isDemo ? "Preparing a demo reply" : "Thinking carefully"}<span className="ac-typing-dots">…</span></span></div>}</div>
      <div className="ac-composer-area">{appApproval && <div className="ac-browser-approval" role="status"><strong>Review {appById(appApproval.appId)?.name} action</strong><p>{appApproval.toolName}</p><pre>{JSON.stringify(appApproval.arguments, null, 2)}</pre>{appApprovalDecision ? <span>{appApprovalDecision === "approved" ? "Approved · agent continuing…" : "Declined · agent continuing…"}</span> : <div><button type="button" disabled={appApprovalPending} onClick={() => decideAppAction("denied")}>Decline</button><button type="button" disabled={appApprovalPending} onClick={() => decideAppAction("approved")}>{appApprovalPending ? "Saving…" : "Approve action"}</button></div>}</div>}{approval && <div className="ac-browser-approval" role="status"><strong>{approval.description.startsWith("Manual browser step:") ? "Your browser needs you" : "Approve browser action"}</strong><p>{approval.url}</p><pre>{approval.description}</pre>{approvalDecision ? <span>{approvalDecision === "approved" ? "Approved · agent continuing…" : "Declined · agent continuing…"}</span> : <div><button type="button" onClick={() => decideApproval("denied")} disabled={approvalPending}>Decline</button><button type="button" onClick={() => decideApproval("approved")} disabled={approvalPending}>{approvalPending ? "Saving…" : approval.description.startsWith("Manual browser step:") ? "Continue" : "Approve action"}</button></div>}</div>}<form className="ac-composer" onSubmit={send}>{editingWidget&&<div className="wg-edit-context"><Pencil size={12}/><span>Editing {editingWidget.data.title}</span><button type="button" aria-label="Cancel widget editing" onClick={()=>setEditingWidget(null)}><X size={12}/></button></div>}<label htmlFor={`agent-prompt-${agent.id}`} className="sr-only">Prompt for {agent.name}</label>{attachments.length > 0 && <div className="ac-attachments">{attachments.map(name => <span key={name}><FileText size={13} /><span>{name}</span><button type="button" onClick={() => setAttachments(previous => previous.filter(item => item !== name))} aria-label={`Remove ${name}`}><X size={13} /></button></span>)}</div>}<textarea id={`agent-prompt-${agent.id}`} ref={composer} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={onComposerKey} placeholder={`Ask ${agent.name} anything…`} rows={2} maxLength={6000} /><div className="ac-composer-toolbar"><div className="ac-composer-options"><input ref={fileInput} type="file" multiple onChange={attach} className="sr-only" tabIndex={-1} aria-label="Attach local preview files" /><button type="button" className="dw-icon-button" onClick={() => fileInput.current?.click()} disabled={!isDemo} aria-label="Attach preview files" title={isDemo ? "Attach files · local preview" : "File processing is not connected yet"}><Paperclip size={18} /></button><button type="button" className={`ac-browser-toggle${useBrowser ? " active" : ""}`} aria-pressed={useBrowser} disabled={!isDemo && !runtimeStatus?.browserAvailable} onClick={() => setUseBrowser(!useBrowser)} title={isDemo ? "Use browser · demo option" : runtimeStatus?.browserAvailable ? "Prefer cloud browser for this prompt · starts only if needed" : "Cloud Browser needs administrator configuration"}><Globe2 size={15} /><span>Browser</span></button><span className="ac-composer-divider" /><label className="ac-style-select"><span className="sr-only">Reply style</span><select value={style} onChange={event => setStyle(event.target.value)}><option value="concise">Concise</option><option value="detailed">Detailed</option></select><ChevronDown size={13} aria-hidden="true" /></label></div>{pending ? <button type="button" className="ac-send-button" onClick={() => { stop(); setNotice(isDemo ? "Demo reply stopped." : "Reply stopped."); }} aria-label="Stop reply"><Square size={15} fill="currentColor" /></button> : <button type="submit" className="ac-send-button" disabled={historyLoading || !!historyError || resetting || (!isDemo && savedStreaming) || (!draft.trim() && !attachments.length)} aria-label="Send prompt"><ArrowUp size={19} /></button>}</div></form><div className="ac-composer-caption"><span>{isDemo ? "Demo mode · no AI model connected" : runtimeStatus?.model || "Text chat · model setup required"}</span><span>Enter to send · Shift + Enter for a new line</span></div>{notice && <p className="ac-inline-notice" role="status">{notice}</p>}</div>
    </section>
    {detailsVisible && <div className="ac-details-desktop">{configuration()}</div>}
    <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}><DialogContent className="ac-details-drawer" showCloseButton><DialogTitle className="sr-only">Agent details</DialogTitle><DialogDescription className="sr-only">Configuration, example browser preview and sample schedule history.</DialogDescription>{configuration()}</DialogContent></Dialog>
    <Dialog open={browserOpen} onOpenChange={setBrowserOpen}><DialogContent className="ac-browser-dialog"><DialogTitle>Cloud browser preview</DialogTitle><DialogDescription>{isDemo ? "Sample browser view." : "Your private live browser. Log in here when the agent asks, then click Continue in chat."}</DialogDescription>{isDemo ? <BrowserPreview large /> : <CloudBrowserPanel state={browserState} configured={Boolean(runtimeStatus?.browserAvailable)} expanded />}</DialogContent></Dialog>
    <Dialog open={run !== null} onOpenChange={open => { if (!open) setRun(null); }}><DialogContent className="dw-dialog"><span className="dw-dialog-symbol"><CalendarClock size={23} /></span><DialogTitle>{run?.name}</DialogTitle><DialogDescription>Sample schedule history · illustrative data</DialogDescription><dl className="dw-settings-details"><div><dt>Status</dt><dd>{run?.status}</dd></div><div><dt>When</dt><dd>{run?.when}</dd></div><div><dt>Duration</dt><dd>{run?.duration}</dd></div></dl><p className="dw-dialog-note">{run?.detail}</p><button className="dw-dialog-secondary" onClick={() => setRun(null)}>Close</button></DialogContent></Dialog>
  </div>;
}
