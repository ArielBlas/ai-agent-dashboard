import type { AgentDetails } from "@/lib/agent-options";

// UI fixtures only. These never represent real messages, browser activity, or runs.
export const demoChatAgent: AgentDetails = {
  id: "demo", name: "Luna", avatar: "mochi", color: "#7c3aed", provider: "platform-openai", connectionType: "platform",
  instructions: "Be thoughtful, clear, and concise. Break bigger tasks into practical steps. Ask for context when you need it, and keep the user in control.",
  createdAt: "2026-12-11T00:00:00.000Z",
};
export const sampleInstructions = "You’re a helpful, curious teammate. Keep answers clear and practical, turn big ideas into small next steps, and ask before making assumptions.";
export type ChatMessage = { id: string; persistedId?: string; position?: string; requestId?: string; conversationId?: string; createdAt?: string; role: "user" | "assistant"; text: string; scheduleProposals?:import("./scheduling/contracts").TaskRecord[]; widgetProposals?: import("./widgets/contracts").WidgetProposal[]; attachments?: string[]; appCards?: import("./apps/contracts").AppCard[]; sources?: import("./agent-runtime/contracts").ChatSource[]; status?: "streaming" | "complete" | "interrupted" | "error" };
export function initialDemoMessages(name: string): ChatMessage[] {
  return [
    { id: "demo-welcome", role: "assistant", text: `Hi, I’m ${name}. A little clarity goes a long way. What would you like to work on?` },
    { id: "demo-question", role: "user", text: "Help me make a simple plan for a productive week." },
    { id: "demo-plan", role: "assistant", text: "Here’s an example starting point:\n\n1. Choose three outcomes that matter most.\n2. Give each one a small, concrete next step.\n3. Leave room each day to review and adjust.\n\nWhat’s the one thing you’d most like to make progress on?" },
  ];
}
export const demoScheduleHistory = [
  { id: "briefing", name: "Morning briefing", when: "Example · Today, 9:00 AM", status: "Completed", duration: "12 sec", detail: "Sample run: gather the day’s priorities and prepare a short briefing." },
  { id: "research", name: "Research roundup", when: "Example · Yesterday, 4:30 PM", status: "Completed", duration: "28 sec", detail: "Sample run: collect research notes and organize useful links." },
  { id: "weekly", name: "Weekly planning", when: "Example · Friday, 9:00 AM", status: "Scheduled", duration: "Not run", detail: "Sample schedule: prepare a weekly planning checklist. No actual job is scheduled." },
] as const;
