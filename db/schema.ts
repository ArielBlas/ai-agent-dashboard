import { sql } from "drizzle-orm";
import {
  pgTable,
  uniqueIndex,
  integer,
  bigint,
  jsonb,
  index,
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
  background:jsonb("background"),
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

// Durable agent conversations, idempotent runs, and cursor-paginated messages.
export const agentConversations = pgTable("agent_conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: text("owner_id").notNull().references(() => userProfiles.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").notNull().references(() => aiAgents.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("New conversation"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
export const agentChatState = pgTable("agent_chat_state", {
  agentId: uuid("agent_id").primaryKey().references(() => aiAgents.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").notNull().references(() => userProfiles.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id").references(() => agentConversations.id, { onDelete: "set null" }),
  activeRunId: uuid("active_run_id"),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
});
export const agentChatRuns = pgTable("agent_chat_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  requestId: uuid("request_id").notNull(),
  ownerId: text("owner_id").notNull().references(() => userProfiles.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").notNull().references(() => aiAgents.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id").notNull().references(() => agentConversations.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(), responseStyle: text("response_style").notNull(),
  browserPreferred: boolean("browser_preferred").notNull().default(false),
  userTimezone:text("user_timezone"),widgetProposalId:uuid("widget_proposal_id"),widgetContextId:uuid("widget_context_id"),
  agentSnapshot: jsonb("agent_snapshot").notNull(), status: text("status").notNull().default("running"),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, table => [unique().on(table.ownerId, table.agentId, table.requestId)]);
export const agentChatMessages = pgTable("agent_chat_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  position: bigint("position", { mode: "bigint" }).generatedAlwaysAsIdentity().unique(),
  ownerId: text("owner_id").notNull().references(() => userProfiles.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").notNull().references(() => aiAgents.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id").notNull().references(() => agentConversations.id, { onDelete: "cascade" }),
  runId: uuid("run_id").notNull().references(() => agentChatRuns.id, { onDelete: "cascade" }),
  role: text("role").notNull(), content: text("content").notNull().default(""), status: text("status").notNull(),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [unique().on(table.runId, table.role), index("agent_chat_history_idx").on(table.ownerId, table.agentId, table.position.desc()), index("agent_chat_context_idx").on(table.conversationId, table.position.desc())]);


export const widgetProposals = pgTable("widget_proposals", {
  id:uuid("id").defaultRandom().primaryKey(),ownerId:text("owner_id").notNull().references(()=>userProfiles.id,{onDelete:"cascade"}),
  agentId:uuid("agent_id").notNull().references(()=>aiAgents.id,{onDelete:"cascade"}),chatRunId:uuid("chat_run_id").notNull().unique().references(()=>agentChatRuns.id,{onDelete:"cascade"}),
  status:text("status").notNull().default("suggested"),data:jsonb("data").notNull(),schedule:jsonb("schedule").notNull(),designs:jsonb("designs").notNull().default([]),
  targetWidgetId:uuid("target_widget_id"),expectedVersion:integer("expected_version"),widgetId:uuid("widget_id"),createdAt:timestamp("created_at",{withTimezone:true}).defaultNow().notNull(),
});
export const widgets = pgTable("widgets", {
  appearance:jsonb("appearance"),gridCell:jsonb("grid_cell"),
  id:uuid("id").defaultRandom().primaryKey(),ownerId:text("owner_id").notNull().references(()=>userProfiles.id,{onDelete:"cascade"}),
  agentId:uuid("agent_id").notNull().references(()=>aiAgents.id,{onDelete:"cascade"}),dashboardId:uuid("dashboard_id").notNull().references(()=>dashboards.id,{onDelete:"cascade"}),
  originProposalId:uuid("origin_proposal_id").unique().references(()=>widgetProposals.id,{onDelete:"set null"}),data:jsonb("data").notNull(),design:jsonb("design").notNull(),layouts:jsonb("layouts").notNull(),
  size:text("size").notNull().default("medium"),schedule:jsonb("schedule").notNull(),scheduleId:text("schedule_id"),scheduleStatus:text("schedule_status").notNull().default("off"),
  scheduleLeaseExpiresAt:timestamp("schedule_lease_expires_at",{withTimezone:true}),refreshStatus:text("refresh_status").notNull().default("idle"),refreshLeaseExpiresAt:timestamp("refresh_lease_expires_at",{withTimezone:true}),refreshRunId:text("refresh_run_id"),error:text("error"),version:integer("version").notNull().default(1),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),dataUpdatedAt:timestamp("data_updated_at",{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp("updated_at",{withTimezone:true}).notNull().defaultNow(),deletedAt:timestamp("deleted_at",{withTimezone:true}),
},table=>[index("widgets_owner_dashboard_idx").on(table.ownerId,table.dashboardId).where(sql`${table.deletedAt} IS NULL`),index("widgets_owner_agent_idx").on(table.ownerId,table.agentId).where(sql`${table.deletedAt} IS NULL`)]);
export const widgetRefreshRuns = pgTable("widget_refresh_runs", {
  id:text("id").primaryKey(),widgetId:uuid("widget_id").notNull().references(()=>widgets.id,{onDelete:"cascade"}),status:text("status").notNull().default("running"),
  startedAt:timestamp("started_at",{withTimezone:true}).notNull().defaultNow(),finishedAt:timestamp("finished_at",{withTimezone:true}),error:text("error"),
},table=>[index("widget_refresh_history_idx").on(table.widgetId,table.startedAt.desc())]);


export const agentScheduledTasks=pgTable("agent_scheduled_tasks",{
 id:uuid("id").defaultRandom().primaryKey(),ownerId:text("owner_id").notNull().references(()=>userProfiles.id,{onDelete:"cascade"}),agentId:uuid("agent_id").notNull().references(()=>aiAgents.id,{onDelete:"cascade"}),widgetId:uuid("widget_id").references(()=>widgets.id,{onDelete:"cascade"}),
 kind:text("kind").notNull(),chatRunId:uuid("chat_run_id").unique().references(()=>agentChatRuns.id,{onDelete:"set null"}),title:text("title").notNull(),prompt:text("prompt").notNull(),timing:jsonb("timing").notNull(),allowBrowser:boolean("allow_browser").notNull().default(false),enabled:boolean("enabled").notNull().default(false),status:text("status").notNull().default("draft"),confirmedAt:timestamp("confirmed_at",{withTimezone:true}),revision:integer("revision").notNull().default(1),bindings:jsonb("bindings").notNull().default([]),nextRunAt:timestamp("next_run_at",{withTimezone:true}),error:text("error"),leaseId:uuid("lease_id"),leaseExpiresAt:timestamp("lease_expires_at",{withTimezone:true}),syncLeaseId:uuid("sync_lease_id"),syncLeaseExpiresAt:timestamp("sync_lease_expires_at",{withTimezone:true}),onceClaimed:boolean("once_claimed").notNull().default(false),deletedAt:timestamp("deleted_at",{withTimezone:true}),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp("updated_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("scheduled_tasks_owner_agent_idx").on(t.ownerId,t.agentId,t.createdAt.desc()),uniqueIndex("widget_task_unique").on(t.widgetId).where(sql`${t.kind}='widget' AND ${t.deletedAt} IS NULL`)]);
export const agentTaskRuns=pgTable("agent_task_runs",{
 occurrenceKey:text("occurrence_key"),id:text("id").primaryKey(),taskId:uuid("task_id").notNull().references(()=>agentScheduledTasks.id,{onDelete:"cascade"}),revision:integer("revision").notNull(),status:text("status").notNull().default("running"),startedAt:timestamp("started_at",{withTimezone:true}).notNull().defaultNow(),finishedAt:timestamp("finished_at",{withTimezone:true}),result:jsonb("result"),error:text("error"),
},t=>[index("agent_task_history_idx").on(t.taskId,t.startedAt.desc()),uniqueIndex("task_occurrence_unique").on(t.taskId,t.revision,t.occurrenceKey)]);
