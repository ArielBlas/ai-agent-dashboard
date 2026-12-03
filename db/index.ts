import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const globalDb = globalThis as unknown as { postgresClient?: ReturnType<typeof postgres> };
const client = globalDb.postgresClient ?? postgres(process.env.DATABASE_URL, { prepare: false, max: 5 });
if (process.env.NODE_ENV !== "production") globalDb.postgresClient = client;
export const db = drizzle({ client, schema });
export * from "@/db/schema";
