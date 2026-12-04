import "server-only";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import type { AuthUser } from "@/lib/auth";

export async function saveUserProfile(user: AuthUser) {
  const now = new Date();
  const profile = { email: user.email, name: user.name || user.email.split("@")[0], image: user.image ?? null, emailVerified: user.emailVerified ?? false, updatedAt: now, lastSignInAt: now };
  await db.insert(userProfiles).values({ id: user.id, ...profile }).onConflictDoUpdate({ target: userProfiles.id, set: profile });
}
