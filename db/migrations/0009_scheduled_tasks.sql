CREATE TABLE IF NOT EXISTS agent_scheduled_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id text NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,widget_id uuid REFERENCES widgets(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('widget','regular')),chat_run_id uuid UNIQUE REFERENCES agent_chat_runs(id) ON DELETE SET NULL,
 title text NOT NULL,prompt text NOT NULL,timing jsonb NOT NULL,allow_browser boolean NOT NULL DEFAULT false,
 enabled boolean NOT NULL DEFAULT false,status text NOT NULL DEFAULT 'draft',confirmed_at timestamptz,revision integer NOT NULL DEFAULT 1,
 bindings jsonb NOT NULL DEFAULT '[]',next_run_at timestamptz,error text,lease_id uuid,lease_expires_at timestamptz,
 sync_lease_id uuid,sync_lease_expires_at timestamptz,once_claimed boolean NOT NULL DEFAULT false,deleted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS widget_task_unique ON agent_scheduled_tasks(widget_id) WHERE kind='widget' AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS scheduled_tasks_owner_agent_idx ON agent_scheduled_tasks(owner_id,agent_id,created_at DESC);
CREATE TABLE IF NOT EXISTS agent_task_runs (
 id text PRIMARY KEY,task_id uuid NOT NULL REFERENCES agent_scheduled_tasks(id) ON DELETE CASCADE,
 revision integer NOT NULL,status text NOT NULL DEFAULT 'running',started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,
 result jsonb,error text
);
CREATE INDEX IF NOT EXISTS agent_task_history_idx ON agent_task_runs(task_id,started_at DESC);
ALTER TABLE agent_chat_runs ADD COLUMN IF NOT EXISTS user_timezone text;
-- Preserve approved existing widget cadences; new widgets receive an editable
-- 08:00/18:00 suggestion and cannot activate until the user confirms it.
INSERT INTO agent_scheduled_tasks(owner_id,agent_id,widget_id,kind,title,prompt,timing,enabled,status,confirmed_at,bindings)
SELECT w.owner_id,w.agent_id,w.id,'widget',w.data->>'title',COALESCE(NULLIF(w.schedule->>'prompt',''),'Refresh this widget using verified current data.'),
 jsonb_build_object('frequency',CASE WHEN w.schedule->>'frequency' IN ('hourly','daily','weekly') THEN w.schedule->>'frequency' ELSE 'twice_daily' END,
 'timezone',COALESCE(w.schedule->>'timezone','UTC'),'startDate',to_char(w.created_at AT TIME ZONE COALESCE(w.schedule->>'timezone','UTC'),'YYYY-MM-DD'),
 'time','09:00','secondTime','18:00','weekdays',jsonb_build_array(1)),
 w.schedule_status='active',CASE WHEN w.schedule_status='active' THEN 'active' ELSE 'draft' END,
 CASE WHEN w.schedule_status='active' THEN now() ELSE NULL END,
 CASE WHEN w.schedule_id IS NOT NULL THEN jsonb_build_array(jsonb_build_object('id',w.schedule_id,'kind','schedule','legacy',true)) ELSE '[]'::jsonb END
FROM widgets w WHERE w.deleted_at IS NULL AND w.schedule->>'frequency'<>'none'
ON CONFLICT(widget_id) WHERE kind='widget' AND deleted_at IS NULL DO NOTHING;

ALTER TABLE agent_task_runs ADD COLUMN IF NOT EXISTS occurrence_key text;
CREATE UNIQUE INDEX IF NOT EXISTS task_occurrence_unique ON agent_task_runs(task_id,revision,occurrence_key);
