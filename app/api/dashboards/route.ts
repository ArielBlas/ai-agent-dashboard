import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { dashboards } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getUserDashboard } from "@/lib/dashboards";
import { parseDashboardInput } from "@/lib/dashboard-options";
import { saveUserProfile } from "@/lib/user-profile";
export const runtime = "nodejs";
function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return json({ message: "Invalid request origin." }, 403);
  try {
    const session = await getSession();
    if (!session) return json({ message: "Please sign in to create your dashboard." }, 401);
    const input = parseDashboardInput(await request.json().catch(() => null));
    if (!input) return json({ message: "Enter a dashboard name (1–60 characters) and choose a valid icon, color, and template." }, 400);
    await saveUserProfile(session.user);
    const [created] = await db.insert(dashboards).values({ ...input, ownerId: session.user.id }).onConflictDoNothing({ target: dashboards.ownerId }).returning();
    const dashboard = created ?? await getUserDashboard(session.user.id);
    if (!dashboard) throw new Error("Dashboard creation did not return a record.");
    return json({ dashboard, redirectTo: "/dashboard" }, created ? 201 : 200);
  } catch {
    return json({ message: "Your dashboard could not be saved. Please try again." }, 503);
  }
}
