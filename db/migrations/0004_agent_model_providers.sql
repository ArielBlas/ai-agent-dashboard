-- Preserve existing provider values while allowing Gemini and generic model adapters.
-- 0003's unnamed provider/connection pair check is named ai_agents_check by Postgres.
ALTER TABLE public.ai_agents DROP CONSTRAINT IF EXISTS ai_agents_check;
ALTER TABLE public.ai_agents DROP CONSTRAINT IF EXISTS ai_agents_provider_check;
ALTER TABLE public.ai_agents ADD CONSTRAINT ai_agents_provider_check CHECK (provider IN ('platform-openai','claude','codex','chatgpt','cursor','kimi','gemini','custom'));
ALTER TABLE public.ai_agents DROP CONSTRAINT IF EXISTS ai_agents_connection_type_check;
ALTER TABLE public.ai_agents ADD CONSTRAINT ai_agents_connection_type_check CHECK (
  (provider = 'platform-openai' AND connection_type = 'platform') OR
  (provider = 'custom' AND connection_type = 'external') OR
  (provider IN ('claude','codex','chatgpt','cursor','kimi','gemini') AND connection_type = 'subscription')
);
