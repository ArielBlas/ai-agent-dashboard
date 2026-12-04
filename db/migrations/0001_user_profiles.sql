-- Application profiles reference Cloudhike identities; passwords and sessions stay in Cloudhike Auth.
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id text PRIMARY KEY,
  email text NOT NULL,
  name text NOT NULL,
  image text,
  email_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at timestamptz NOT NULL DEFAULT now()
);
