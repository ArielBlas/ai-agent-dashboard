import type { BrowserState, BrowserApproval } from "../contracts";
export type BrowserAction = { selector: string; description: string; method?: string; arguments?: string[] };
export interface BrowserDriver {
  navigate(url: string): Promise<void>;
  url(): Promise<string>;
  read(instruction: string): Promise<string>;
  observe(instruction: string): Promise<BrowserAction[]>;
  act(action: BrowserAction): Promise<{ success: boolean; message: string }>;
  scroll(direction: "up" | "down"): Promise<void>;
  close(): Promise<boolean>;
}
export type BrowserLease = { id: string; contextId: string | null };
export interface BrowserStore {
  acquire(userId: string, projectId: string): Promise<BrowserLease>;
  saveContext(userId: string, leaseId: string, contextId: string): Promise<void>;
  release(userId: string, leaseId: string, confirmedClosed: boolean): Promise<void>;
  requestApproval(userId: string, agentId: string, leaseId: string, description: string, url: string): Promise<BrowserApproval>;
  decision(userId: string, approvalId: string): Promise<"pending" | "approved" | "denied">;
}
export type BrowserFactory = (contextId: string | null, saveContext: (id: string) => Promise<void>, signal: AbortSignal, onState: (state: BrowserState) => void) => Promise<BrowserDriver>;
export type BrowserDependencies = { unattended?:boolean; onAttention?:(reason:string)=>void; store: BrowserStore; factory: BrowserFactory; projectId: string; onState?: (state: BrowserState) => void; onApproval?: (approval: BrowserApproval) => void; pollMs?: number; validateUrl?: (url: string) => Promise<string> };
