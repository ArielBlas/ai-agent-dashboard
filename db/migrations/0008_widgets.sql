CREATE TABLE IF NOT EXISTS widget_proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id text NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
 chat_run_id uuid NOT NULL UNIQUE REFERENCES agent_chat_runs(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'suggested' CHECK(status IN ('suggested','accepted','designed','applied','dismissed')),
 data jsonb NOT NULL,
 schedule jsonb NOT NULL,
 designs jsonb NOT NULL DEFAULT '[]',
 target_widget_id uuid,
 expected_version integer,
 widget_id uuid,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS widgets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id text NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
 dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
 origin_proposal_id uuid UNIQUE REFERENCES widget_proposals(id) ON DELETE SET NULL,
 data jsonb NOT NULL,
 design jsonb NOT NULL,
 layouts jsonb NOT NULL,
 size text NOT NULL DEFAULT 'medium' CHECK(size IN ('small','medium','large')),
 schedule jsonb NOT NULL,
 schedule_id text,
 schedule_status text NOT NULL DEFAULT 'off',
 schedule_lease_expires_at timestamptz,
 refresh_status text NOT NULL DEFAULT 'idle',
 refresh_lease_expires_at timestamptz,
 refresh_run_id text,
 error text,
 version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 data_updated_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS widgets_owner_dashboard_idx ON widgets(owner_id,dashboard_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS widgets_owner_agent_idx ON widgets(owner_id,agent_id) WHERE deleted_at IS NULL;
CREATE TABLE IF NOT EXISTS widget_refresh_runs (
 id text PRIMARY KEY,
 widget_id uuid NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'running',
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 error text
);

CREATE INDEX IF NOT EXISTS widget_refresh_history_idx ON widget_refresh_runs(widget_id,started_at DESC);

ALTER TABLE widgets ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE agent_chat_runs ADD COLUMN IF NOT EXISTS widget_proposal_id uuid;
ALTER TABLE agent_chat_runs ADD COLUMN IF NOT EXISTS widget_context_id uuid;
