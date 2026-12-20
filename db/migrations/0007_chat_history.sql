CREATE TABLE IF NOT EXISTS agent_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id text NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
 title text NOT NULL DEFAULT 'New conversation',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS agent_chat_state (
 agent_id uuid PRIMARY KEY REFERENCES ai_agents(id) ON DELETE CASCADE,
 owner_id text NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
 conversation_id uuid REFERENCES agent_conversations(id) ON DELETE SET NULL,
 active_run_id uuid,
 lease_expires_at timestamptz
);
CREATE TABLE IF NOT EXISTS agent_chat_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL,
 owner_id text NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
 prompt text NOT NULL,
 response_style text NOT NULL,
 browser_preferred boolean NOT NULL DEFAULT false,
 agent_snapshot jsonb NOT NULL,
 status text NOT NULL DEFAULT 'running' CHECK(status IN ('running','complete','error','interrupted')),
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 UNIQUE(owner_id,agent_id,request_id)
);
CREATE TABLE IF NOT EXISTS agent_chat_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 position bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 owner_id text NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
 run_id uuid NOT NULL REFERENCES agent_chat_runs(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('user','assistant')),
 content text NOT NULL DEFAULT '',
 status text NOT NULL CHECK(status IN ('streaming','complete','error','interrupted')),
 metadata jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(run_id,role)
);
CREATE INDEX IF NOT EXISTS agent_chat_history_idx ON agent_chat_messages(owner_id,agent_id,position DESC);
CREATE INDEX IF NOT EXISTS agent_chat_context_idx ON agent_chat_messages(conversation_id,position DESC);
