CREATE TABLE IF NOT EXISTS public.app_connections (
 owner_id text NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
 app_id text NOT NULL,
 account_id text NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,app_id)
);
CREATE TABLE IF NOT EXISTS public.app_connection_attempts (
 state_hash text PRIMARY KEY,
 owner_id text NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
 app_id text NOT NULL,
 account_id text NOT NULL,
 session_id text NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes'
);
CREATE TABLE IF NOT EXISTS public.app_agent_runs (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes'
);
CREATE TABLE IF NOT EXISTS public.app_action_approvals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 run_id uuid NOT NULL REFERENCES public.app_agent_runs(id) ON DELETE CASCADE,
 app_id text NOT NULL,
 tool_name text NOT NULL,
 payload_hash text NOT NULL,
 decision text NOT NULL DEFAULT 'pending' CHECK(decision IN ('pending','approved','denied')),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '2 minutes'
);
