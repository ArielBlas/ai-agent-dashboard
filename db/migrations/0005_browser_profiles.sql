CREATE TABLE IF NOT EXISTS public.browser_profiles (
  owner_id text PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  project_id text NOT NULL,
  context_id text,
  lease_id uuid,
  lease_expires_at timestamptz,
  available_after timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.browser_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  lease_id uuid NOT NULL,
  description text NOT NULL,
  url text NOT NULL,
  decision text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','approved','denied')),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes'
);
CREATE INDEX IF NOT EXISTS browser_approvals_owner_lease_idx ON public.browser_approvals(owner_id, lease_id);
