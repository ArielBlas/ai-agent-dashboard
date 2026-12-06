import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { dashboards } from "@/db/schema";

export async function getUserDashboard(userId: string) {
  const [dashboard] = await db.select().from(dashboards).where(eq(dashboards.ownerId, userId)).limit(1);
  return dashboard ?? null;
}
export async function getPostAuthPath(userId: string) {
  return (await getUserDashboard(userId)) ? "/dashboard" : "/create-dashboard";
}
