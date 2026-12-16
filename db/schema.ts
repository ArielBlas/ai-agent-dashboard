import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  text,
  timestamp,
  boolean,
  uuid,
  unique,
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
