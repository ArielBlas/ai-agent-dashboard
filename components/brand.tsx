import { Blocks } from "lucide-react";

export function Brand({ light = false }: { light?: boolean }) {
  return <span className={`brand${light ? " brand-light" : ""}`}><span className="brand-symbol"><Blocks size={22} strokeWidth={2.2} /></span><span>agent<span className="brand-wordmark">space</span><span className="brand-caption">AI WORKSPACE</span></span></span>;
}
