CREATE TABLE IF NOT EXISTS public.ai_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  avatar text NOT NULL CHECK (avatar IN ('orbit','mochi','sprout','nova','pixel','bear','owl','cosmo')),
  color text NOT NULL CHECK (color IN ('#3455e9','#7c3aed','#db2777','#dc2626','#c2410c','#047857','#0e7490','#475569')),
  provider text NOT NULL CHECK (provider IN ('platform-openai','claude','codex','chatgpt','cursor','kimi')),
  connection_type text NOT NULL CHECK ((provider = 'platform-openai' AND connection_type = 'platform') OR (provider <> 'platform-openai' AND connection_type = 'subscription')),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 4000),
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_agents_owner_request_unique UNIQUE (owner_id, request_id)
);
-- The owner/request unique index also supports the sidebar's owner-scoped queries.
