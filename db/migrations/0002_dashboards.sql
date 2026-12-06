-- Each user first creates one personal dashboard. Unique ownership makes retries safe.
CREATE TABLE IF NOT EXISTS public.dashboards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL UNIQUE REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  icon text NOT NULL CHECK (icon IN ('layout','sparkles','rocket','code','briefcase','coffee','heart','palette')),
  color text NOT NULL CHECK (color IN ('#3455e9','#7c3aed','#db2777','#dc2626','#c2410c','#047857','#0e7490','#475569')),
  template text NOT NULL DEFAULT 'blank' CHECK (template IN ('blank','creator','daily','business','developer','student')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
