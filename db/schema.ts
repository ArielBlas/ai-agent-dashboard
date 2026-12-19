import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  text,
  timestamp,
  boolean,
  uuid,
  unique,
  primaryKey,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name"),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// Cloudhike's stable auth ID is the profile key; accounts never merge on email.
export const userProfiles = pgTable("user_profiles", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  image: text("image"),
  emailVerified: boolean("email_verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export type UserProfile = typeof userProfiles.$inferSelect;

export const dashboards = pgTable("dashboards", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .unique()
    .references(() => userProfiles.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  icon: text("icon").notNull(),
  color: text("color").notNull(),
  template: text("template").notNull().default("blank"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export type Dashboard = typeof dashboards.$inferSelect;

export const aiAgents = pgTable("ai_agents", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: text("owner_id").notNull().references(() => userProfiles.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  avatar: text("avatar").notNull(),
  color: text("color").notNull(),
  provider: text("provider").notNull(),
  connectionType: text("connection_type").notNull(),
  instructions: text("instructions").notNull().default(""),
  requestId: uuid("request_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [unique("ai_agents_owner_request_unique").on(table.ownerId, table.requestId)]);
export type AIAgent = typeof aiAgents.$inferSelect;

export const browserProfiles = pgTable("browser_profiles", {
  ownerId: text("owner_id").primaryKey().references(() => userProfiles.id, { onDelete: "cascade" }),
  projectId: text("project_id").notNull(),
  contextId: text("context_id"),
  leaseId: uuid("lease_id"),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
  availableAfter: timestamp("available_after", { withTimezone: true }).notNull().defaultNow(),
});
export const browserApprovals = pgTable("browser_approvals", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: text("owner_id").notNull().references(() => userProfiles.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").notNull().references(() => aiAgents.id, { onDelete: "cascade" }),
  leaseId: uuid("lease_id").notNull(),
  description: text("description").notNull(),
  url: text("url").notNull(),
  decision: text("decision").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull().default(sql`now() + interval '2 minutes'`),
});

export const appConnections = pgTable("app_connections", {
  ownerId:text("owner_id").notNull().references(()=>userProfiles.id,{onDelete:"cascade"}),
  appId:text("app_id").notNull(),accountId:text("account_id").notNull(),verifiedAt:timestamp("verified_at",{withTimezone:true}).notNull().defaultNow(),
},table=>[primaryKey({columns:[table.ownerId,table.appId]})]);
export const appConnectionAttempts = pgTable("app_connection_attempts", {
  stateHash:text("state_hash").primaryKey(),ownerId:text("owner_id").notNull().references(()=>userProfiles.id,{onDelete:"cascade"}),appId:text("app_id").notNull(),accountId:text("account_id").notNull(),sessionId:text("session_id").notNull(),expiresAt:timestamp("expires_at",{withTimezone:true}).notNull().default(sql`now()+interval '15 minutes'`),
});
export const appAgentRuns = pgTable("app_agent_runs", {
  id:uuid("id").primaryKey(),ownerId:text("owner_id").notNull().references(()=>userProfiles.id,{onDelete:"cascade"}),agentId:uuid("agent_id").notNull().references(()=>aiAgents.id,{onDelete:"cascade"}),expiresAt:timestamp("expires_at",{withTimezone:true}).notNull().default(sql`now()+interval '5 minutes'`),
});
export const appActionApprovals = pgTable("app_action_approvals", {
  id:uuid("id").defaultRandom().primaryKey(),runId:uuid("run_id").notNull().references(()=>appAgentRuns.id,{onDelete:"cascade"}),appId:text("app_id").notNull(),toolName:text("tool_name").notNull(),payloadHash:text("payload_hash").notNull(),decision:text("decision").notNull().default("pending"),expiresAt:timestamp("expires_at",{withTimezone:true}).notNull().default(sql`now()+interval '2 minutes'`),
});
