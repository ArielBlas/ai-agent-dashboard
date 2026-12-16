import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { decideBrowserApproval } from "@/lib/agent-runtime/browser/store";
export const runtime = "nodejs";
export async function POST(request: NextRequest, { params }: { params: Promise<{ agentId: string; approvalId: string }> }) {
  const json = (message: string, status: number) => NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("origin") !== request.nextUrl.origin) return json("Invalid request origin.", 403);
  const session = await getSession();
  if (!session) return json("Please sign in.", 401);
  const { agentId, approvalId } = await params;
  if (![agentId, approvalId].every(id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) return json("Approval not found.", 404);
  const body = await request.json().catch(() => null);
  if (!body || !["approved", "denied"].includes(body.decision) || Object.keys(body).some(key => key !== "decision")) return json("Choose approve or deny.", 400);
  try {
    const saved = await decideBrowserApproval(session.user.id, agentId, approvalId, body.decision);
    return json(saved ? "Decision saved." : "This approval expired or is no longer pending.", saved ? 200 : 404);
  } catch { return json("The decision could not be saved. Please retry.", 503); }
}
