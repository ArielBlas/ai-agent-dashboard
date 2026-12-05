import { Bot, Check, Layers3, Sparkles, Workflow } from "lucide-react";

// Decorative workspace concept, not live activity or product metrics.
export function WorkspaceVisual() {
  return <div className="workspace-visual" aria-hidden="true">
    <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
    <div className="visual-board"><div className="visual-board-header"><span className="visual-tiny-icon"><Layers3 size={16} /></span><span>Your workspace</span><span className="visual-dots">•••</span></div>
      <div className="visual-board-body"><div className="visual-sidebar"><i /><i /><i /><i /></div><div className="visual-content"><span className="visual-greeting">A little more clarity.</span><span className="visual-heading">A lot more possibility.</span><div className="visual-cards"><div><Bot size={22} /><span>Agents</span></div><div><Workflow size={22} /><span>Workflows</span></div></div><div className="visual-row"><span className="visual-check"><Check size={13} /></span><span>Everything, in one place</span></div></div></div>
    </div>
    <div className="visual-float float-spark"><Sparkles size={20} /><span>Made for your next idea</span></div>
    <div className="visual-float float-bot"><Bot size={26} /></div>
    <span className="visual-caption">A glimpse of what you can build</span>
  </div>;
}
