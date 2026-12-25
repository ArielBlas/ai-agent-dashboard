import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const postgres = require("postgres");
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL in .env.local before running migrations.");
const sql = postgres(url, { max: 1, prepare: false, connect_timeout: 10 });
try {
  // A fresh database needs the referenced profile table first.
  for (const file of ["0001_user_profiles.sql", "0002_dashboards.sql", "0003_ai_agents.sql", "0004_agent_model_providers.sql", "0005_browser_profiles.sql", "0006_app_connections.sql", "0007_chat_history.sql", "0008_widgets.sql", "0009_scheduled_tasks.sql", "0010_dashboard_design.sql"]) {
    const migration = await readFile(new URL(`../db/migrations/${file}`, import.meta.url), "utf8");
    await sql.begin(tx => tx.unsafe(migration));
  }
  console.log("Agent runtime and browser profile migrations applied.");
} finally { await sql.end(); }
